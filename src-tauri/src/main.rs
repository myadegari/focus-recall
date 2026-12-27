#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;

use serde_json::{json, Value};
use tauri::window::{ProgressBarState, ProgressBarStatus};
use tauri::image::Image;
use tauri::{Emitter, Manager, Window, WindowEvent};
use tauri_plugin_global_shortcut::{Code, Modifiers, ShortcutState};

#[tauri::command]
async fn db_load(app: tauri::AppHandle) -> Value {
    tauri::async_runtime::spawn_blocking(move || app.state::<db::Store>().read_all())
        .await
        .unwrap_or_else(|e| json!({ "data": null, "raw": null, "error": e.to_string() }))
}

#[tauri::command]
async fn db_save(app: tauri::AppHandle, json: String, day: Option<String>) -> Value {
    let day = day.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || app.state::<db::Store>().write_all_on(&json, &day))
        .await
        .unwrap_or_else(|e| json!({ "ok": false, "error": e.to_string() }))
}

#[tauri::command]
async fn db_backup(app: tauri::AppHandle) -> Value {
    tauri::async_runtime::spawn_blocking(move || app.state::<db::Store>().daily_backup())
        .await
        .unwrap_or_else(|e| json!({ "ok": false, "error": e.to_string() }))
}

#[tauri::command]
async fn db_backup_info(app: tauri::AppHandle) -> Value {
    tauri::async_runtime::spawn_blocking(move || app.state::<db::Store>().daily_backup_at())
        .await
        .unwrap_or_else(|e| json!({ "ok": false, "error": e.to_string() }))
}

#[tauri::command]
async fn db_snapshot(app: tauri::AppHandle, day: Option<String>) -> Value {
    let day = day.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || app.state::<db::Store>().snapshot(&day))
        .await
        .unwrap_or_else(|e| json!({ "ok": false, "error": e.to_string() }))
}

const QUICK_SHORTCUT: &str = "ctrl+shift+space";

// Turn the quick-capture shortcut on or off at once. The plugin is set up with no shortcut,
// so this command is the only place that registers it: off unregisters it for every app.
#[tauri::command]
fn set_quick_capture(app: tauri::AppHandle, on: bool) -> Value {
    use tauri_plugin_global_shortcut::GlobalShortcutExt;
    let gs = app.global_shortcut();
    let registered = gs.is_registered(QUICK_SHORTCUT);
    if on && !registered {
        if let Err(e) = gs.register(QUICK_SHORTCUT) {
            return json!({ "ok": false, "error": e.to_string() });
        }
    }
    if !on && registered {
        if let Err(e) = gs.unregister(QUICK_SHORTCUT) {
            return json!({ "ok": false, "error": e.to_string() });
        }
    }
    json!({ "ok": true, "on": on })
}

// The real state of the shortcut, so Settings can show what Windows has, not the saved choice.
#[tauri::command]
fn quick_capture_info(app: tauri::AppHandle) -> Value {
    use tauri_plugin_global_shortcut::GlobalShortcutExt;
    json!({ "ok": true, "on": app.global_shortcut().is_registered(QUICK_SHORTCUT) })
}

// Start with Windows: only when the user turns it on.
#[tauri::command]
fn set_autostart(app: tauri::AppHandle, on: bool) -> Value {
    use tauri_plugin_autostart::ManagerExt;
    match if on { app.autolaunch().enable() } else { app.autolaunch().disable() } {
        Ok(_) => json!({ "ok": true, "on": on }),
        Err(e) => json!({ "ok": false, "error": e.to_string(), "on": !on }),
    }
}

#[tauri::command]
fn autostart_info(app: tauri::AppHandle) -> Value {
    use tauri_plugin_autostart::ManagerExt;
    match app.autolaunch().is_enabled() {
        Ok(on) => json!({ "ok": true, "on": on }),
        Err(e) => json!({ "ok": false, "error": e.to_string(), "on": false }),
    }
}

// JSON backup: native dialogs, so the file lands where the user chooses.
#[tauri::command]
async fn save_json(name: String, text: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let picked = rfd::FileDialog::new()
            .set_file_name(&name)
            .add_filter("JSON", &["json"])
            .save_file();
        match picked {
            Some(path) => std::fs::write(&path, text)
                .map(|_| path.to_string_lossy().into_owned())
                .map_err(|e| e.to_string()),
            None => Ok(String::new()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_json() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(|| {
        match rfd::FileDialog::new()
            .add_filter("JSON", &["json"])
            .add_filter("Text", &["txt", "tsv"])
            .pick_file()
        {
            Some(path) => std::fs::read_to_string(&path).map_err(|e| e.to_string()),
            None => Ok(String::new()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// Binary files (Anki packages, text decks) travel as base64: the frontend has a
// few megabytes at most and this avoids a new dependency just for that.
const B64: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

fn b64_encode(data: &[u8]) -> String {
    let mut out = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = ((b[0] as u32) << 16) | ((b[1] as u32) << 8) | b[2] as u32;
        out.push(B64[(n >> 18) as usize & 63] as char);
        out.push(B64[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { B64[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { B64[n as usize & 63] as char } else { '=' });
    }
    out
}

fn b64_decode(text: &str) -> Result<Vec<u8>, String> {
    let mut table = [255u8; 256];
    for (i, c) in B64.iter().enumerate() {
        table[*c as usize] = i as u8;
    }
    let mut out = Vec::with_capacity(text.len() * 3 / 4);
    let (mut buf, mut bits) = (0u32, 0u32);
    for c in text.bytes() {
        if c == b'=' || c == b'\n' || c == b'\r' {
            continue;
        }
        let v = table[c as usize];
        if v == 255 {
            return Err("bad base64 data".into());
        }
        buf = (buf << 6) | v as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
        }
    }
    Ok(out)
}

// Note for the .apkg writer: read the whole package into the renderer, so the
// dialog only has to hand over the path's bytes. Both commands run on a worker
// thread: reading, base64 and writing a big package must not block the window.
#[tauri::command]
async fn open_bytes() -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(|| {
        match rfd::FileDialog::new()
            .add_filter("Anki package", &["apkg", "zip", "colpkg"])
            .add_filter("Text", &["txt", "tsv", "csv"])
            .add_filter("All files", &["*"])
            .pick_file()
        {
            Some(path) => {
                let data = std::fs::read(&path).map_err(|e| e.to_string())?;
                let name = path
                    .file_name()
                    .map(|s| s.to_string_lossy().into_owned())
                    .unwrap_or_default();
                Ok(json!({ "name": name, "data": b64_encode(&data) }))
            }
            None => Ok(Value::Null),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn save_bytes(name: String, data: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let ext = name.rsplit('.').next().unwrap_or("").to_lowercase();
        let filter = if ext == "apkg" || ext == "zip" { "Anki package" } else { "Text" };
        let exts: &[&str] = if filter == "Text" { &["txt", "tsv", "csv"] } else { &["apkg", "zip"] };
        let picked = rfd::FileDialog::new()
            .set_file_name(&name)
            .add_filter(filter, exts)
            .save_file();
        match picked {
            Some(path) => std::fs::write(&path, b64_decode(&data)?)
                .map(|_| path.to_string_lossy().into_owned())
                .map_err(|e| e.to_string()),
            None => Ok(String::new()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// The renderer paints its own chrome, so the theme only has to reach the window background:
// the surface the user sees for a frame while the page repaints after a resize.
#[tauri::command]
fn theme(window: Window, dark: bool) {
    let bg = if dark {
        tauri::window::Color(0, 0, 0, 255)
    } else {
        tauri::window::Color(242, 242, 247, 255)
    };
    let _ = window.set_background_color(Some(bg));
}

// The countdown on the taskbar button of this window: a line that fills as the session runs.
// The renderer sends it once a second, and a paused or finished timer clears the line.
#[tauri::command]
fn focus_bar(window: Window, secs: u64, total: u64, run: bool) {
    let bar = if run && total > 0 {
        let done = (total.saturating_sub(secs.min(total)) * 100 / total).min(100);
        ProgressBarState { status: Some(ProgressBarStatus::Normal), progress: Some(done) }
    } else {
        ProgressBarState { status: Some(ProgressBarStatus::None), progress: None }
    };
    let _ = window.set_progress_bar(bar);
}

#[tauri::command]
fn window_visible(window: Window) -> bool {
    window.is_visible().unwrap_or(true) && !window.is_minimized().unwrap_or(false)
}

// Whether the window is really on screen. A minimised or hidden window draws nothing, so the
// renderer must not start a view transition there: this is the only signal that knows it.
fn report(window: &Window) {
    let visible = window.is_visible().unwrap_or(true) && !window.is_minimized().unwrap_or(false);
    let _ = window.emit("window-visible", visible);
}

// The taskbar button takes its icon from the executable, so a change to it only shows in a
// fresh build. The running window has no icon until the shell gives it one, so borrow the
// app icon shipped with the bundle here.
fn set_window_icon(app: &tauri::AppHandle) {
    const ICON: Image<'static> = tauri::include_image!("icons/icon.png");
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.set_icon(ICON);
    }
}

fn navigation_allowed(url: &tauri::Url) -> bool {
    let host = url.host_str().unwrap_or("");
    match url.scheme() {
        "tauri" | "about" => true,
        // The packaged app is served from Tauri's localhost origin. During
        // development Vite serves the same UI on localhost:5173.
        "http" | "https" => {
            host == "tauri.localhost"
                || (cfg!(debug_assertions)
                    && (host == "localhost" || host == "127.0.0.1")
                    && url.port() == Some(5173))
        }
        _ => false,
    }
}

// Links in cards are untrusted content from imported packages. They are opened
// in the user's browser by the renderer; the navigation guard below is the
// second line of defence and stops the app WebView from leaving its own origin.
#[tauri::command]
async fn open_external(url: String) -> Result<(), String> {
    let url = url.trim().to_string();
    if !(url.starts_with("https://") || url.starts_with("http://") || url.starts_with("mailto:")) {
        return Err("unsupported URL".into());
    }
    tauri::async_runtime::spawn_blocking(move || open::that_detached(url))
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    tauri::Builder::default()
        // One running copy owns the SQLite file. A second launch just focuses the
        // existing window instead of racing it and overwriting its state.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(
            tauri::plugin::Builder::<tauri::Wry, ()>::new("navigation-guard")
                .on_navigation(|_webview, url| navigation_allowed(url))
                .build(),
        )
        // Remember the window size, position, and maximized state across launches.
        .plugin(tauri_plugin_window_state::Builder::default().build())
        // Updates: the renderer asks GitHub for a newer release, gets the user's consent, then installs.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        // Start with Windows, so Ctrl+Shift+Space works after login.
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        // Quick capture from any app: Ctrl+Shift+Space brings this window forward. No shortcut
        // is registered here; set_quick_capture registers it when the user turns it on.
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state == ShortcutState::Pressed && shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::Space) {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.unminimize();
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                        let _ = app.emit("quick-capture", ());
                    }
                })
                .build(),
        )
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            if let Some(base) = std::env::var_os("APPDATA") {
                db::migrate_legacy(&std::path::PathBuf::from(base).join("Focus Recall"), &dir)
                    .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
            }
            let store = db::Store::open(&dir).unwrap_or_else(|e| {
                eprintln!("sqlite: {e}");
                db::Store::unavailable(&dir)
            });
            app.manage(store);
            // The taskbar button shows the window's icon, not the executable's, so give this
            // window the new app icon at once instead of waiting for a reinstall.
            set_window_icon(app.handle());
            // Older versions scheduled a daily-reminder task in Windows. This version never
            // creates one, so delete any leftover in the background: a stale task would
            // launch this exe for nothing, and a missing one is simply ignored.
            std::thread::spawn(|| {
                let _ = std::process::Command::new("schtasks")
                    .args(["/Delete", "/F", "/TN", "Focus Recall daily reminder"])
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .status();
            });
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Focused(_) | WindowEvent::Resized(_) => report(window),
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            db_load,
            db_save,
            db_backup,
            db_backup_info,
            db_snapshot,
            set_autostart,
            autostart_info,
            set_quick_capture,
            quick_capture_info,
            save_json,
            open_json,
            open_bytes,
            save_bytes,
            theme,
            window_visible,
            focus_bar,
            open_external
        ])
        .run(tauri::generate_context!())
        .expect("error while running Focus Recall");
    Ok(())
}
