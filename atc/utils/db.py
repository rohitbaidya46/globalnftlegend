"""
Database layer (SQLite for the MVP).

Everything the app stores goes through this file, so moving to Supabase/PostgreSQL later
means rewriting only this module. The database file lives in data/atc.db by default
(set ATC_DB=/path/to/file.db to change it).
"""
import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(os.environ.get("ATC_DB", Path(__file__).resolve().parent.parent / "data" / "atc.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username    TEXT UNIQUE NOT NULL COLLATE NOCASE,
    pw_hash     TEXT NOT NULL,
    salt        TEXT NOT NULL,
    xp          INTEGER NOT NULL DEFAULT 0,
    coins       INTEGER NOT NULL DEFAULT 0,
    is_admin    INTEGER NOT NULL DEFAULT 0,
    created_at  REAL NOT NULL,
    last_login  REAL
);
CREATE TABLE IF NOT EXISTS sessions (
    token       TEXT PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS lessons (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id   TEXT NOT NULL,
    best_pct    INTEGER NOT NULL DEFAULT 0,
    passed      INTEGER NOT NULL DEFAULT 0,
    attempts    INTEGER NOT NULL DEFAULT 0,
    updated_at  REAL NOT NULL,
    PRIMARY KEY (user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS scores (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id     TEXT UNIQUE NOT NULL,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    level       INTEGER NOT NULL,
    score       INTEGER NOT NULL,
    landed      INTEGER NOT NULL,
    departed    INTEGER NOT NULL,
    conflicts   INTEGER NOT NULL,
    go_arounds  INTEGER NOT NULL,
    duration    INTEGER NOT NULL,
    ended       TEXT NOT NULL,
    created_at  REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS rewards (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reward_key  TEXT NOT NULL,          -- e.g. 'daily:2026-11-30:land8'
    created_at  REAL NOT NULL,
    PRIMARY KEY (user_id, reward_key)
);
CREATE INDEX IF NOT EXISTS idx_scores_level ON scores(level, score DESC);
CREATE INDEX IF NOT EXISTS idx_scores_user ON scores(user_id, created_at DESC);
"""


@contextmanager
def connect():
    """Open a connection, commit on success, always close. Safe to use from Streamlit threads."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    try:
        yield con
        con.commit()
    finally:
        con.close()


def init():
    with connect() as con:
        con.execute("PRAGMA journal_mode = WAL")   # many readers + one writer at a time
        con.executescript(SCHEMA)


# ----------------------------------------------------------------------------- users
def create_user(username, pw_hash, salt, is_admin=False):
    with connect() as con:
        cur = con.execute(
            "INSERT INTO users (username, pw_hash, salt, is_admin, created_at) VALUES (?, ?, ?, ?, ?)",
            (username, pw_hash, salt, int(is_admin), time.time()))
        return cur.lastrowid


def get_user_by_name(username):
    with connect() as con:
        return con.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()


def get_user(user_id):
    with connect() as con:
        return con.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def set_password(user_id, pw_hash, salt):
    with connect() as con:
        con.execute("UPDATE users SET pw_hash = ?, salt = ? WHERE id = ?", (pw_hash, salt, user_id))
        con.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))


def touch_login(user_id):
    with connect() as con:
        con.execute("UPDATE users SET last_login = ? WHERE id = ?", (time.time(), user_id))


def add_xp_coins(user_id, xp, coins):
    with connect() as con:
        con.execute("UPDATE users SET xp = xp + ?, coins = coins + ? WHERE id = ?", (int(xp), int(coins), user_id))


def set_admin(user_id, is_admin):
    with connect() as con:
        con.execute("UPDATE users SET is_admin = ? WHERE id = ?", (int(is_admin), user_id))


def delete_user(user_id):
    with connect() as con:
        con.execute("DELETE FROM users WHERE id = ?", (user_id,))


def all_users():
    with connect() as con:
        return con.execute(
            "SELECT u.id, u.username, u.xp, u.coins, u.is_admin, u.created_at, u.last_login, "
            "(SELECT COUNT(*) FROM scores s WHERE s.user_id = u.id) AS games "
            "FROM users u ORDER BY u.created_at DESC").fetchall()


# ----------------------------------------------------------------------------- sessions (stay logged in)
def create_session(token, user_id, days=30):
    with connect() as con:
        con.execute("DELETE FROM sessions WHERE expires_at < ?", (time.time(),))
        con.execute("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
                    (token, user_id, time.time() + days * 86400))


def session_user(token):
    with connect() as con:
        return con.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?",
            (token, time.time())).fetchone()


def delete_session(token):
    with connect() as con:
        con.execute("DELETE FROM sessions WHERE token = ?", (token,))


# ----------------------------------------------------------------------------- academy
def lesson_progress(user_id):
    with connect() as con:
        rows = con.execute("SELECT * FROM lessons WHERE user_id = ?", (user_id,)).fetchall()
    return {r["lesson_id"]: dict(r) for r in rows}


def save_quiz(user_id, lesson_id, pct, passed):
    """Store a quiz attempt. Returns True if this is the FIRST time the lesson was passed."""
    with connect() as con:
        row = con.execute("SELECT passed FROM lessons WHERE user_id = ? AND lesson_id = ?", (user_id, lesson_id)).fetchone()
        first_pass = bool(passed) and not (row and row["passed"])
        con.execute(
            "INSERT INTO lessons (user_id, lesson_id, best_pct, passed, attempts, updated_at) VALUES (?, ?, ?, ?, 1, ?) "
            "ON CONFLICT(user_id, lesson_id) DO UPDATE SET best_pct = MAX(best_pct, excluded.best_pct), "
            "passed = MAX(passed, excluded.passed), attempts = attempts + 1, updated_at = excluded.updated_at",
            (user_id, lesson_id, int(pct), int(passed), time.time()))
        return first_pass


# ----------------------------------------------------------------------------- game scores
def save_score(user_id, r):
    """Save one finished ATC shift. Returns False if this game_id was already saved."""
    try:
        with connect() as con:
            con.execute(
                "INSERT INTO scores (game_id, user_id, level, score, landed, departed, conflicts, go_arounds, duration, ended, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (r["id"], user_id, r["level"], r["score"], r["landed"], r["departed"], r["conflicts"],
                 r["goArounds"], r["duration"], r["ended"], time.time()))
        return True
    except sqlite3.IntegrityError:
        return False


def leaderboard(level=None, since=0, limit=20):
    """Best score per player (optionally for one level and since a time)."""
    q = ("SELECT u.username, MAX(s.score) AS best, COUNT(*) AS shifts, SUM(s.landed) AS landed, SUM(s.departed) AS departed "
         "FROM scores s JOIN users u ON u.id = s.user_id WHERE s.created_at >= ?")
    args = [since]
    if level:
        q += " AND s.level = ?"
        args.append(level)
    q += " GROUP BY u.id ORDER BY best DESC LIMIT ?"
    args.append(limit)
    with connect() as con:
        return con.execute(q, args).fetchall()


def xp_leaderboard(limit=20):
    with connect() as con:
        return con.execute("SELECT username, xp, coins FROM users ORDER BY xp DESC, created_at ASC LIMIT ?", (limit,)).fetchall()


def user_scores(user_id, since=0, limit=50):
    with connect() as con:
        return con.execute("SELECT * FROM scores WHERE user_id = ? AND created_at >= ? ORDER BY created_at DESC LIMIT ?",
                           (user_id, since, limit)).fetchall()


# ----------------------------------------------------------------------------- one-time rewards (daily missions)
def claim_reward(user_id, key):
    """Returns True the first time (so a reward can never be paid twice)."""
    try:
        with connect() as con:
            con.execute("INSERT INTO rewards (user_id, reward_key, created_at) VALUES (?, ?, ?)", (user_id, key, time.time()))
        return True
    except sqlite3.IntegrityError:
        return False


def has_reward(user_id, key):
    with connect() as con:
        return con.execute("SELECT 1 FROM rewards WHERE user_id = ? AND reward_key = ?", (user_id, key)).fetchone() is not None


def stats():
    with connect() as con:
        one = lambda q, *a: con.execute(q, a).fetchone()[0]
        day = time.time() - 86400
        return {
            "users": one("SELECT COUNT(*) FROM users"),
            "active_24h": one("SELECT COUNT(*) FROM users WHERE last_login > ?", day),
            "shifts": one("SELECT COUNT(*) FROM scores"),
            "shifts_24h": one("SELECT COUNT(*) FROM scores WHERE created_at > ?", day),
            "quizzes_passed": one("SELECT COUNT(*) FROM lessons WHERE passed = 1"),
        }
