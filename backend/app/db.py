"""SQLite veri katmani (ek bagimlilik yok - Python stdlib).

Sosyal ozellikler icin kalici depolama:
  profiles     - ogrencinin paylastigi takma ad + streak istatistikleri
  shares       - paylasilan kumbara icerigi (opsiyonel, kod ile erisilir)
  rooms        - beraber calisma odalari
  room_members - oda uyelikleri
  reports      - uygunsuz icerik sikayetleri
"""

import os
import sqlite3
import threading

from .settings import RUNTIME_DIR

DB_PATH = os.path.join(RUNTIME_DIR, "social.db")

_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS profiles (
    code            TEXT PRIMARY KEY,
    display_name    TEXT NOT NULL DEFAULT '',
    streak_current  INTEGER NOT NULL DEFAULT 0,
    streak_longest  INTEGER NOT NULL DEFAULT 0,
    streak_last_date TEXT,
    total_questions INTEGER NOT NULL DEFAULT 0,
    mastered_count  INTEGER NOT NULL DEFAULT 0,
    reviews_today   INTEGER NOT NULL DEFAULT 0,
    updated_at      TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shares (
    code           TEXT PRIMARY KEY,
    include_photos INTEGER NOT NULL DEFAULT 0,
    payload        TEXT NOT NULL,
    updated_at     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rooms (
    room_code  TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    owner_code TEXT NOT NULL,
    goal       INTEGER NOT NULL DEFAULT 20,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS room_members (
    room_code TEXT NOT NULL,
    code      TEXT NOT NULL,
    joined_at TEXT NOT NULL,
    PRIMARY KEY (room_code, code)
);
CREATE TABLE IF NOT EXISTS reports (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    code       TEXT NOT NULL,
    reason     TEXT NOT NULL,
    note       TEXT,
    created_at TEXT NOT NULL
);
"""


def get_conn():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with _lock:
        conn = get_conn()
        try:
            conn.executescript(SCHEMA)
            conn.commit()
        finally:
            conn.close()


def execute(sql, params=(), fetch=None):
    """fetch: None | 'one' | 'all'"""
    with _lock:
        conn = get_conn()
        try:
            cur = conn.execute(sql, params)
            if fetch == "one":
                row = cur.fetchone()
                result = dict(row) if row else None
            elif fetch == "all":
                result = [dict(r) for r in cur.fetchall()]
            else:
                result = None
            conn.commit()
            return result
        finally:
            conn.close()