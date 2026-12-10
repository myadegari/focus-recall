#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod reminders;

use serde_json::{json, Value};
use tauri::{Emitter, Manager, State, Window, WindowEvent};
use tauri_plugin_global_shortcut::{Code, Modifiers, ShortcutState};

#[tauri::command]
fn db_load(store: State<db::Store>) -> Value {
    store.read_all()
}

#[tauri::command]
fn db_save(store: State<db::Store>, json: String) -> Value {
    store.write_all(&json)
}

#[tauri::command]
fn db_info(store: State<db::Store>) -> Value {
    store.info()
}

#[tauri::command]
fn db_backup(store: State<db::Store>) -> Value {
    store.daily_backup()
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

// Start with Windows: only when the user turns it on for the reminder or the shortcut.
#[tauri::command]
fn set_autostart(app: tauri::AppHandle, on: bool) {
    use tauri_plugin_autostart::ManagerExt;
    let _ = if on { app.autolaunch().enable() } else { app.autolaunch().disable() };
}

// The daily reminder runs as a Windows scheduled task (see reminders.rs), so it fires at the
// chosen time even when the app is closed. Empty time removes the task.
#[tauri::command]
fn set_reminder_schedule(time: String) -> Value {
    let time = time.trim().to_string();
    if time.is_empty() {
        reminders::remove_schedule();
        return json!({ "ok": true, "time": "" });
    }
    match reminders::sync_schedule(&time) {
        Ok(at) => json!({ "ok": true, "time": at }),
        Err(error) => json!({ "ok": false, "error": error }),
    }
}

#[tauri::command]
fn reminder_info() -> Value {
    reminders::schedule_info()
}

// Check the whole chain on demand: the test run shows a toast now and reports the count.
#[tauri::command]
fn reminder_test() -> Value {
    let exe = std::env::current_exe();
    match exe {
        Ok(exe) => {
            let sent = std::process::Command::new(exe)
                .arg("--reminder-test")
                .status()
                .map(|s| s.success())
                .unwrap_or(false);
            json!({ "ok": sent })
        }
        Err(e) => json!({ "ok": false, "error": e.to_string() }),
    }
}

// JSON backup: native dialogs, so the file lands where the user chooses.
#[tauri::command]
fn save_json(name: String, text: String) -> Result<String, String> {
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
}

#[tauri::command]
fn open_json() -> Result<String, String> {
    match rfd::FileDialog::new()
        .add_filter("JSON", &["json"])
        .add_filter("Text", &["txt", "tsv"])
        .pick_file()
    {
        Some(path) => std::fs::read_to_string(&path).map_err(|e| e.to_string()),
        None => Ok(String::new()),
    }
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

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // `--reminder` / `--reminder-test`: show the toast from the scheduled task and exit,
    // before Tauri or any window starts. This is what makes the reminder fire while closed.
    if reminders::early_reminder_if_requested() {
        return Ok(());
    }
    tauri::Builder::default()
        // Remember the window size, position, and maximized state across launches.
        .plugin(tauri_plugin_window_state::Builder::default().build())
        // Windows reminders and the StartPomodoro alert, even when this window is hidden.
        .plugin(tauri_plugin_notification::init())
        // Start with Windows, so the daily reminder and Ctrl+Shift+Space work after login.
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        // Quick capture from any app: Ctrl+Shift+Space brings this window forward. No shortcut
        // is registered here; set_quick_capture registers it when the user turns it on.
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state == ShortcutState::Pressed && shortcut.matches(Modifiers::CONTROL | Modifiers::SHIFT, Code::Space) {
                        if let Some(w) = app.get_webview_window("main") {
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
                db::migrate_legacy(&std::path::PathBuf::from(base).join("Focus Recall"), &dir);
            }
            let store = db::Store::open(&dir).unwrap_or_else(|e| {
                eprintln!("sqlite: {e}");
                db::Store::unavailable(&dir)
            });
            app.manage(store);
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Focused(_) | WindowEvent::Resized(_) => report(window),
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            db_load,
            db_save,
            db_info,
            db_backup,
            set_autostart,
            set_quick_capture,
            quick_capture_info,
            set_reminder_schedule,
            reminder_info,
            reminder_test,
            save_json,
            open_json,
            theme,
            window_visible
        ])
        .run(tauri::generate_context!())
        .expect("error while running Focus Recall");
    Ok(())
}
