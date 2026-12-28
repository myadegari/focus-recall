// IELTS content lives beside the legacy payload, not inside it. Each entity kind
// has its own table so a large test bank or thousands of attempts never inflate
// the small JSON payload that the renderer boots from.
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::backup::Backup;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};

use crate::b64;
use crate::db;

// camelCase API kinds -> indexed tables. Keep this allowlist the only place SQL
// table names come from: callers can never inject a table name.
pub const KIND_TABLES: &[(&str, &str)] = &[
    ("studyGoals", "ielts_study_goals"),
    ("resources", "ielts_resources"),
    ("annotations", "ielts_annotations"),
    ("tests", "ielts_tests"),
    ("sections", "ielts_sections"),
    ("questions", "ielts_questions"),
    ("attempts", "ielts_attempts"),
    ("answers", "ielts_answers"),
    ("writingPrompts", "ielts_writing_prompts"),
    ("speakingPrompts", "ielts_speaking_prompts"),
    ("writingAttempts", "ielts_writing_attempts"),
    ("speakingAttempts", "ielts_speaking_attempts"),
    ("recallPrompts", "ielts_recall_prompts"),
    ("recallResponses", "ielts_recall_responses"),
    ("errors", "ielts_errors"),
    ("planItems", "ielts_plan_items"),
    ("sessions", "ielts_sessions"),
    ("cards", "ielts_cards"),
    ("mockSessions", "ielts_mock_sessions"),
];

const ASSET_EXTENSIONS: &[&str] = &[
    "mp3", "wav", "m4a", "ogg", "opus", "webm", "flac", "jpg", "jpeg", "png", "webp",
    "gif", "pdf", "epub", "txt", "json", "csv", "zip", "apkg",
];
const MAX_ASSET_BYTES: usize = 200 * 1024 * 1024;

pub fn ensure_schema(conn: &Connection) -> rusqlite::Result<()> {
    for (_, table) in KIND_TABLES {
        conn.execute_batch(&format!(
            "CREATE TABLE IF NOT EXISTS {table} (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                deleted INTEGER NOT NULL DEFAULT 0,
                data TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS {table}_updated ON {table}(updated_at);"
        ))?;
    }
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS ielts_assets (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            mime TEXT NOT NULL,
            size INTEGER NOT NULL,
            file TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            data TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS ielts_assets_created ON ielts_assets(created_at);",
    )?;
    Ok(())
}

fn table_for(kind: &str) -> Result<&'static str, String> {
    KIND_TABLES
        .iter()
        .find(|(name, _)| *name == kind)
        .map(|(_, table)| *table)
        .ok_or_else(|| format!("unknown IELTS kind: {kind}"))
}

fn validate_id(id: &str) -> Result<(), String> {
    if id.is_empty() || id.len() > 200 {
        return Err("invalid id".into());
    }
    if id.chars().any(|c| c.is_control()) {
        return Err("invalid id".into());
    }
    Ok(())
}

fn validate_entity(kind: &str, id: &str, value: &Value) -> Result<(), String> {
    validate_id(id)?;
    let object = value.as_object().ok_or("entity must be an object")?;
    if let Some(value_id) = object.get("id") {
        let same = match value_id {
            Value::String(s) => s == id,
            Value::Number(n) => n.to_string() == id,
            _ => false,
        };
        if !same {
            return Err("entity id does not match the repository id".into());
        }
    }
    if kind == "attempts" {
        if let Some(answers) = object.get("answers") {
            if !answers.is_array() {
                return Err("attempt.answers must be an array".into());
            }
        }
        if let Some(status) = object.get("status").and_then(|v| v.as_str()) {
            if !["in_progress", "finished", "abandoned"].contains(&status) {
                return Err("attempt.status is not recognised".into());
            }
        }
    }
    Ok(())
}

fn is_finished_attempt(value: &Value) -> bool {
    value
        .get("status")
        .and_then(|v| v.as_str())
        .map(|s| s == "finished")
        .unwrap_or(false)
}

fn fail(error: impl Into<String>) -> Value {
    json!({ "ok": false, "error": error.into() })
}

fn asset_path(dir: &Path, file: &str) -> PathBuf {
    dir.join("assets").join(file)
}

fn remove_file_if_exists(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) {
        Ok(_) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("cannot remove file: {e}")),
    }
}

fn remove_dir_if_exists(path: &Path) -> Result<(), String> {
    match fs::remove_dir_all(path) {
        Ok(_) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("cannot remove directory: {e}")),
    }
}

fn copy_dir_all(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| format!("cannot create directory: {e}"))?;
    for entry in fs::read_dir(src).map_err(|e| format!("cannot read directory: {e}"))? {
        let entry = entry.map_err(|e| format!("cannot read directory entry: {e}"))?;
        let file_type = entry.file_type().map_err(|e| format!("cannot inspect file: {e}"))?;
        let target = dst.join(entry.file_name());
        if file_type.is_dir() {
            copy_dir_all(&entry.path(), &target)?;
        } else if file_type.is_file() {
            fs::copy(entry.path(), target).map_err(|e| format!("cannot copy asset: {e}"))?;
        }
    }
    Ok(())
}

fn count_files(dir: &Path) -> usize {
    let Ok(entries) = fs::read_dir(dir) else { return 0 };
    let mut count = 0;
    for entry in entries.flatten() {
        let Ok(kind) = entry.file_type() else { continue };
        if kind.is_dir() {
            count += count_files(&entry.path());
        } else if kind.is_file() {
            count += 1;
        }
    }
    count
}

fn stamp_for(day: Option<&str>) -> String {
    match day {
        Some(day) if db::valid_day(day) => day.to_string(),
        _ => format!("{}-{}", db::utc_day(), db::now_secs()),
    }
}

fn next_unique_dir(root: &Path, stamp: &str) -> PathBuf {
    let first = root.join(stamp);
    if !first.exists() {
        return first;
    }
    for n in 2..10_000 {
        let candidate = root.join(format!("{stamp}-{n}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    root.join(format!("{stamp}-{}", db::now_secs()))
}

impl db::Store {
    // ---- Generic IELTS repository --------------------------------------------

    pub fn put_entity(&self, kind: &str, id: &str, value: &Value) -> Value {
        let table = match table_for(kind) {
            Ok(table) => table,
            Err(error) => return fail(error),
        };
        if let Err(error) = validate_entity(kind, id, value) {
            return fail(error);
        }
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let table_exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
                [table],
                |row| row.get(0),
            )
            .unwrap_or(0);
        if table_exists == 0 {
            return fail("database schema is missing the IELTS tables");
        }
        if kind == "attempts" {
            let previous: Option<String> = conn
                .query_row(
                    &format!("SELECT data FROM {table} WHERE id = ?1"),
                    [id],
                    |row| row.get(0),
                )
                .optional()
                .ok()
                .flatten();
            if let Some(previous) = previous {
                if serde_json::from_str::<Value>(&previous)
                    .map(|value| is_finished_attempt(&value))
                    .unwrap_or(false)
                {
                    return fail("finished attempts are immutable; create a new attempt");
                }
            }
        }
        let now = db::now_secs().to_string();
        let sql = format!(
            "INSERT INTO {table} (id, created_at, updated_at, deleted, data)
             VALUES (?1, ?2, ?2, 0, ?3)
             ON CONFLICT(id) DO UPDATE SET
                updated_at = excluded.updated_at,
                deleted = 0,
                data = excluded.data"
        );
        match conn.execute(&sql, params![id, now, value.to_string()]) {
            Ok(_) => json!({ "ok": true, "id": id, "kind": kind }),
            Err(error) => fail(error.to_string()),
        }
    }

    pub fn get_entity(&self, kind: &str, id: &str) -> Value {
        let table = match table_for(kind) {
            Ok(table) => table,
            Err(error) => return fail(error),
        };
        if let Err(error) = validate_id(id) {
            return fail(error);
        }
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let row = conn
            .query_row(
                &format!(
                    "SELECT data, deleted, created_at, updated_at FROM {table} WHERE id = ?1"
                ),
                [id],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, i64>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                    ))
                },
            )
            .optional();
        match row {
            Ok(Some((raw, deleted, created_at, updated_at))) => {
                match serde_json::from_str::<Value>(&raw) {
                    Ok(data) => json!({
                        "ok": true,
                        "id": id,
                        "kind": kind,
                        "data": data,
                        "deleted": deleted != 0,
                        "createdAt": created_at,
                        "updatedAt": updated_at,
                    }),
                    Err(error) => fail(format!("stored entity is not valid JSON: {error}")),
                }
            }
            Ok(None) => json!({ "ok": true, "id": id, "kind": kind, "data": Value::Null }),
            Err(error) => fail(error.to_string()),
        }
    }

    pub fn list_entities(&self, kind: &str, include_deleted: bool) -> Value {
        let table = match table_for(kind) {
            Ok(table) => table,
            Err(error) => return fail(error),
        };
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let sql = format!(
            "SELECT id, data, deleted, created_at, updated_at FROM {table}
             WHERE (?1 = 1 OR deleted = 0) ORDER BY rowid"
        );
        let result = (|| -> rusqlite::Result<Vec<Value>> {
            let mut statement = conn.prepare(&sql)?;
            let rows = statement.query_map([include_deleted as i64], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, i64>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                ))
            })?;
            let mut out = Vec::new();
            for row in rows {
                let (id, raw, deleted, created_at, updated_at) = row?;
                let data = serde_json::from_str::<Value>(&raw).unwrap_or(Value::Null);
                out.push(json!({
                    "id": id,
                    "data": data,
                    "deleted": deleted != 0,
                    "createdAt": created_at,
                    "updatedAt": updated_at,
                }));
            }
            Ok(out)
        })();
        match result {
            Ok(items) => json!({ "ok": true, "kind": kind, "items": items }),
            Err(error) => fail(error.to_string()),
        }
    }

    pub fn delete_entity(&self, kind: &str, id: &str) -> Value {
        let table = match table_for(kind) {
            Ok(table) => table,
            Err(error) => return fail(error),
        };
        if let Err(error) = validate_id(id) {
            return fail(error);
        }
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let now = db::now_secs().to_string();
        match conn.execute(
            &format!("UPDATE {table} SET deleted = 1, updated_at = ?2 WHERE id = ?1"),
            params![id, now],
        ) {
            Ok(0) => fail("entity not found"),
            Ok(_) => json!({ "ok": true, "id": id, "kind": kind, "deleted": true }),
            Err(error) => fail(error.to_string()),
        }
    }

    pub fn restore_entity(&self, kind: &str, id: &str) -> Value {
        let table = match table_for(kind) {
            Ok(table) => table,
            Err(error) => return fail(error),
        };
        if let Err(error) = validate_id(id) {
            return fail(error);
        }
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let now = db::now_secs().to_string();
        match conn.execute(
            &format!("UPDATE {table} SET deleted = 0, updated_at = ?2 WHERE id = ?1"),
            params![id, now],
        ) {
            Ok(0) => fail("entity not found"),
            Ok(_) => json!({ "ok": true, "id": id, "kind": kind, "deleted": false }),
            Err(error) => fail(error.to_string()),
        }
    }

    // ---- Assets --------------------------------------------------------------

    pub fn import_asset(
        &self,
        id: &str,
        name: &str,
        mime: &str,
        bytes: &[u8],
        meta: Option<&Value>,
    ) -> Value {
        if id.is_empty()
            || id.len() > 80
            || !id
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        {
            return fail("invalid asset id");
        }
        if name.len() > 500 || mime.len() > 200 {
            return fail("asset name or mime is too long");
        }
        if bytes.len() > MAX_ASSET_BYTES {
            return fail("asset is larger than the 200 MB limit");
        }
        let extension = name
            .rsplit_once('.')
            .map(|(_, ext)| ext.to_ascii_lowercase())
            .unwrap_or_default();
        if !ASSET_EXTENSIONS.contains(&extension.as_str()) {
            return fail("unsupported asset type");
        }
        let file = format!("{id}.{extension}");
        let assets = self.dir.join("assets");
        if let Err(error) = fs::create_dir_all(&assets) {
            return fail(format!("cannot create assets directory: {error}"));
        }
        let target = assets.join(&file);
        let temp = assets.join(format!(".{id}.importing"));
        let backup = assets.join(format!(".{id}.previous"));
        if let Err(error) = fs::write(&temp, bytes) {
            let _ = remove_file_if_exists(&temp);
            return fail(format!("cannot write asset: {error}"));
        }
        let had_previous = target.exists();
        if had_previous {
            if let Err(error) = fs::rename(&target, &backup) {
                let _ = remove_file_if_exists(&temp);
                return fail(format!("cannot replace asset: {error}"));
            }
        }
        if let Err(error) = fs::rename(&temp, &target) {
            if had_previous {
                let _ = fs::rename(&backup, &target);
            }
            let _ = remove_file_if_exists(&temp);
            return fail(format!("cannot finish asset import: {error}"));
        }
        let extra = match meta {
            Some(value) if value.is_object() => value.clone(),
            _ => json!({}),
        };
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => {
                let _ = remove_file_if_exists(&target);
                if had_previous {
                    let _ = fs::rename(&backup, &target);
                }
                return fail("database locked");
            }
        };
        let Some(conn) = guard.as_ref() else {
            let _ = remove_file_if_exists(&target);
            if had_previous {
                let _ = fs::rename(&backup, &target);
            }
            return fail("database not open");
        };
        let previous = conn
            .query_row(
                "SELECT file, created_at FROM ielts_assets WHERE id = ?1",
                [id],
                |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)),
            )
            .optional()
            .ok()
            .flatten();
        let now = db::now_secs().to_string();
        let created_at = previous
            .as_ref()
            .map(|(_, created)| created.clone())
            .unwrap_or_else(|| now.clone());
        if let Err(error) = conn.execute(
            "INSERT INTO ielts_assets (id, name, mime, size, file, created_at, updated_at, data)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name, mime = excluded.mime, size = excluded.size,
                file = excluded.file, updated_at = excluded.updated_at, data = excluded.data",
            params![
                id,
                name,
                mime,
                bytes.len() as i64,
                file,
                created_at,
                now,
                extra.to_string()
            ],
        ) {
            let _ = remove_file_if_exists(&target);
            if had_previous {
                let _ = fs::rename(&backup, &target);
            }
            return fail(format!("cannot store asset metadata: {error}"));
        }
        let _ = remove_file_if_exists(&backup);
        if let Some((old_file, _)) = previous {
            if old_file != file {
                let _ = remove_file_if_exists(&assets.join(old_file));
            }
        }
        json!({
            "ok": true,
            "asset": {
                "id": id,
                "name": name,
                "mime": mime,
                "size": bytes.len(),
                "file": file,
                "createdAt": created_at,
                "mimeType": mime,
            }
        })
    }

    pub fn list_assets(&self) -> Value {
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let result = (|| -> rusqlite::Result<Vec<Value>> {
            let mut statement = conn.prepare(
                "SELECT id, name, mime, size, file, created_at, updated_at FROM ielts_assets
                 ORDER BY created_at, rowid",
            )?;
            let rows = statement.query_map([], |row| {
                Ok(json!({
                    "id": row.get::<_, String>(0)?,
                    "name": row.get::<_, String>(1)?,
                    "mime": row.get::<_, String>(2)?,
                    "size": row.get::<_, i64>(3)?,
                    "file": row.get::<_, String>(4)?,
                    "createdAt": row.get::<_, String>(5)?,
                    "updatedAt": row.get::<_, String>(6)?,
                }))
            })?;
            rows.collect()
        })();
        match result {
            Ok(items) => json!({ "ok": true, "items": items }),
            Err(error) => fail(error.to_string()),
        }
    }

    pub fn read_asset(&self, id: &str) -> Value {
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let row = conn
            .query_row(
                "SELECT name, mime, size, file, created_at, updated_at FROM ielts_assets WHERE id = ?1",
                [id],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, i64>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                    ))
                },
            )
            .optional();
        let (name, mime, size, file, created_at, updated_at) = match row {
            Ok(Some(row)) => row,
            Ok(None) => return fail("asset not found"),
            Err(error) => return fail(error.to_string()),
        };
        let path = asset_path(&self.dir, &file);
        match fs::read(&path) {
            Ok(bytes) => json!({
                "ok": true,
                "data": b64::encode(&bytes),
                "asset": {
                    "id": id,
                    "name": name,
                    "mime": mime,
                    "size": size,
                    "file": file,
                    "createdAt": created_at,
                    "updatedAt": updated_at,
                }
            }),
            Err(error) => fail(format!("cannot read asset file: {error}")),
        }
    }

    pub fn delete_asset(&self, id: &str) -> Value {
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let file: Option<String> = conn
            .query_row("SELECT file FROM ielts_assets WHERE id = ?1", [id], |row| {
                row.get(0)
            })
            .optional()
            .ok()
            .flatten();
        let Some(file) = file else { return fail("asset not found") };
        if let Err(error) = remove_file_if_exists(&asset_path(&self.dir, &file)) {
            return fail(error);
        }
        match conn.execute("DELETE FROM ielts_assets WHERE id = ?1", [id]) {
            Ok(_) => json!({ "ok": true, "id": id, "deleted": true }),
            Err(error) => fail(error.to_string()),
        }
    }

    // ---- Full backup and restore --------------------------------------------

    pub fn backup_all(&self, day: Option<&str>) -> Value {
        let guard = match self.conn.lock() {
            Ok(guard) => guard,
            Err(_) => return fail("database locked"),
        };
        let Some(conn) = guard.as_ref() else {
            return fail("database not open");
        };
        let root = self.dir.join("backups");
        if let Err(error) = fs::create_dir_all(&root) {
            return fail(format!("cannot create backups directory: {error}"));
        }
        let target = next_unique_dir(&root, &stamp_for(day));
        let stamp = target
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_else(|| stamp_for(day));
        if let Err(error) = fs::create_dir_all(&target) {
            return fail(format!("cannot create backup directory: {error}"));
        }
        let result = (|| -> Result<usize, String> {
            let db_path = target.join(db::FILE_NAME);
            let mut destination = Connection::open(&db_path)
                .map_err(|error| format!("cannot create backup database: {error}"))?;
            {
                let backup = Backup::new(conn, &mut destination)
                    .map_err(|error| format!("cannot start database backup: {error}"))?;
                backup
                    .run_to_completion(5, Duration::from_millis(10), None)
                    .map_err(|error| format!("database backup failed: {error}"))?;
            }
            drop(destination);
            let assets_source = self.dir.join("assets");
            let assets_target = target.join("assets");
            if assets_source.exists() {
                copy_dir_all(&assets_source, &assets_target)?;
            } else {
                fs::create_dir_all(&assets_target)
                    .map_err(|error| format!("cannot create backup assets directory: {error}"))?;
            }
            let asset_count = count_files(&assets_target);
            let manifest = json!({
                "stamp": stamp,
                "createdAt": db::now_secs(),
                "schema": db::SCHEMA,
                "database": db::FILE_NAME,
                "assets": asset_count,
            });
            fs::write(
                target.join("manifest.json"),
                serde_json::to_string_pretty(&manifest)
                    .map_err(|error| format!("cannot write manifest: {error}"))?,
            )
            .map_err(|error| format!("cannot write manifest: {error}"))?;
            Ok(asset_count)
        })();
        match result {
            Ok(asset_count) => json!({
                "ok": true,
                "path": target.to_string_lossy(),
                "stamp": stamp,
                "assets": asset_count,
            }),
            Err(error) => {
                let _ = remove_dir_if_exists(&target);
                fail(error)
            }
        }
    }

    pub fn list_backups(&self) -> Value {
        let root = self.dir.join("backups");
        let Ok(entries) = fs::read_dir(&root) else {
            return json!({ "ok": true, "items": [] });
        };
        let mut out = Vec::new();
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let manifest = fs::read_to_string(path.join("manifest.json"))
                .ok()
                .and_then(|text| serde_json::from_str::<Value>(&text).ok());
            let Some(manifest) = manifest else { continue };
            out.push(json!({
                "path": path.to_string_lossy(),
                "stamp": manifest.get("stamp").cloned().unwrap_or(Value::Null),
                "createdAt": manifest.get("createdAt").cloned().unwrap_or(Value::Null),
                "schema": manifest.get("schema").cloned().unwrap_or(Value::Null),
                "assets": manifest.get("assets").cloned().unwrap_or(Value::Null),
            }));
        }
        out.sort_by(|a, b| {
            let left = a.get("stamp").and_then(|v| v.as_str()).unwrap_or("");
            let right = b.get("stamp").and_then(|v| v.as_str()).unwrap_or("");
            right.cmp(left)
        });
        json!({ "ok": true, "items": out })
    }

    fn restore_from_dir(&self, source: &Path) -> Result<(), String> {
        let source_db = source.join(db::FILE_NAME);
        let mut guard = self
            .conn
            .lock()
            .map_err(|_| "database locked".to_string())?;
        let conn = guard.as_mut().ok_or_else(|| "database not open".to_string())?;
        let origin = Connection::open(&source_db)
            .map_err(|error| format!("cannot open backup database: {error}"))?;
        {
            let backup = Backup::new(&origin, conn)
                .map_err(|error| format!("cannot start restore: {error}"))?;
            backup
                .run_to_completion(5, Duration::from_millis(10), None)
                .map_err(|error| format!("database restore failed: {error}"))?;
        }
        drop(origin);
        let source_assets = source.join("assets");
        let target_assets = self.dir.join("assets");
        let temp_assets = self.dir.join("assets.restoring");
        remove_dir_if_exists(&temp_assets)?;
        if source_assets.exists() {
            copy_dir_all(&source_assets, &temp_assets)?;
        } else {
            fs::create_dir_all(&temp_assets)
                .map_err(|error| format!("cannot create assets directory: {error}"))?;
        }
        remove_dir_if_exists(&target_assets)?;
        if let Err(error) = fs::rename(&temp_assets, &target_assets) {
            let _ = remove_dir_if_exists(&temp_assets);
            return Err(format!("cannot replace assets directory: {error}"));
        }
        Ok(())
    }

    pub fn restore_backup(&self, path: &str) -> Value {
        let root = self.dir.join("backups");
        let canonical_root = match root.canonicalize() {
            Ok(path) => path,
            Err(error) => return fail(format!("backups directory is unavailable: {error}")),
        };
        let source = match PathBuf::from(path).canonicalize() {
            Ok(path) => path,
            Err(error) => return fail(format!("backup not found: {error}")),
        };
        if source == canonical_root || !source.starts_with(&canonical_root) {
            return fail("backup must be inside the app backups directory");
        }
        let manifest = match fs::read_to_string(source.join("manifest.json"))
            .ok()
            .and_then(|text| serde_json::from_str::<Value>(&text).ok())
        {
            Some(manifest) if manifest.is_object() => manifest,
            _ => return fail("backup manifest is invalid"),
        };
        if manifest.get("schema").and_then(|v| v.as_i64()).unwrap_or(0) > db::SCHEMA {
            return fail("backup was created by a newer app version");
        }
        let source_db = source.join(db::FILE_NAME);
        let source_conn = match Connection::open(&source_db) {
            Ok(conn) => conn,
            Err(error) => return fail(format!("cannot open backup database: {error}")),
        };
        let integrity: String = match source_conn.query_row("PRAGMA integrity_check", [], |row| row.get(0)) {
            Ok(value) => value,
            Err(error) => return fail(format!("cannot verify backup database: {error}")),
        };
        let source_schema: i64 = source_conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap_or(0);
        drop(source_conn);
        if integrity != "ok" {
            return fail("backup database failed the integrity check");
        }
        if source_schema > db::SCHEMA {
            return fail("backup schema is newer than this app");
        }
        // Keep a safety copy before touching live data. If the restore fails
        // halfway, the safety copy is the rollback path.
        let safety = self.backup_all(None);
        let safety_path = safety.get("path").and_then(|v| v.as_str()).map(PathBuf::from);
        if let Err(error) = self.restore_from_dir(&source) {
            if let Some(safety_path) = safety_path {
                let _ = self.restore_from_dir(&safety_path);
            }
            return fail(error);
        }
        json!({
            "ok": true,
            "restored": manifest.get("stamp").cloned().unwrap_or(Value::Null),
            "safety": safety.get("path").cloned().unwrap_or(Value::Null),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Store;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "focus-recall-ielts-{name}-{}-{}",
            std::process::id(),
            db::now_secs()
        ));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn crud_soft_delete_and_attempt_immutability() {
        let dir = temp_dir("crud");
        let store = Store::open(&dir).unwrap();
        let test = json!({ "id": "t1", "title": "Reading test", "skill": "reading" });
        assert_eq!(store.put_entity("tests", "t1", &test)["ok"], true);
        assert_eq!(store.get_entity("tests", "t1")["data"]["title"], "Reading test");
        assert_eq!(store.list_entities("tests", false)["items"].as_array().unwrap().len(), 1);
        assert_eq!(store.delete_entity("tests", "t1")["ok"], true);
        assert_eq!(store.list_entities("tests", false)["items"].as_array().unwrap().len(), 0);
        assert_eq!(store.list_entities("tests", true)["items"].as_array().unwrap().len(), 1);
        assert_eq!(store.restore_entity("tests", "t1")["ok"], true);
        assert_eq!(store.list_entities("tests", false)["items"].as_array().unwrap().len(), 1);

        let attempt = json!({ "id": "a1", "testId": "t1", "status": "in_progress", "answers": [] });
        assert_eq!(store.put_entity("attempts", "a1", &attempt)["ok"], true);
        let finished = json!({ "id": "a1", "testId": "t1", "status": "finished", "answers": [] });
        assert_eq!(store.put_entity("attempts", "a1", &finished)["ok"], true);
        assert_eq!(store.put_entity("attempts", "a1", &finished)["ok"], false);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn assets_round_trip_and_delete_files() {
        let dir = temp_dir("assets");
        let store = Store::open(&dir).unwrap();
        let bytes = [0u8, 1, 2, 3, 250, 251, 252, 253, 254, 255];
        let result = store.import_asset("clip1", "clip.wav", "audio/wav", &bytes, None);
        assert_eq!(result["ok"], true, "{result}");
        assert!(dir.join("assets").join("clip1.wav").exists());
        let read = store.read_asset("clip1");
        assert_eq!(read["ok"], true);
        assert_eq!(b64::decode(read["data"].as_str().unwrap()).unwrap(), bytes);
        assert_eq!(store.list_assets()["items"].as_array().unwrap().len(), 1);
        assert_eq!(store.delete_asset("clip1")["ok"], true);
        assert!(!dir.join("assets").join("clip1.wav").exists());
        assert_eq!(store.read_asset("clip1")["ok"], false);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn full_backup_restores_entities_and_assets() {
        let dir = temp_dir("backup");
        let store = Store::open(&dir).unwrap();
        assert_eq!(
            store.put_entity("tests", "t1", &json!({ "id": "t1", "title": "Keep me" }))["ok"],
            true
        );
        let bytes = vec![1u8, 2, 3, 4, 5];
        assert_eq!(
            store.import_asset("a1", "sound.wav", "audio/wav", &bytes, None)["ok"],
            true
        );
        let backup = store.backup_all(Some("2026-12-28"));
        assert_eq!(backup["ok"], true, "{backup}");
        assert_eq!(store.list_backups()["items"].as_array().unwrap().len(), 1);
        assert_eq!(store.delete_asset("a1")["ok"], true);
        assert_eq!(store.delete_entity("tests", "t1")["ok"], true);
        let restored = store.restore_backup(backup["path"].as_str().unwrap());
        assert_eq!(restored["ok"], true, "{restored}");
        assert_eq!(store.get_entity("tests", "t1")["data"]["title"], "Keep me");
        assert_eq!(store.read_asset("a1")["ok"], true);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn migration_from_v1_creates_ielts_tables_and_preserves_old_data() {
        let dir = temp_dir("migration");
        fs::create_dir_all(&dir).unwrap();
        {
            let conn = Connection::open(dir.join(db::FILE_NAME)).unwrap();
            conn.execute_batch(
                "CREATE TABLE tasks (id TEXT PRIMARY KEY, title TEXT, q TEXT, status TEXT, done INTEGER, doneAt TEXT, due TEXT, src TEXT, data TEXT NOT NULL);
                 INSERT INTO tasks (id, title, q, status, done, data) VALUES ('legacy', 'Old', 'do', 'todo', 0, '{}');
                 PRAGMA user_version = 1;",
            )
            .unwrap();
        }
        let store = Store::open(&dir).unwrap();
        let db = store.conn.lock().unwrap();
        let conn = db.as_ref().unwrap();
        let version: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0)).unwrap();
        assert_eq!(version, db::SCHEMA);
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'ielts_tests'", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 1);
        let legacy: i64 = conn
            .query_row("SELECT COUNT(*) FROM tasks WHERE id = 'legacy'", [], |row| row.get(0))
            .unwrap();
        assert_eq!(legacy, 1);
        drop(db);
        let _ = fs::remove_dir_all(&dir);
    }
}
