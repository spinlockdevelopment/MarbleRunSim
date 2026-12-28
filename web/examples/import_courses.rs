//! Import a Murmelbahn index and its .course files into run-local.sh's database.
use chrono::NaiveDate;
use murmelbahn_lib::{app::course::SavedCourse, common::CourseCode, physical::CourseIndex};
use serde::Deserialize;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};
use std::{env, fs, path::PathBuf};

#[derive(Deserialize)]
struct Index {
    courses: Vec<Entry>,
}

#[derive(Deserialize)]
struct Entry {
    code: String,
    added: Option<NaiveDate>,
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = env::args_os().skip(1);
    let index: Index =
        serde_json::from_slice(&fs::read(args.next().ok_or("missing index file")?)?)?;
    let dir = PathBuf::from(args.next().ok_or("missing course directory")?);
    let socket = env::current_dir()?.join(".local");
    if !socket.join(".s.PGSQL.5432").exists() {
        return Err("Start ./run-local.sh first".into());
    }
    let db = PgPoolOptions::new()
        .max_connections(1)
        .connect_with(
            PgConnectOptions::new()
                .socket(socket)
                .database("postgres")
                .username(&env::var("USER")?),
        )
        .await?;
    let mut tx = db.begin().await?;
    let mut inserted = 0;
    for entry in &index.courses {
        let code = &entry.code;
        let id = CourseCode::new(code.clone());
        if !id.is_plausible() || id.to_string() != *code || id.is_generated_label() {
            return Err(format!("Invalid course code {code}").into());
        }
        let exists: bool = sqlx::query_scalar("SELECT EXISTS(SELECT FROM courses WHERE code = $1)")
            .bind(code)
            .fetch_one(&mut *tx)
            .await?;
        if exists {
            continue;
        }
        let path = dir.join(format!("{code}.course"));
        if path.metadata()?.len() > 4_194_304 {
            return Err(format!("Oversize file {code}").into());
        }
        let bytes = fs::read(path)?;
        let saved = SavedCourse::from_bytes(&bytes).map_err(|e| format!("{code}: {e}"))?;
        if !CourseIndex::default().add(code, saved) {
            return Err(format!("Cannot index {code}").into());
        }
        inserted += sqlx::query("INSERT INTO courses (code, serialized_bytes, created_at) VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE)) ON CONFLICT (code) DO NOTHING")
            .bind(code).bind(bytes).bind(entry.added).execute(&mut *tx).await?.rows_affected();
    }
    tx.commit().await?;
    println!(
        "{inserted} added, {} already present",
        index.courses.len() as u64 - inserted
    );
    Ok(())
}
