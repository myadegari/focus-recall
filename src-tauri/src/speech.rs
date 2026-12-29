// Optional local speech engines.
//
// The heavy engines are separate programs under `src-tauri/engines/`: Pokka
// (Apache-2.0, text to speech) and TinyASR (GPL-3.0-or-later, speech to text).
// This module only starts them as child processes and hands data over files and
// base64. Nothing here links GPL code into the app, and model weights are never
// bundled: the user downloads them and points the settings at them.
use serde_json::{json, Value};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use tauri::Manager;

const MAX_TTS_CHARS: usize = 6_000;
const MAX_ASR_SAMPLES: usize = 16_000 * 60 * 10; // ten minutes of 16 kHz mono

fn unique_temp(prefix: &str, ext: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    std::env::temp_dir().join(format!(
        "focus-recall-{prefix}-{}-{nanos}.{ext}",
        std::process::id()
    ))
}

fn run_tool(mut command: Command, timeout: Duration) -> Result<std::process::Output, String> {
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    // Do not flash a console window behind the app on Windows.
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000);
    }
    let mut child = command.spawn().map_err(|e| format!("could not start the engine: {e}"))?;
    let started = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => {
                if started.elapsed() > timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err("the engine timed out".into());
                }
                std::thread::sleep(Duration::from_millis(40));
            }
            Err(error) => {
                let _ = child.kill();
                return Err(format!("the engine failed: {error}"));
            }
        }
    }
    child.wait_with_output().map_err(|e| e.to_string())
}

fn stderr_tail(output: &std::process::Output) -> String {
    String::from_utf8_lossy(&output.stderr)
        .trim()
        .chars()
        .take(600)
        .collect()
}

fn engine_error(message: String) -> Value {
    json!({ "ok": false, "error": message })
}

/// Which of the configured engine files exist. Paths are returned in the same
/// order they were given.
#[tauri::command]
pub async fn speech_check(paths: Vec<String>) -> Value {
    let existing: Vec<bool> = paths
        .iter()
        .map(|path| !path.trim().is_empty() && Path::new(path.trim()).exists())
        .collect();
    json!({ "ok": true, "existing": existing })
}

/// Pick a helper executable, a model file, or the Pokka bundle folder.
#[tauri::command]
pub async fn speech_pick(kind: String) -> String {
    tauri::async_runtime::spawn_blocking(move || {
        let dialog = rfd::FileDialog::new();
        let picked = match kind.as_str() {
            "bundle" => dialog.pick_folder(),
            "model" => dialog
                .add_filter("TinyASR model", &["tzf", "gz"])
                .pick_file(),
            "vad" => dialog
                .add_filter("Silero VAD", &["onnx", "gz"])
                .pick_file(),
            _ => dialog
                .add_filter("Executable", &["exe", "bin"])
                .add_filter("All files", &["*"])
                .pick_file(),
        };
        picked
            .map(|path| path.to_string_lossy().into_owned())
            .unwrap_or_default()
    })
    .await
    .unwrap_or_default()
}

/// Decompress a `.gz` model file into the app's own models folder. TinyASR needs
/// an uncompressed `.tzf` and an uncompressed `silero_vad.onnx`; this saves the
/// user from having to unpack them by hand.
#[tauri::command]
pub async fn speech_import_gz(app: tauri::AppHandle, path: String) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let source = PathBuf::from(path.trim());
        if !source.is_file() {
            return engine_error("file not found".into());
        }
        let name = source
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("model.tzf");
        let output_name = name.strip_suffix(".gz").unwrap_or(name);
        let folder = match app.path().app_data_dir() {
            Ok(dir) => dir.join("speech-models"),
            Err(error) => return engine_error(error.to_string()),
        };
        if let Err(error) = std::fs::create_dir_all(&folder) {
            return engine_error(error.to_string());
        }
        let destination = folder.join(output_name);
        let temporary = destination.with_file_name(format!(
            "{}.part",
            destination.file_name().and_then(|value| value.to_str()).unwrap_or("model")
        ));
        let result = (|| -> Result<(), String> {
            let input = std::fs::File::open(&source).map_err(|e| e.to_string())?;
            let mut decoder = flate2::read::GzDecoder::new(input);
            let mut output = std::fs::File::create(&temporary).map_err(|e| e.to_string())?;
            std::io::copy(&mut decoder, &mut output).map_err(|e| e.to_string())?;
            output.flush().map_err(|e| e.to_string())?;
            std::fs::rename(&temporary, &destination).map_err(|e| e.to_string())?;
            Ok(())
        })();
        match result {
            Ok(()) => json!({ "ok": true, "path": destination.to_string_lossy() }),
            Err(error) => {
                let _ = std::fs::remove_file(&temporary);
                engine_error(error)
            }
        }
    })
    .await
    .unwrap_or_else(|e| engine_error(e.to_string()))
}

/// Synthesize text with the Pokka helper and return a WAV file as base64.
#[tauri::command]
pub async fn speech_run_tts(
    helper: String,
    bundle: String,
    text: String,
    language: Option<String>,
    voice: Option<String>,
    backend: Option<String>,
    q8_flow: Option<bool>,
) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let helper = PathBuf::from(helper.trim());
        let bundle = PathBuf::from(bundle.trim());
        if !helper.is_file() {
            return engine_error("the text-to-speech engine was not found".into());
        }
        if !bundle.is_dir() {
            return engine_error("the Pokka model folder was not found".into());
        }
        let text = text.trim().to_string();
        if text.is_empty() {
            return engine_error("the text is empty".into());
        }
        if text.chars().count() > MAX_TTS_CHARS {
            return engine_error("the text is too long for one request".into());
        }
        let text_file = unique_temp("tts", "txt");
        let wav_file = unique_temp("tts", "wav");
        if let Err(error) = std::fs::write(&text_file, text.as_bytes()) {
            return engine_error(format!("could not write the text: {error}"));
        }
        let mut command = Command::new(&helper);
        command
            .arg("--bundle")
            .arg(&bundle)
            .arg("--text-file")
            .arg(&text_file)
            .arg("--lang")
            .arg(language.unwrap_or_else(|| "en".into()))
            .arg("--voice")
            .arg(voice.unwrap_or_default())
            .arg("--backend")
            .arg(backend.unwrap_or_else(|| "cpu".into()))
            .arg("--out")
            .arg(&wav_file);
        if q8_flow.unwrap_or(false) {
            command.arg("--q8-flow");
        }
        let outcome = run_tool(command, Duration::from_secs(180));
        let _ = std::fs::remove_file(&text_file);
        match outcome {
            Ok(output) if output.status.success() && wav_file.is_file() => {
                let bytes = std::fs::read(&wav_file);
                let _ = std::fs::remove_file(&wav_file);
                match bytes {
                    Ok(bytes) => json!({
                        "ok": true,
                        "data": crate::b64::encode(&bytes),
                        "mime": "audio/wav",
                        "sampleRate": 24000,
                    }),
                    Err(error) => engine_error(format!("could not read the audio: {error}")),
                }
            }
            Ok(output) => {
                let _ = std::fs::remove_file(&wav_file);
                engine_error(format!(
                    "text-to-speech failed: {}",
                    stderr_tail(&output)
                ))
            }
            Err(error) => {
                let _ = std::fs::remove_file(&wav_file);
                engine_error(error)
            }
        }
    })
    .await
    .unwrap_or_else(|e| engine_error(e.to_string()))
}

/// Transcribe raw 16 kHz mono float samples (base64 f32 little-endian) with the
/// TinyASR helper. Returns the text, timing words, and duration.
#[tauri::command]
pub async fn speech_run_asr(
    helper: String,
    model: String,
    vad: String,
    language: String,
    samples: String,
    beam: Option<u32>,
    threads: Option<u32>,
) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let helper = PathBuf::from(helper.trim());
        let model = PathBuf::from(model.trim());
        let vad = PathBuf::from(vad.trim());
        if !helper.is_file() {
            return engine_error("the speech-to-text engine was not found".into());
        }
        if !model.is_file() {
            return engine_error("the TinyASR model was not found".into());
        }
        if !vad.is_file() {
            return engine_error("the Silero VAD model was not found".into());
        }
        let bytes = match crate::b64::decode(&samples) {
            Ok(bytes) => bytes,
            Err(error) => return engine_error(format!("invalid audio data: {error}")),
        };
        if bytes.is_empty() || bytes.len() % 4 != 0 {
            return engine_error("the audio data is empty or not f32 samples".into());
        }
        let sample_count = bytes.len() / 4;
        if sample_count > MAX_ASR_SAMPLES {
            return engine_error("the recording is longer than the ten minute limit".into());
        }
        let samples_file = unique_temp("asr", "f32");
        let out_file = unique_temp("asr", "json");
        if let Err(error) = std::fs::write(&samples_file, &bytes) {
            return engine_error(format!("could not write the audio: {error}"));
        }
        let mut command = Command::new(&helper);
        command
            .arg("--model")
            .arg(&model)
            .arg("--vad")
            .arg(&vad)
            .arg("--lang")
            .arg(language)
            .arg("--beam")
            .arg(beam.unwrap_or(4).to_string())
            .arg("--threads")
            .arg(threads.unwrap_or(1).max(1).to_string())
            .arg("--samples")
            .arg(&samples_file)
            .arg("--out")
            .arg(&out_file);
        let outcome = run_tool(command, Duration::from_secs(300));
        let _ = std::fs::remove_file(&samples_file);
        match outcome {
            Ok(output) if output.status.success() && out_file.is_file() => {
                let transcript = std::fs::read_to_string(&out_file);
                let _ = std::fs::remove_file(&out_file);
                match transcript {
                    Ok(text) => match serde_json::from_str::<Value>(&text) {
                        Ok(mut value) => {
                            if let Some(object) = value.as_object_mut() {
                                object.insert("ok".into(), json!(true));
                                object.insert(
                                    "durationSec".into(),
                                    json!(sample_count as f64 / 16_000.0),
                                );
                            }
                            value
                        }
                        Err(error) => {
                            engine_error(format!("the engine returned invalid JSON: {error}"))
                        }
                    },
                    Err(error) => engine_error(format!("could not read the transcript: {error}")),
                }
            }
            Ok(output) => {
                let _ = std::fs::remove_file(&out_file);
                engine_error(format!("speech-to-text failed: {}", stderr_tail(&output)))
            }
            Err(error) => {
                let _ = std::fs::remove_file(&out_file);
                engine_error(error)
            }
        }
    })
    .await
    .unwrap_or_else(|e| engine_error(e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn temp_paths_are_unique_and_inside_the_temp_folder() {
        let first = unique_temp("tts", "wav");
        let second = unique_temp("tts", "wav");
        assert_ne!(first, second);
        assert_eq!(first.parent(), Some(std::env::temp_dir().as_path()));
        assert!(first.extension().and_then(|value| value.to_str()) == Some("wav"));
    }

    #[test]
    fn a_missing_helper_is_reported_without_panicking() {
        let helper = PathBuf::from("definitely-not-a-real-helper.exe");
        assert!(!helper.is_file());
        let error = run_tool(Command::new(&helper), Duration::from_millis(10)).unwrap_err();
        assert!(error.contains("could not start the engine"), "{error}");
    }
}
