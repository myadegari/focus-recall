// Folder-based sync. A snapshot is one JSON file with a fixed name inside a
// folder the user chooses (usually a folder their cloud drive already syncs).
// Nothing here talks to the network: the user pushes and pulls explicitly.
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const SYNC_FILE: &str = "focus-recall-sync.json";

fn modified_ms(path: &Path) -> u64 {
    path.metadata()
        .ok()
        .and_then(|meta| meta.modified().ok())
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

fn write_snapshot(folder: &Path, text: &str) -> Result<Value, String> {
    if !folder.is_dir() {
        return Err("the sync folder was not found".into());
    }
    let target = folder.join(SYNC_FILE);
    // Write beside the target first so a crash cannot truncate the old snapshot.
    let temporary = folder.join(format!("{SYNC_FILE}.part"));
    std::fs::write(&temporary, text.as_bytes())
        .map_err(|error| format!("could not write the snapshot: {error}"))?;
    if let Err(error) = std::fs::rename(&temporary, &target) {
        let _ = std::fs::remove_file(&temporary);
        return Err(format!("could not replace the snapshot: {error}"));
    }
    Ok(json!({
        "ok": true,
        "path": target.to_string_lossy(),
        "size": text.len(),
        "modifiedAt": modified_ms(&target),
    }))
}

fn read_snapshot(folder: &Path) -> Result<Value, String> {
    if !folder.is_dir() {
        return Err("the sync folder was not found".into());
    }
    let target = folder.join(SYNC_FILE);
    if !target.is_file() {
        return Ok(json!({ "ok": true, "exists": false }));
    }
    let text = std::fs::read_to_string(&target)
        .map_err(|error| format!("could not read the snapshot: {error}"))?;
    Ok(json!({
        "ok": true,
        "exists": true,
        "text": text,
        "size": text.len(),
        "modifiedAt": modified_ms(&target),
    }))
}

#[tauri::command]
pub async fn sync_pick_folder() -> String {
    tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .pick_folder()
            .map(|path| path.to_string_lossy().into_owned())
            .unwrap_or_default()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
pub async fn sync_write(folder: String, text: String) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let folder = PathBuf::from(folder.trim());
        match write_snapshot(&folder, &text) {
            Ok(value) => value,
            Err(error) => json!({ "ok": false, "error": error }),
        }
    })
    .await
    .unwrap_or_else(|error| json!({ "ok": false, "error": error.to_string() }))
}

#[tauri::command]
pub async fn sync_read(folder: String) -> Value {
    tauri::async_runtime::spawn_blocking(move || {
        let folder = PathBuf::from(folder.trim());
        match read_snapshot(&folder) {
            Ok(value) => value,
            Err(error) => json!({ "ok": false, "error": error }),
        }
    })
    .await
    .unwrap_or_else(|error| json!({ "ok": false, "error": error.to_string() }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_folder(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_nanos())
            .unwrap_or(0);
        let folder = std::env::temp_dir().join(format!(
            "focus-recall-sync-test-{name}-{}-{nanos}",
            std::process::id()
        ));
        std::fs::create_dir_all(&folder).unwrap();
        folder
    }

    #[test]
    fn writes_and_reads_a_snapshot_and_replaces_it_atomically() {
        let folder = temp_folder("roundtrip");
        let missing = read_snapshot(&folder).unwrap();
        assert_eq!(missing["exists"], false);

        write_snapshot(&folder, "{\"first\":1}").unwrap();
        assert_eq!(read_snapshot(&folder).unwrap()["text"], "{\"first\":1}");

        write_snapshot(&folder, "{\"second\":2}").unwrap();
        let value = read_snapshot(&folder).unwrap();
        assert_eq!(value["text"], "{\"second\":2}");
        assert_eq!(value["exists"], true);
        assert!(value["modifiedAt"].as_u64().unwrap() > 0);
        assert!(!folder.join("focus-recall-sync.json.part").exists());
        let _ = std::fs::remove_dir_all(folder);
    }

    #[test]
    fn a_missing_folder_is_an_error() {
        let folder = std::env::temp_dir().join("focus-recall-sync-does-not-exist");
        assert!(read_snapshot(&folder).is_err());
        assert!(write_snapshot(&folder, "{}").is_err());
    }
}
