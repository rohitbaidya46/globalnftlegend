"""
Rewards and daily missions: turns game results and quiz passes into XP and coins.
"""
import datetime as dt
from zoneinfo import ZoneInfo

from game.config import LEVELS, scoring_limits
from utils import db

IST = ZoneInfo("Asia/Kolkata")    # days reset at midnight India time


def day_start():
    now = dt.datetime.now(IST)
    return now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()


def day_key():
    return dt.datetime.now(IST).strftime("%Y-%m-%d")


def validate_result(r):
    """Basic sanity checks so a hand-edited result can't top the leaderboard. Returns an error string or None."""
    try:
        level = int(r["level"])
        nums = {k: int(r[k]) for k in ("score", "landed", "departed", "conflicts", "goArounds", "duration")}
        str(r["id"])
    except (KeyError, TypeError, ValueError):
        return "Result is incomplete."
    if level not in LEVELS:
        return "Unknown level."
    if any(nums[k] < 0 for k in ("landed", "departed", "conflicts", "goArounds", "duration")):
        return "Result has negative numbers."
    if nums["duration"] > LEVELS[level]["seconds"] + 10:
        return "Shift was longer than allowed."
    if nums["landed"] + nums["departed"] > nums["duration"] / 20 + 6:
        return "Too many aircraft for the time played."
    if nums["score"] > scoring_limits(level, nums["duration"]):
        return "Score is higher than possible."
    if r.get("ended") not in ("time", "collision", "quit"):
        return "Unknown ending."
    return None


def shift_rewards(r):
    """XP and coins for one finished shift."""
    xp = max(0, int(r["score"])) // 5
    coins = 10 * (int(r["landed"]) + int(r["departed"]))
    if r["ended"] == "time" and int(r["conflicts"]) == 0:
        coins += 30                     # clean shift bonus
    return xp, coins


def level_unlocked(user_id, level):
    need = LEVELS[level]["unlock"]
    if not need or not user_id:
        return need is None
    prev, min_score = need
    with db.connect() as con:
        row = con.execute("SELECT MAX(score) AS b FROM scores WHERE user_id = ? AND level = ?", (user_id, prev)).fetchone()
    return bool(row and row["b"] is not None and row["b"] >= min_score)


# ----------------------------------------------------------------------------- daily missions
MISSIONS = [
    {"key": "land8", "title": "Land 8 aircraft today", "icon": "🛬", "coins": 100, "xp": 50},
    {"key": "clean", "title": "Finish a full shift with zero separation losses", "icon": "🛡️", "coins": 80, "xp": 40},
    {"key": "study", "title": "Pass an Academy quiz today", "icon": "🎓", "coins": 50, "xp": 30},
]


def mission_status(user_id):
    """List of (mission, progress text, done?, claimed?)."""
    since = day_start()
    shifts = db.user_scores(user_id, since=since, limit=500)
    landed = sum(s["landed"] for s in shifts)
    clean = any(s["ended"] == "time" and s["conflicts"] == 0 for s in shifts)
    studied = any(p["passed"] and p["updated_at"] >= since for p in db.lesson_progress(user_id).values())
    state = {"land8": (f"{min(landed, 8)} / 8", landed >= 8), "clean": ("done" if clean else "not yet", clean),
             "study": ("done" if studied else "not yet", studied)}
    out = []
    for m in MISSIONS:
        txt, done = state[m["key"]]
        out.append((m, txt, done, db.has_reward(user_id, f"daily:{day_key()}:{m['key']}")))
    return out


def claim_mission(user_id, mission):
    if db.claim_reward(user_id, f"daily:{day_key()}:{mission['key']}"):
        db.add_xp_coins(user_id, mission["xp"], mission["coins"])
        return True
    return False
