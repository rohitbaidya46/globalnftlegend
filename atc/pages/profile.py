"""My profile: rank, badges, shift history, change password."""
import datetime as dt

import pandas as pd
import streamlit as st

from game.config import LEVELS
from utils import auth, db, ui
from utils.lessons import LESSONS

u = ui.require_login("your profile")
st.title(f"👤 {u['username']}")
ui.rank_card(u)

st.subheader("🏅 Badges")
lp = db.lesson_progress(u["id"])
scores = db.user_scores(u["id"], limit=500)
badges = []
badges += [f"{l['emoji']} {l['title'].split(':')[0]}" for l in LESSONS if lp.get(l["id"], {}).get("passed")]
if any(s["landed"] >= 1 for s in scores): badges.append("🛬 First landing")
if any(s["ended"] == "time" and s["conflicts"] == 0 for s in scores): badges.append("🛡️ Clean shift")
if any(s["landed"] + s["departed"] >= 10 for s in scores): badges.append("🚦 Busy controller (10+ in a shift)")
if any(s["level"] == 3 and s["ended"] == "time" for s in scores): badges.append("⛈️ Monsoon survivor")
st.markdown(" ".join(f"<span class='pill'>{b}</span>" for b in badges) or "<span class='muted'>Play and study to earn badges.</span>",
            unsafe_allow_html=True)

st.subheader("📈 My shifts")
if scores:
    df = pd.DataFrame([{
        "When": dt.datetime.fromtimestamp(s["created_at"]).strftime("%d %b %H:%M"),
        "Level": LEVELS[s["level"]]["name"], "Score": s["score"], "Landed": s["landed"], "Departed": s["departed"],
        "Conflicts": s["conflicts"], "Go-arounds": s["go_arounds"], "End": s["ended"]} for s in scores])
    st.line_chart(df.iloc[::-1].reset_index(drop=True)["Score"], height=180)
    st.dataframe(df, hide_index=True, use_container_width=True)
else:
    st.info("No shifts yet. Go to **ATC Radar game** and start your first shift!")

st.subheader("🔒 Change password")
with st.form("pw"):
    old = st.text_input("Current password", type="password")
    new = st.text_input("New password (8+ characters)", type="password")
    new2 = st.text_input("Repeat new password", type="password")
    if st.form_submit_button("Change password"):
        if not auth.check_password(old, u["pw_hash"], u["salt"]):
            st.error("Current password is wrong.")
        elif len(new) < 8 or new != new2:
            st.error("New password must be 8+ characters and both boxes must match.")
        else:
            h, salt = auth.hash_password(new)
            db.set_password(u["id"], h, salt)
            auth.start_session(db.get_user(u["id"]))     # other devices are logged out, this one stays in
            st.success("Password changed. Other devices have been logged out.")
