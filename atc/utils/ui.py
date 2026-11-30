"""
Shared look and helpers for every page: mobile-friendly CSS, the rank card, login guards.
"""
import streamlit as st

from utils import auth

# Smaller paddings on phones, bigger tap targets, hide Streamlit's "Deploy" toolbar for players.
CSS = """
<style>
  .block-container { padding-top: 2.2rem; padding-bottom: 3rem; max-width: 1200px; }
  @media (max-width: 640px) {
    .block-container { padding-left: .6rem; padding-right: .6rem; padding-top: 1.4rem; }
    h1 { font-size: 1.6rem !important; }
  }
  div.stButton > button, div.stFormSubmitButton > button { min-height: 2.8rem; border-radius: 10px; font-weight: 600; }
  [data-testid="stToolbar"] { display: none; }
  .rank-card { background: linear-gradient(135deg, #0b3d2e, #12261d); color: #e6fff0; border-radius: 14px; padding: 14px 16px; }
  .rank-card b { color: #ffd84a; }
  .pill { display: inline-block; background: #1f3d2e; color: #c8f7d8; border-radius: 999px; padding: 2px 10px; margin: 2px 4px 2px 0; font-size: .85rem; }
  .muted { opacity: .7; font-size: .9rem; }
</style>
"""


def setup():
    st.markdown(CSS, unsafe_allow_html=True)


def user():
    return auth.current_user()


def require_login(what="this"):
    """Stops the page with a friendly message if nobody is logged in."""
    u = auth.current_user()
    if not u:
        st.info(f"🔐 Log in (or create a free account) on the **Home** page to use {what}.")
        st.page_link("pages/home.py", label="Go to Home / Log in", icon="🏠")
        st.stop()
    return u


def rank_card(u):
    name, badge, nxt, need = auth.rank_for(u["xp"])
    st.markdown(f"<div class='rank-card'>{badge} <b>{name}</b> · {u['username']}<br>"
                f"⭐ {u['xp']:,} XP &nbsp; 🪙 {u['coins']:,} coins</div>", unsafe_allow_html=True)
    if nxt:
        prev = [r for r in auth.RANKS if r[0] == name][0][1]
        st.progress(min(1.0, (u["xp"] - prev) / max(1, need - prev)), text=f"Next rank: {nxt} at {need:,} XP")
    else:
        st.progress(1.0, text="Top rank reached!")
