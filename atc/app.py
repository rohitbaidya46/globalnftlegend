"""
SkyControl Academy: ATC game + aviation training (Streamlit MVP).

Run locally:   streamlit run app.py
This file runs on EVERY page view. It sets up the page, the database and the login,
then shows the menu (st.navigation) and runs the page the player picked.
"""
import streamlit as st

from utils import auth, db, ui

st.set_page_config(page_title="SkyControl Academy · ATC game & pilot training", page_icon="🗼",
                   layout="wide", initial_sidebar_state="auto")


@st.cache_resource
def _init_db():
    db.init()          # creates tables once per server start
    return True


_init_db()
ui.setup()
user = auth.current_user()
auth.write_cookie()

# ---------------------------------------------------------------------------- menu
pages = [
    st.Page("pages/home.py", title="Home", icon="🏠", default=True),
    st.Page("pages/academy.py", title="Training Academy", icon="🎓"),
    st.Page("pages/radar.py", title="ATC Radar game", icon="📡"),
    st.Page("pages/leaderboard.py", title="Leaderboard", icon="🏆"),
    st.Page("pages/live_map.py", title="Live flight map", icon="🗺️"),
]
if user:
    pages.append(st.Page("pages/profile.py", title="My profile", icon="👤"))
    if user["is_admin"]:
        pages.append(st.Page("pages/admin.py", title="Admin", icon="🛠️"))

with st.sidebar:
    if user:
        ui.rank_card(user)
        if st.button("Log out", use_container_width=True):
            auth.logout()
            st.rerun()
    else:
        st.caption("Playing as a guest. Log in on the Home page to save progress.")
    st.markdown("---")
    st.markdown("[🎮 More games on Global NFT Legend](https://globalnftlegend.net/)")
    st.caption("Training game only: not an approved DGCA/ICAO course. Never use it for real navigation.")

st.navigation(pages).run()
