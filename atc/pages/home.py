"""Home: welcome, log in / sign up, daily missions and quick links."""
import streamlit as st

from utils import auth, progress, ui

u = ui.user()

st.title("🗼 SkyControl Academy")
st.markdown("**Be the Air Traffic Controller at Mumbai airport, and learn how real pilots and controllers work.**")

if not u:
    left, right = st.columns([3, 2], gap="large")
    with left:
        st.markdown("""
- 📡 **ATC Radar game**: guide arrivals to the runway, launch departures, keep everyone **3 NM / 1,000 ft** apart.
- 🎓 **Training Academy**: 5 short lessons with quizzes, from the phases of flight to radio calls and emergencies.
- 🏆 **Ranks and rewards**: Trainee → Cadet → First Officer → Captain → Senior ATC, with daily missions and a leaderboard.
- 🗺️ **Live flight map**: see real aircraft over Mumbai right now.
""")
        st.page_link("pages/radar.py", label="Play now as a guest (level 1, nothing is saved)", icon="▶️")
    with right:
        t_login, t_new = st.tabs(["🔑 Log in", "✨ Create free account"])
        with t_login:
            with st.form("login"):
                name = st.text_input("Username")
                pw = st.text_input("Password", type="password")
                if st.form_submit_button("Log in", type="primary", use_container_width=True):
                    user, err = auth.login(name, pw)
                    if err:
                        st.error(err)
                    else:
                        auth.start_session(user)
                        st.session_state.pop("logged_out", None)
                        st.rerun()
        with t_new:
            with st.form("signup"):
                name = st.text_input("Choose a username", help="3-20 letters, numbers or _")
                pw = st.text_input("Password (8+ characters)", type="password")
                pw2 = st.text_input("Repeat password", type="password")
                agree = st.checkbox("I understand this is a game and training aid, not an official licence course.")
                if st.form_submit_button("Create account", type="primary", use_container_width=True):
                    if not agree:
                        st.error("Please tick the box first.")
                    else:
                        user, err = auth.register(name, pw, pw2)
                        if err:
                            st.error(err)
                        else:
                            auth.start_session(user)
                            st.session_state.pop("logged_out", None)
                            st.success("Welcome aboard! 🎉")
                            st.rerun()
            st.caption("We only store your username and a scrambled (hashed) password. No email needed.")
    st.stop()

# ---------------------------------------------------------------------------- logged in
name, badge, nxt, need = auth.rank_for(u["xp"])
st.subheader(f"Welcome back, {badge} {name} {u['username']}!")

c1, c2, c3 = st.columns(3)
with c1:
    st.page_link("pages/radar.py", label="**Start an ATC shift**", icon="📡")
    st.caption("Control Mumbai arrivals and departures.")
with c2:
    st.page_link("pages/academy.py", label="**Continue training**", icon="🎓")
    st.caption("Lessons + quizzes = XP and coins.")
with c3:
    st.page_link("pages/leaderboard.py", label="**Leaderboard**", icon="🏆")
    st.caption("How do you compare?")

st.link_button("✈️ Pilot Mode: fly it yourself in Sky Legend Flight (opens a new tab)", "https://globalnftlegend.net/flight/", use_container_width=True)

st.markdown("### 📅 Daily missions")
st.caption("New missions every day at midnight (India time).")
for m, txt, done, claimed in progress.mission_status(u["id"]):
    a, b, c = st.columns([6, 2, 2])
    a.markdown(f"{m['icon']} **{m['title']}**  \n<span class='muted'>Reward: 🪙 {m['coins']} · ⭐ {m['xp']} XP</span>", unsafe_allow_html=True)
    b.markdown(f"`{txt}`")
    if claimed:
        c.success("Claimed")
    elif c.button("Claim", key="claim_" + m["key"], disabled=not done, type="primary" if done else "secondary", use_container_width=True):
        if progress.claim_mission(u["id"], m):
            st.toast(f"+{m['coins']} coins, +{m['xp']} XP", icon="🎉")
        st.rerun()

st.markdown("### 🧭 How to play in 30 seconds")
st.markdown("""
1. **Tap an aircraft** on the radar. Tap empty space to send it that way, or use the heading buttons.
2. Bring arrivals onto the **dashed centre line**, **3,000 ft or lower**, then press **ILS**.
3. When the tag shows **LOC**, press **Cleared to land**.
4. Keep every pair **3 NM apart OR 1,000 ft apart**. A red circle means a conflict!
""")
