// Speech to text with TinyASR (GPL-3.0-or-later). This is a standalone helper
// process, not a library linked into Focus Recall, so the GPL covers this
// program and its source (in this folder) rather than the whole app.
//
// Usage:
//   tinyasr-cli --model <model.tzf> --vad <silero_vad.onnx> --lang en
//               --samples <raw-f32le-16k-mono> --out <transcript.json>
//               [--beam 4] [--threads 2]
use serde_json::json;
use std::env;
use std::path::PathBuf;

const SAMPLE_RATE: f32 = 16_000.0;

fn argument(args: &[String], flag: &str) -> Option<String> {
    args.iter()
        .position(|arg| arg == flag)
        .and_then(|index| args.get(index + 1))
        .cloned()
}

fn read_samples(path: &PathBuf) -> Result<Vec<f32>, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("samples file: {e}"))?;
    if bytes.len() % 4 != 0 {
        return Err("samples file is not a whole number of f32 values".into());
    }
    Ok(bytes
        .chunks_exact(4)
        .map(|chunk| f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
        .collect())
}

fn run() -> Result<(), String> {
    let args: Vec<String> = env::args().collect();
    if args.iter().any(|arg| arg == "--version") {
        println!("tinyasr-cli {} (tinyasr API {})", env!("CARGO_PKG_VERSION"), tinyasr::version());
        return Ok(());
    }
    let model = PathBuf::from(argument(&args, "--model").ok_or("missing --model")?);
    let vad = PathBuf::from(argument(&args, "--vad").ok_or("missing --vad")?);
    let samples_path = PathBuf::from(argument(&args, "--samples").ok_or("missing --samples")?);
    let out = PathBuf::from(argument(&args, "--out").ok_or("missing --out")?);
    let language = argument(&args, "--lang").unwrap_or_else(|| "en".to_string());
    let beam = argument(&args, "--beam")
        .and_then(|value| value.parse::<usize>().ok())
        .unwrap_or(tinyasr::DEFAULT_BEAM);
    let threads = argument(&args, "--threads")
        .and_then(|value| value.parse::<usize>().ok())
        .unwrap_or(1);

    if !model.is_file() {
        return Err(format!("ASR model not found: {}", model.display()));
    }
    if !vad.is_file() {
        return Err(format!("VAD model not found: {}", vad.display()));
    }

    let samples = read_samples(&samples_path)?;
    if samples.is_empty() {
        return Err("the recording is empty".into());
    }
    let asr = std::fs::read(&model).map_err(|e| format!("could not read the ASR model: {e}"))?;
    let vad_bytes = std::fs::read(&vad).map_err(|e| format!("could not read the VAD model: {e}"))?;
    let mut models = tinyasr::Models::load(tinyasr::Files { asr: &asr, vad: &vad_bytes })
        .map_err(|e| format!("could not load the TinyASR models: {e}"))?;
    if threads > 1 {
        models.set_threads(threads);
    }

    let language_codes = [language.as_str()];
    let mut transcript = tinyasr::Transcription::new(&models, &samples, &language_codes, beam.max(1));
    let mut words = Vec::new();
    for piece in transcript.by_ref() {
        words.extend(piece);
    }
    let detected = transcript.lang().to_string();

    let mut text = String::new();
    let mut segments = Vec::new();
    for word in &words {
        if text.is_empty() || word.join {
            text.push_str(&word.text);
        } else {
            text.push(' ');
            text.push_str(&word.text);
        }
        segments.push(json!({
            "text": word.text,
            "start": word.start,
            "end": word.end,
            "join": word.join,
        }));
    }

    let duration = samples.len() as f32 / SAMPLE_RATE;
    let output = json!({
        "text": text,
        "language": detected,
        "durationSec": duration,
        "words": segments,
    });
    std::fs::write(&out, serde_json::to_string(&output).map_err(|e| e.to_string())?)
        .map_err(|e| format!("could not write the transcript: {e}"))?;
    println!(
        "{{\"ok\":true,\"words\":{},\"seconds\":{:.2}}}",
        segments.len(),
        duration
    );
    Ok(())
}

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
