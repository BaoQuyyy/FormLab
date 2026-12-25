"""SQLite local-first database setup (WAL mode, FK ON, migrations-ready)."""
from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from typing import Iterator

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS workout_logs (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    lift TEXT NOT NULL,
    weight_kg REAL NOT NULL CHECK (weight_kg >= 0 AND weight_kg <= 400),
    rpe INTEGER NOT NULL CHECK (rpe >= 1 AND rpe <= 10),
    ai_form_score INTEGER CHECK (ai_form_score IS NULL OR (ai_form_score >= 0 AND ai_form_score <= 100)),
    pain TEXT NOT NULL DEFAULT 'Không',
    note TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'Video',
    role TEXT NOT NULL DEFAULT 'client',
    rep_count INTEGER,
    avg_rom_deg REAL,
    sync_key TEXT UNIQUE,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_logs_date ON workout_logs(date DESC);
CREATE INDEX IF NOT EXISTS idx_logs_lift ON workout_logs(lift);
CREATE INDEX IF NOT EXISTS idx_logs_source ON workout_logs(source);

CREATE TABLE IF NOT EXISTS training_plans (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    goal TEXT NOT NULL,
    equipment TEXT NOT NULL,
    pains_json TEXT NOT NULL DEFAULT '[]',
    days_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


def init_db(db_path: str) -> None:
    with sqlite3.connect(db_path) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        conn.executescript(SCHEMA_SQL)
        conn.commit()


@contextmanager
def get_conn(db_path: str) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
