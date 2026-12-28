// One SQLite file holds the whole app state (this is the Rust port of the old db/store.js).
// Every write is a single transaction, so a crash or a bad payload can never leave half a state behind.
//
// The rows carry the columns the views filter on (done/doneAt, book, d, k) plus the full JSON
// record in `data`, which stays the source of truth: a newer app version can add fields without
// needing a schema migration.
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Map, Value};

pub const SCHEMA: i64 = 2;
pub const FILE_NAME: &str = "focus-recall.db";
// The JSON payload's own shape version. A newer file must never be written by
// this build; bump this together with store.jsx's VERSION.
const PAYLOAD_VERSION: i64 = 4;

const TABLES: &str = "
CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, title TEXT, q TEXT, status TEXT, done INTEGER, doneAt TEXT, due TEXT, src TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS books (id TEXT PRIMARY KEY, title TEXT, author TEXT, created TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, book TEXT, date TEXT, tag TEXT, min INTEGER, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (d TEXT, min INTEGER, task TEXT);
CREATE TABLE IF NOT EXISTS plans (d TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS goals (k TEXT PRIMARY KEY, verdict TEXT, reviewedAt TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS routines (k TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS backup (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT, at TEXT);
CREATE TABLE IF NOT EXISTS daily_backup (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT, at TEXT);
CREATE INDEX IF NOT EXISTS tasks_done ON tasks(done, doneAt);
CREATE INDEX IF NOT EXISTS items_book ON items(book);
CREATE INDEX IF NOT EXISTS sessions_d ON sessions(d);
";

pub struct Store {
    pub(crate) conn: Mutex<Option<Connection>>,
    pub(crate) file: PathBuf,
    pub(crate) dir: PathBuf,
}

fn parse_obj(text: &str) -> Option<Value> {
    serde_json::from_str::<Value>(text)
        .ok()
        .filter(|v| v.is_object())
}

fn parse_arr(text: &str) -> Vec<Value> {
    match serde_json::from_str::<Value>(text) {
        Ok(Value::Array(a)) => a,
        _ => vec![],
    }
}

// JSON-ish coercion, matching what String(x) did on the JS side.
fn text_of(v: Option<&Value>) -> String {
    match v {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(s)) => s.clone(),
        Some(other) => other.to_string(),
    }
}

fn int_of(v: Option<&Value>) -> i64 {
    match v {
        Some(Value::Number(n)) => n
            .as_f64()
            .map(|f| f.round() as i64)
            .or_else(|| n.as_i64())
            .unwrap_or(0),
        Some(Value::String(s)) => s.parse::<f64>().map(|f| f.round() as i64).unwrap_or(0),
        _ => 0,
    }
}

fn bool_of(v: Option<&Value>) -> bool {
    match v {
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().unwrap_or(0.0) != 0.0,
        Some(Value::String(s)) => !s.is_empty() && s != "false",
        _ => false,
    }
}

fn arr<'a>(v: Option<&'a Value>) -> &'a [Value] {
    v.and_then(|x| x.as_array()).map(|a| a.as_slice()).unwrap_or(&[])
}

fn obj<'a>(v: Option<&'a Value>) -> Option<&'a Map<String, Value>> {
    v.and_then(|x| x.as_object())
}

fn meta(conn: &Connection, key: &str) -> String {
    conn.query_row("SELECT v FROM meta WHERE k = ?1", [key], |r| {
        r.get::<_, Option<String>>(0)
    })
    .optional()
    .ok()
    .flatten()
    .flatten()
    .unwrap_or_default()
}

fn set_meta(conn: &Connection, key: &str, value: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
        params![key, value],
    )?;
    Ok(())
}

// rows come back in insertion order, which is what the focus chart wants
fn rows_of(conn: &Connection, table: &str) -> Vec<Value> {
    let sql = format!("SELECT data FROM {table} ORDER BY rowid");
    let mut st = match conn.prepare(&sql) {
        Ok(s) => s,
        Err(_) => return vec![],
    };
    let rows = st.query_map([], |r| r.get::<_, String>(0));
    match rows {
        Ok(it) => it
            .filter_map(|r| r.ok())
            .filter_map(|t| parse_obj(&t))
            .collect(),
        Err(_) => vec![],
    }
}

pub(crate) fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub(crate) fn utc_day() -> String {
    let secs = now_secs();
    let days = secs.div_euclid(86400);
    // unix days -> civil date (Howard Hinnant algorithm)
    let z = days + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!("{y:04}-{m:02}-{d:02}")
}

pub(crate) fn valid_day(day: &str) -> bool {
    day.is_ascii()
        && day.len() == 10
        && day.as_bytes()[4] == b'-'
        && day.as_bytes()[7] == b'-'
        && day[..4].chars().all(|c| c.is_ascii_digit())
        && day[5..7].chars().all(|c| c.is_ascii_digit())
        && day[8..].chars().all(|c| c.is_ascii_digit())
}

fn id_of(value: &Value) -> String {
    match value {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => String::new(),
    }
}

fn check_id_rows(value: Option<&Value>, table: &str) -> Result<(), String> {
    let Some(value) = value else { return Ok(()) };
    let rows = value.as_array().ok_or_else(|| format!("{table} must be an array"))?;
    let mut seen = HashSet::new();
    for row in rows {
        let object = row.as_object().ok_or_else(|| format!("{table} contains a non-object row"))?;
        let id = object.get("id").map(id_of).unwrap_or_default();
        if id.is_empty() {
            return Err(format!("{table} contains a row without an id"));
        }
        if !seen.insert(id) {
            return Err(format!("{table} contains a duplicate id"));
        }
    }
    Ok(())
}

// Reject payloads that would silently lose rows while being copied to the
// indexed tables. The raw JSON must stay in step with those tables.
fn validate_payload(payload: &Value) -> Result<(), String> {
    if !payload.is_object() {
        return Err("payload must be an object".into());
    }
    check_id_rows(payload.get("tasks"), "tasks")?;
    check_id_rows(payload.get("books"), "books")?;
    check_id_rows(payload.get("items"), "items")?;
    if let Some(log) = payload.get("log") {
        let rows = log.as_array().ok_or("log must be an array")?;
        if rows.iter().any(|row| {
            row.as_object()
                .and_then(|o| o.get("d"))
                .map(|d| d.as_str().unwrap_or("").is_empty())
                .unwrap_or(true)
        }) {
            return Err("log contains a row without a day".into());
        }
    }
    for (key, object) in [("plan", true), ("goals", true), ("routines", false)] {
        if let Some(value) = payload.get(key) {
            let map = value.as_object().ok_or_else(|| format!("{key} must be an object"))?;
            if object && map.values().any(|v| !v.is_object()) {
                return Err(format!("{key} contains a non-object value"));
            }
            if key == "plan" && map.keys().any(|k| k.is_empty()) {
                return Err("plan contains an empty day".into());
            }
        }
    }
    if let Some(routines) = payload.get("routines").and_then(|v| v.as_object()) {
        for key in ["am", "pm"] {
            if let Some(value) = routines.get(key) {
                if !value.is_array() {
                    return Err(format!("routines.{key} must be an array"));
                }
            }
        }
    }
    Ok(())
}

impl Store {
    pub fn open(dir: &Path) -> rusqlite::Result<Store> {
        let _ = std::fs::create_dir_all(dir);
        let file = dir.join(FILE_NAME);
        let conn = Connection::open(&file)?;
        // durable writes, and a readable file while the app runs
        conn.execute_batch(
            "PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;",
        )?;
        conn.execute_batch(TABLES)?;
        // Phase 2 adds the IELTS tables in the same file. The legacy tables and
        // their payload stay untouched, so an older build still reads its data.
        crate::ielts_repo::ensure_schema(&conn)?;
        std::fs::create_dir_all(dir.join("assets")).map_err(|e| {
            rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_IOERR),
                Some(format!("cannot create assets directory: {e}")),
            )
        })?;
        let version: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if version < SCHEMA {
            conn.execute_batch(&format!("PRAGMA user_version = {SCHEMA}"))?;
        }
        Ok(Store {
            conn: Mutex::new(Some(conn)),
            file,
            dir: dir.to_path_buf(),
        })
    }

    // The window still opens when the file cannot be opened; reading then answers the error instead.
    pub fn unavailable(dir: &Path) -> Store {
        Store {
            conn: Mutex::new(None),
            file: dir.join(FILE_NAME),
            dir: dir.to_path_buf(),
        }
    }

    // The whole state, in the shape the renderer's store already expects.
    pub fn read_all(&self) -> Value {
        let guard = match self.conn.lock() {
            Ok(g) => g,
            Err(_) => return json!({ "data": null, "raw": null, "error": "database locked" }),
        };
        let db = match guard.as_ref() {
            Some(c) => c,
            None => {
                return json!({ "data": null, "raw": null, "error": "database not open" })
            }
        };
        let raw = meta(db, "last_json");
        let bak = db
            .query_row("SELECT json FROM backup WHERE id = 1", [], |r| {
                r.get::<_, Option<String>>(0)
            })
            .optional()
            .ok()
            .flatten()
            .flatten()
            .unwrap_or_default();
        let base = parse_obj(&raw)
            .or_else(|| parse_obj(&bak))
            .unwrap_or_else(|| json!({}));

        let mut goals = Map::new();
        if let Ok(mut st) = db.prepare("SELECT k, data FROM goals ORDER BY rowid") {
            if let Ok(it) = st.query_map([], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            }) {
                for row in it.flatten() {
                    let parsed = parse_obj(&row.1).unwrap_or_else(|| json!({}));
                    goals.insert(row.0, parsed);
                }
            }
        }
        let mut plan = Map::new();
        if let Ok(mut st) = db.prepare("SELECT d, data FROM plans ORDER BY rowid") {
            if let Ok(it) = st.query_map([], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            }) {
                for row in it.flatten() {
                    let parsed = parse_obj(&row.1).unwrap_or_else(|| json!({}));
                    plan.insert(row.0, parsed);
                }
            }
        }
        let mut routines = Map::new();
        routines.insert("am".into(), json!([]));
        routines.insert("pm".into(), json!([]));
        if let Ok(mut st) = db.prepare("SELECT k, data FROM routines") {
            if let Ok(it) = st.query_map([], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            }) {
                for row in it.flatten() {
                    routines.insert(row.0, Value::Array(parse_arr(&row.1)));
                }
            }
        }

        let counts: i64 = db
            .query_row(
                "SELECT (SELECT COUNT(*) FROM tasks) + (SELECT COUNT(*) FROM items) + (SELECT COUNT(*) FROM books)
                 + (SELECT COUNT(*) FROM sessions) + (SELECT COUNT(*) FROM plans) + (SELECT COUNT(*) FROM goals) AS n",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let log: Vec<Value> = db
            .prepare("SELECT d, min, task FROM sessions ORDER BY rowid")
            .and_then(|mut st| {
                let rows = st.query_map([], |r| {
                    Ok(json!({
                        "d": r.get::<_, Option<String>>(0)?.unwrap_or_default(),
                        "min": r.get::<_, Option<i64>>(1)?.unwrap_or(0),
                        "task": r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                    }))
                })?;
                Ok(rows.filter_map(|r| r.ok()).collect())
            })
            .unwrap_or_default();

        let data = if counts > 0 || !raw.is_empty() || !bak.is_empty() {
            // Keep every extra key of the full payload (flashcards, review logs,
            // notes, boxes, catchup, cfg, ui, ...), then refresh the values that
            // have their own tables. Drop nothing: the payload is the source of truth.
            let mut map = base.as_object().cloned().unwrap_or_default();
            // sessions carry their columns directly, not a JSON blob
            map.insert("tasks".into(), json!(rows_of(db, "tasks")));
            map.insert("books".into(), json!(rows_of(db, "books")));
            map.insert("items".into(), json!(rows_of(db, "items")));
            map.insert("log".into(), json!(log));
            map.insert("plan".into(), Value::Object(plan));
            map.insert("routines".into(), Value::Object(routines));
            map.insert("goals".into(), Value::Object(goals));
            Value::Object(map)
        } else {
            Value::Null
        };

        let has_raw = parse_obj(&raw).is_some();
        let has_bak = parse_obj(&bak).is_some();
        let version = base
            .get("v")
            .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
            .unwrap_or(0);
        // A missing or corrupt payload falls back to the previous good one, exactly like the old backup key did.
        json!({
            "data": data,
            "raw": if has_raw { Value::String(raw) } else if has_bak { Value::String(bak) } else { Value::Null },
            "recovered": !has_raw && has_bak,
            "version": version,
            "file": self.file.to_string_lossy(),
        })
    }

    // The dated daily copy, for the one-click restore in Settings.
    pub fn daily_backup(&self) -> Value {
        let guard = match self.conn.lock() { Ok(g) => g, Err(_) => return json!({ "ok": false, "error": "database locked" }) };
        let db = match guard.as_ref() { Some(c) => c, None => return json!({ "ok": false, "error": "database not open" }) };
        let row = db.query_row("SELECT json, at FROM daily_backup WHERE id = 1", [], |r| Ok((r.get::<_, Option<String>>(0)?, r.get::<_, Option<String>>(1)?))).optional();
        match row { Ok(Some((Some(json), at))) => json!({ "ok": true, "json": json, "at": at.unwrap_or_default() }), _ => json!({ "ok": false, "error": "no backup" }) }
    }

    pub fn daily_backup_at(&self) -> Value {
        let guard = match self.conn.lock() { Ok(g) => g, Err(_) => return json!({ "ok": false, "error": "database locked" }) };
        let db = match guard.as_ref() { Some(c) => c, None => return json!({ "ok": false, "error": "database not open" }) };
        let at: Option<String> = db.query_row("SELECT at FROM daily_backup WHERE id = 1", [], |r| r.get(0)).optional().ok().flatten().flatten();
        match at {
            Some(at) => json!({ "ok": true, "at": at }),
            None => json!({ "ok": false, "error": "no backup" }),
        }
    }

    // Take the current good payload at once. Import calls this before replacing
    // everything, so the pre-import state is always available for restore.
    pub fn snapshot(&self, day: &str) -> Value {
        let guard = match self.conn.lock() { Ok(g) => g, Err(_) => return json!({ "ok": false, "error": "database locked" }) };
        let db = match guard.as_ref() { Some(c) => c, None => return json!({ "ok": false, "error": "database not open" }) };
        let prev = meta(db, "last_json");
        if prev.is_empty() {
            return json!({ "ok": false, "error": "no data to snapshot" });
        }
        let day = if valid_day(day) { day.to_string() } else { utc_day() };
        match db.execute(
            "INSERT INTO daily_backup (id, json, at) VALUES (1, ?1, ?2)
             ON CONFLICT(id) DO UPDATE SET json = excluded.json, at = excluded.at",
            params![prev, day],
        ) {
            Ok(_) => json!({ "ok": true, "at": day }),
            Err(e) => json!({ "ok": false, "error": e.to_string() }),
        }
    }

    // DELETE + INSERT inside one transaction: a few hundred small rows, well under a frame.
    #[cfg(test)]
    pub fn write_all(&self, text: &str) -> Value {
        self.write_all_on(text, "")
    }

    pub fn write_all_on(&self, text: &str, day: &str) -> Value {
        let parsed: Value = match serde_json::from_str(text) {
            Ok(v @ Value::Object(_)) => v,
            _ => return json!({ "ok": false, "error": "invalid payload" }),
        };
        if let Err(error) = validate_payload(&parsed) {
            return json!({ "ok": false, "error": error });
        }
        let new_v = parsed.get("v").and_then(|v| v.as_i64()).unwrap_or(0);
        if new_v > PAYLOAD_VERSION {
            return json!({ "ok": false, "error": "data comes from a newer app version" });
        }
        let mut guard = match self.conn.lock() {
            Ok(g) => g,
            Err(_) => return json!({ "ok": false, "error": "database locked" }),
        };
        let db = match guard.as_mut() {
            Some(c) => c,
            None => return json!({ "ok": false, "error": "database not open" }),
        };
        let version: i64 = db.query_row("PRAGMA user_version", [], |row| row.get(0)).unwrap_or(0);
        if version > SCHEMA {
            return json!({ "ok": false, "error": "database schema is newer than this app" });
        }
        let prev = meta(db, "last_json");
        let prev_v = parse_obj(&prev).and_then(|p| p.get("v").and_then(|v| v.as_i64())).unwrap_or(0);
        if prev_v > new_v {
            return json!({ "ok": false, "error": "refusing to overwrite newer data" });
        }
        let tx = match db.transaction() {
            Ok(t) => t,
            Err(e) => return json!({ "ok": false, "error": e.to_string() }),
        };

        let run = (|| -> rusqlite::Result<()> {
            tx.execute_batch(
                "DELETE FROM tasks; DELETE FROM books; DELETE FROM items; DELETE FROM sessions;
                 DELETE FROM plans; DELETE FROM goals; DELETE FROM routines;",
            )?;

            {
                let mut st = tx.prepare(
                    "INSERT INTO tasks (id, title, q, status, done, doneAt, due, src, data) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                )?;
                for t in arr(parsed.get("tasks")) {
                    let id = text_of(t.get("id"));
                    st.execute(params![
                        id,
                        text_of(t.get("title")),
                        text_of(t.get("q")),
                        text_of(t.get("status")),
                        bool_of(t.get("done")) as i64,
                        text_of(t.get("doneAt")),
                        text_of(t.get("due")),
                        text_of(t.get("src")),
                        t.to_string(),
                    ])?;
                }
            }
            {
                let mut st = tx.prepare(
                    "INSERT INTO books (id, title, author, created, data) VALUES (?1, ?2, ?3, ?4, ?5)",
                )?;
                for b in arr(parsed.get("books")) {
                    let id = text_of(b.get("id"));
                    st.execute(params![
                        id,
                        text_of(b.get("title")),
                        text_of(b.get("author")),
                        text_of(b.get("created")),
                        b.to_string(),
                    ])?;
                }
            }
            {
                let mut st = tx.prepare(
                    "INSERT INTO items (id, book, date, tag, min, data) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                )?;
                for i in arr(parsed.get("items")) {
                    let id = text_of(i.get("id"));
                    st.execute(params![
                        id,
                        text_of(i.get("book")),
                        text_of(i.get("date")),
                        text_of(i.get("tag")),
                        int_of(i.get("min")),
                        i.to_string(),
                    ])?;
                }
            }
            {
                let mut st = tx.prepare("INSERT INTO sessions (d, min, task) VALUES (?1, ?2, ?3)")?;
                for l in arr(parsed.get("log")) {
                    let d = text_of(l.get("d"));
                    st.execute(params![d, int_of(l.get("min")), text_of(l.get("task"))])?;
                }
            }
            {
                let mut st = tx.prepare("INSERT INTO plans (d, data) VALUES (?1, ?2)")?;
                for (d, v) in obj(parsed.get("plan")).into_iter().flatten() {
                    if v.is_object() {
                        st.execute(params![d.clone(), v.to_string()])?;
                    }
                }
            }
            {
                let mut st = tx.prepare(
                    "INSERT INTO goals (k, verdict, reviewedAt, data) VALUES (?1, ?2, ?3, ?4)",
                )?;
                for (k, v) in obj(parsed.get("goals")).into_iter().flatten() {
                    if v.is_object() {
                        st.execute(params![
                            k.clone(),
                            text_of(v.get("verdict")),
                            text_of(v.get("reviewedAt")),
                            v.to_string(),
                        ])?;
                    }
                }
            }
            {
                let mut st = tx.prepare("INSERT INTO routines (k, data) VALUES (?1, ?2)")?;
                for k in ["am", "pm"] {
                    if let Some(v) = parsed.get("routines").and_then(|r| r.get(k)) {
                        if v.is_array() {
                            st.execute(params![k, v.to_string()])?;
                        }
                    }
                }
            }
            // a dated copy a day: the first write of a new day keeps the previous payload whole,
            // so one bad import never costs months of work (see db::daily_backup)
            // The renderer passes its local calendar day; the UTC date is only a
            // fallback for older/raw callers.
            let today = if valid_day(day) { day.to_string() } else { utc_day() };
            let already = tx.query_row("SELECT at FROM daily_backup WHERE id = 1", [], |r| r.get::<_, Option<String>>(0)).optional().ok().flatten().flatten().unwrap_or_default();
            if already != today && !prev.is_empty() {
                tx.execute("INSERT INTO daily_backup (id, json, at) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET json = excluded.json, at = excluded.at", params![prev, today])?;
            }
            // the previous good payload rolls into the single backup row
            if !prev.is_empty() {
                tx.execute(
                    "INSERT INTO backup (id, json, at) VALUES (1, ?1, ?2)
                     ON CONFLICT(id) DO UPDATE SET json = excluded.json, at = excluded.at",
                    params![prev, now_secs().to_string()],
                )?;
            }
            set_meta(&tx, "last_json", text)?;
            Ok(())
        })();

        if let Err(e) = run {
            return json!({ "ok": false, "error": e.to_string() });
        }
        match tx.commit() {
            Ok(_) => json!({ "ok": true, "at": now_secs() }),
            Err(e) => json!({ "ok": false, "error": e.to_string() }),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn read_all_keeps_flashcards_and_extra_payload_keys() {
        let dir = std::env::temp_dir().join(format!("focus-recall-db-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let payload = json!({
            "tasks": [],
            "items": [],
            "books": [],
            "fc": { "notes": [{ "id": 1 }], "cards": [{ "id": 2 }], "decks": [{ "id": 1, "name": "Default" }] },
            "reviewLog": [{ "id": 9, "rating": 3 }],
            "catchup": { "day": "2026-12-19", "n": 2 },
            "cfg": { "lang": "fa" },
            "v": 4
        });
        {
            let store = Store::open(&dir).unwrap();
            let res = store.write_all(&payload.to_string());
            assert_eq!(res["ok"], true);
            let read = store.read_all();
            let data = &read["data"];
            assert_eq!(data["fc"]["cards"].as_array().unwrap().len(), 1);
            assert_eq!(data["fc"]["decks"][0]["name"], "Default");
            assert_eq!(data["reviewLog"].as_array().unwrap().len(), 1);
            assert_eq!(data["catchup"]["n"], 2);
            assert_eq!(data["cfg"]["lang"], "fa");
        }
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_rows_without_ids_and_payloads_from_newer_versions() {
        let dir = std::env::temp_dir().join(format!("focus-recall-db-validation-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let store = Store::open(&dir).unwrap();
        let missing_id = json!({ "tasks": [{ "title": "no id" }], "v": 4 });
        assert_eq!(store.write_all(&missing_id.to_string())["ok"], false);
        let duplicate = json!({ "tasks": [{ "id": "a" }, { "id": "a" }], "v": 4 });
        assert_eq!(store.write_all(&duplicate.to_string())["ok"], false);
        let newer = json!({ "tasks": [], "v": 5 });
        assert_eq!(store.write_all(&newer.to_string())["ok"], false);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn snapshot_keeps_the_previous_payload_under_the_given_day() {
        let dir = std::env::temp_dir().join(format!("focus-recall-db-snapshot-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let store = Store::open(&dir).unwrap();
        let payload = json!({ "tasks": [], "items": [], "books": [], "v": 4 });
        assert_eq!(store.write_all_on(&payload.to_string(), "2026-12-27")["ok"], true);
        assert_eq!(store.snapshot("2026-12-28")["ok"], true);
        let backup = store.daily_backup();
        assert_eq!(backup["ok"], true);
        assert_eq!(backup["at"], "2026-12-28");
        assert!(backup["json"].as_str().unwrap().contains("\"v\":4"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}

// The Electron build kept its file in %APPDATA%/Focus Recall. First launch copies it over, so
// upgrading the shell is invisible to the user's data.
pub fn migrate_legacy(legacy: &Path, dir: &Path) -> Result<(), String> {
    let target = dir.join(FILE_NAME);
    if target.exists() {
        return Ok(());
    }
    let source = legacy.join(FILE_NAME);
    if !source.exists() {
        return Ok(());
    }
    std::fs::create_dir_all(dir).map_err(|e| format!("cannot create app data directory: {e}"))?;
    let temp = dir.join("focus-recall.migrating.db");
    let _ = std::fs::remove_file(&temp);
    // Use SQLite's online backup API, not a byte copy: it includes committed WAL
    // frames and produces one consistent database file. Only then replace it
    // atomically. A failed migration must not leave a fresh empty target behind.
    let result = (|| -> Result<(), String> {
        let src = Connection::open(&source).map_err(|e| format!("cannot open legacy database: {e}"))?;
        let mut dst = Connection::open(&temp).map_err(|e| format!("cannot create migration target: {e}"))?;
        {
            let backup = rusqlite::backup::Backup::new(&src, &mut dst)
                .map_err(|e| format!("cannot start legacy backup: {e}"))?;
            backup.run_to_completion(5, Duration::from_millis(10), None)
                .map_err(|e| format!("legacy backup failed: {e}"))?;
        }
        drop(dst);
        drop(src);
        let check = Connection::open(&temp).map_err(|e| format!("cannot open migrated database: {e}"))?;
        let status: String = check.query_row("PRAGMA integrity_check", [], |row| row.get(0))
            .map_err(|e| format!("cannot verify migrated database: {e}"))?;
        drop(check);
        if status != "ok" {
            return Err(format!("legacy database failed integrity check: {status}"));
        }
        for suffix in ["-wal", "-shm"] {
            let _ = std::fs::remove_file(format!("{}{}", target.to_string_lossy(), suffix));
        }
        std::fs::rename(&temp, &target).map_err(|e| format!("cannot finish legacy migration: {e}"))
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    result
}
