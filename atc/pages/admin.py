"""Admin panel: numbers, players, simple moderation. Only for users listed in ATC_ADMINS."""
import datetime as dt

import pandas as pd
import streamlit as st

from utils import auth, db, ui

u = ui.require_login("the admin panel")
if not u["is_admin"]:
    st.error("Admins only.")
    st.stop()

st.title("🛠️ Admin")
s = db.stats()
c = st.columns(5)
c[0].metric("Players", s["users"])
c[1].metric("Active 24 h", s["active_24h"])
c[2].metric("Shifts", s["shifts"])
c[3].metric("Shifts 24 h", s["shifts_24h"])
c[4].metric("Quizzes passed", s["quizzes_passed"])

st.subheader("Players")
fmt = lambda t: dt.datetime.fromtimestamp(t).strftime("%d %b %Y %H:%M") if t else "—"
users = db.all_users()
st.dataframe(pd.DataFrame([{"id": r["id"], "Username": r["username"], "XP": r["xp"], "Coins": r["coins"], "Shifts": r["games"],
                            "Admin": bool(r["is_admin"]), "Joined": fmt(r["created_at"]), "Last login": fmt(r["last_login"])} for r in users]),
             hide_index=True, use_container_width=True)

st.subheader("Manage a player")
names = {r["username"]: r["id"] for r in users}
if names:
    who = st.selectbox("Player", list(names))
    uid = names[who]
    a, b, c3 = st.columns(3)
    with a:
        if st.button("🔑 Reset password", use_container_width=True):
            temp = auth.secrets.token_urlsafe(8)
            h, salt = auth.hash_password(temp)
            db.set_password(uid, h, salt)
            st.success(f"Temporary password for {who}: `{temp}`. Send it privately; they should change it in My profile.")
    with b:
        if st.button("🎁 Give 100 coins", use_container_width=True):
            db.add_xp_coins(uid, 0, 100)
            st.success("Done.")
    with c3:
        sure = st.checkbox(f"Yes, delete {who}")
        if st.button("🗑️ Delete player", disabled=not sure or uid == u["id"], use_container_width=True):
            db.delete_user(uid)
            st.success(f"{who} and all their scores were deleted.")
            st.rerun()
