"""Leaderboards: best shift per player (this week / all time, per level) and XP ranking."""
import time

import pandas as pd
import streamlit as st

from game.config import LEVELS
from utils import auth, db

st.title("🏆 Leaderboard")

c1, c2 = st.columns(2)
period = c1.radio("Period", ["This week", "All time"], horizontal=True)
level = c2.selectbox("Level", list(LEVELS), format_func=lambda n: f"{LEVELS[n]['emoji']} {n}. {LEVELS[n]['name']}")
since = time.time() - 7 * 86400 if period == "This week" else 0

rows = db.leaderboard(level=level, since=since, limit=25)
if rows:
    df = pd.DataFrame([dict(r) for r in rows])
    df.insert(0, "#", range(1, len(df) + 1))
    df = df.rename(columns={"username": "Controller", "best": "Best score", "shifts": "Shifts", "landed": "Landed", "departed": "Departed"})
    st.dataframe(df, hide_index=True, use_container_width=True)
else:
    st.info("No scores yet for this level and period. Be the first! 📡")

st.subheader("⭐ Top ranks (XP)")
xp = db.xp_leaderboard(15)
if xp:
    st.dataframe(pd.DataFrame([{"#": i + 1, "Controller": r["username"], "Rank": " ".join(auth.rank_for(r["xp"])[1::-1]), "XP": r["xp"]}
                               for i, r in enumerate(xp)]), hide_index=True, use_container_width=True)
st.caption("Scores come from each player's browser and are sanity-checked by the server. Obviously impossible results are rejected.")
