// The daily reminder must fire when the app is closed, so the app itself cannot be the timer.
// Instead the app registers one Windows scheduled task ("Focus Recall daily reminder") that
// runs this same exe with `--reminder` at the chosen time. That early path exits before any
// window opens: it counts the open reviews from the SQLite file, shows one Windows toast,
// writes a line to reminder.log, and exits. `--reminder-test` does the same but always shows
// the toast, so the whole chain can be checked on demand.
use std::path::PathBuf;
use std::process::Command;

use chrono::{Duration, Local, NaiveDate};
use rusqlite::Connection;
use serde_json::json;

pub const TASK_NAME: &str = "Focus Recall daily reminder";
const INT: [i64; 6] = [1, 3, 7, 14, 30, 60];

fn app_dir() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(|b| PathBuf::from(b).join("com.focusrecall.app"))
}

fn today_str() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

// Open reviews that are due: counted from the readings themselves, so it is right even if
// the app was closed on the due day and never created the review task.
fn due_count() -> i64 {
    let Some(dir) = app_dir() else { return 0 };
    let file = dir.join("focus-recall.db");
    if !file.exists() {
        return 0;
    }
    let Ok(db) = Connection::open(&file) else { return 0 };
    let today = Local::now().date_naive();
    let mut count: i64 = 0;
    let mut seen_items = false;
    if let Ok(mut st) = db.prepare("SELECT data FROM items") {
        if let Ok(rows) = st.query_map([], |r| r.get::<_, String>(0)) {
            for row in rows.flatten() {
                let Ok(v) = serde_json::from_str::<serde_json::Value>(&row) else { continue };
                seen_items = true;
                let Some(date) = v.get("date").and_then(|d| d.as_str())
                    .and_then(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok()) else { continue };
                let done = v.get("done").and_then(|d| d.as_array());
                for (i, days) in INT.iter().enumerate() {
                    let is_done = done.and_then(|a| a.get(i)).and_then(|b| b.as_bool()).unwrap_or(false);
                    if !is_done && date + Duration::days(*days) <= today {
                        count += 1;
                    }
                }
            }
        }
    }
    if seen_items {
        return count;
    }
    // No readings yet: fall back to open review tasks.
    if let Ok(mut st) = db.prepare(
        "SELECT COUNT(*) FROM tasks WHERE src = 'review' AND (done IS NULL OR done = 0) AND due != '' AND due <= ?1",
    ) {
        let t = today_str();
        if let Ok(n) = st.query_row([t], |r| r.get::<_, i64>(0)) {
            return n;
        }
    }
    count
}

fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

// One toast through PowerShell's Windows toast API. Title and body ride in env vars so no
// quoting can break, and the exit status tells us whether Windows accepted it.
fn show_toast(title: &str, body: &str) -> bool {
    let script = r#"
$t = [Windows.UI.Notifications.ToastNotification, Windows.UI.Notifications, ContentType = WindowsRuntime]
$d = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
$xml = New-Object Windows.Data.Xml.Dom.XmlDocument
$xml.LoadXml("<toast><visual><binding template=""ToastGeneric""><text>$env:FR_TITLE</text><text>$env:FR_BODY</text></binding></visual></toast>")
$n = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe")
$toast = New-Object Windows.UI.Notifications.ToastNotification $xml
$n.Show($toast)
"#;
    Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script])
        .env("FR_TITLE", xml_escape(title))
        .env("FR_BODY", xml_escape(body))
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

fn log_line(text: &str) {
    if let Some(dir) = app_dir() {
        let _ = std::fs::create_dir_all(&dir);
        use std::io::Write;
        // Append only. Never truncate: each run adds one line, so the file keeps the full history.
        // `create(true)` makes the file on first use; `append(true)` adds this line at the end.
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(dir.join("reminder.log")) {
            let _ = writeln!(f, "{} {}", Local::now().format("%Y-%m-%d %H:%M:%S"), text);
        }
    }
}

// Runs before the Tauri builder: `--reminder` and `--reminder-test` never open a window.
pub fn early_reminder_if_requested() -> bool {
    let args: Vec<String> = std::env::args().collect();
    let test = args.iter().any(|a| a == "--reminder-test");
    let normal = args.iter().any(|a| a == "--reminder");
    if !test && !normal {
        return false;
    }
    let count = due_count();
    let title = "Focus Recall";
    let body = if count > 0 {
        format!("{count} reviews due today")
    } else {
        "No reviews due today".to_string()
    };
    let shown = (test || count > 0) && show_toast(title, &body);
    log_line(&format!("mode={} due={} toast={}", if test { "test" } else { "daily" }, count, shown));
    true
}

fn valid_time(at: &str) -> Option<String> {
    let (h, m) = at.split_once(':')?;
    let h: u32 = h.parse().ok()?;
    let m: u32 = m.parse().ok()?;
    if h > 23 || m > 59 {
        return None;
    }
    Some(format!("{h:02}:{m:02}"))
}

fn run_schtasks(args: &[String]) -> (bool, String) {
    match Command::new("schtasks").args(args).output() {
        Ok(out) => {
            let mut text = String::from_utf8_lossy(&out.stdout).into_owned();
            text.push_str(&String::from_utf8_lossy(&out.stderr));
            (out.status.success(), text.trim().to_string())
        }
        Err(e) => (false, e.to_string()),
    }
}

// Create or replace the daily task. It launches this exe (wherever the app currently runs
// from), so after an update or a reinstall the next app start re-points it.
pub fn sync_schedule(at: &str) -> Result<String, String> {
    let Some(at) = valid_time(at) else { return Err(format!("bad time: {at}")) };
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let tr = format!("\"{}\" --reminder", exe.display());
    let (ok, out) = run_schtasks(&[
        "/Create".into(), "/F".into(), "/TN".into(), TASK_NAME.into(),
        "/TR".into(), tr, "/SC".into(), "DAILY".into(), "/ST".into(), at.clone(),
        "/RL".into(), "LIMITED".into(),
    ]);
    if ok { Ok(at) } else { Err(out) }
}

pub fn remove_schedule() -> bool {
    let (ok, _) = run_schtasks(&["/Delete".into(), "/F".into(), "/TN".into(), TASK_NAME.into()]);
    ok
}

pub fn schedule_info() -> serde_json::Value {
    let (ok, out) = run_schtasks(&["/Query".into(), "/TN".into(), TASK_NAME.into(), "/FO".into(), "LIST".into()]);
    let next = out.lines().find_map(|l| {
        let l = l.trim();
        l.to_lowercase().starts_with("next run time")
            .then(|| l.splitn(2, ':').nth(1).map(|v| v.trim().to_string()))
            .flatten()
    });
    json!({ "ok": true, "exists": ok, "next": next.unwrap_or_default() })
}
