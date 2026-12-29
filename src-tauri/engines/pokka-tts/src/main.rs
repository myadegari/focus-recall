// Text to speech with Pokka (Apache-2.0). Runs as a separate process: it reads
// a text file and writes a 24 kHz mono WAV file.
//
// Usage:
//   pokka-tts --bundle <dir> --text-file <txt> --out <wav>
//             [--lang en] [--variety en-US] [--voice en-us-f]
//             [--backend cpu|gpu|metal|wgpu|cuda] [--q8-flow]
use pokka_core::{GenParams, PokkaFrontend, Runtime};
use std::env;
use std::fs::File;
use std::io::Write;
use std::path::PathBuf;

const SAMPLE_RATE: u32 = 24_000;

fn argument(args: &[String], flag: &str) -> Option<String> {
    args.iter()
        .position(|arg| arg == flag)
        .and_then(|index| args.get(index + 1))
        .cloned()
}

fn write_wav(path: &PathBuf, samples: &[f32], sample_rate: u32) -> std::io::Result<()> {
    let mut file = File::create(path)?;
    let data_bytes = (samples.len() as u32) * 2;
    file.write_all(b"RIFF")?;
    file.write_all(&(36 + data_bytes).to_le_bytes())?;
    file.write_all(b"WAVE")?;
    file.write_all(b"fmt ")?;
    file.write_all(&16u32.to_le_bytes())?;
    file.write_all(&1u16.to_le_bytes())?;
    file.write_all(&1u16.to_le_bytes())?;
    file.write_all(&sample_rate.to_le_bytes())?;
    file.write_all(&(sample_rate * 2).to_le_bytes())?;
    file.write_all(&2u16.to_le_bytes())?;
    file.write_all(&16u16.to_le_bytes())?;
    file.write_all(b"data")?;
    file.write_all(&data_bytes.to_le_bytes())?;
    for sample in samples {
        let value = sample.clamp(-1.0, 1.0);
        let int = (value * 32767.0).round() as i16;
        file.write_all(&int.to_le_bytes())?;
    }
    Ok(())
}

fn variety_from_voice(voice: &str) -> Option<&'static str> {
    if voice.starts_with("en-gb") {
        Some("en-GB")
    } else if voice.starts_with("en-au") {
        Some("en-AU")
    } else if voice.starts_with("en-us") {
        Some("en-US")
    } else {
        None
    }
}

fn run() -> Result<(), String> {
    let args: Vec<String> = env::args().collect();
    let bundle = PathBuf::from(argument(&args, "--bundle").ok_or("missing --bundle")?);
    let text_file = PathBuf::from(argument(&args, "--text-file").ok_or("missing --text-file")?);
    let out = PathBuf::from(argument(&args, "--out").ok_or("missing --out")?);
    let language = argument(&args, "--lang").unwrap_or_else(|| "en".to_string());
    let voice = argument(&args, "--voice").unwrap_or_default();
    let variety = argument(&args, "--variety")
        .or_else(|| variety_from_voice(&voice).map(str::to_string));
    let backend = argument(&args, "--backend").unwrap_or_else(|| "cpu".to_string());

    if !bundle.is_dir() {
        return Err(format!("model folder not found: {}", bundle.display()));
    }
    let text = std::fs::read_to_string(&text_file).map_err(|e| format!("text file: {e}"))?;
    let text = text.trim();
    if text.is_empty() {
        return Err("text is empty".into());
    }

    let frontend = PokkaFrontend::from_bundle_dir(&bundle)
        .map_err(|e| format!("could not load the Pokka frontend: {e}"))?;
    let ids = frontend.encode(&language, text, variety.as_deref());
    if ids.is_empty() {
        return Err("the text produced no speech tokens".into());
    }

    let q8_flow = args.iter().any(|arg| arg == "--q8-flow");
    let runtime = Runtime::new(&bundle, q8_flow, &backend)
        .map_err(|e| format!("could not load the Pokka model: {e}"))?;
    let voice_or_lang = if voice.is_empty() { language.as_str() } else { voice.as_str() };
    let (_frames, voice_latent) = runtime
        .resolve_voice(voice_or_lang, variety.as_deref())
        .map_err(|e| format!("could not resolve the voice: {e}"))?;
    let (samples, _stats) = runtime
        .synthesize(&ids, voice_latent, &GenParams::default(), None)
        .map_err(|e| format!("synthesis failed: {e}"))?;
    write_wav(&out, &samples, SAMPLE_RATE).map_err(|e| format!("could not write the WAV file: {e}"))?;
    println!(
        "{{\"ok\":true,\"sampleRate\":{},\"samples\":{},\"seconds\":{:.2}}}",
        SAMPLE_RATE,
        samples.len(),
        samples.len() as f64 / SAMPLE_RATE as f64
    );
    Ok(())
}

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
