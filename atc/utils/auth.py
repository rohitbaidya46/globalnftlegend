"""
Accounts: sign up, log in, stay logged in, ranks.

- Passwords are never stored. We store a PBKDF2-SHA256 hash (200,000 rounds) with a random salt.
- "Stay logged in" uses a random session token saved in a browser cookie (30 days).
  Streamlit can READ cookies (st.context.cookies); we WRITE the cookie with a tiny bit of JavaScript.
- Admins: put usernames in the ATC_ADMINS environment variable, e.g. ATC_ADMINS=rohit,admin
"""
import hashlib
import hmac
import os
import re
import secrets
import time

import streamlit as st
import streamlit.components.v1 as components

from utils import db

COOKIE = "atc_session"
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,20}$")

# Rank ladder: (name, XP needed, badge)
RANKS = [
    ("Trainee", 0, "🎒"),
    ("Cadet", 300, "🧑‍✈️"),
    ("First Officer", 1200, "✈️"),
    ("Captain", 3000, "👨‍✈️"),
    ("Senior ATC", 6000, "🗼"),
]


def rank_for(xp):
    """Returns (rank name, badge, next rank name or None, XP needed for next rank or None)."""
    cur = RANKS[0]
    nxt = None
    for i, r in enumerate(RANKS):
        if xp >= r[1]:
            cur = r
            nxt = RANKS[i + 1] if i + 1 < len(RANKS) else None
    return cur[0], cur[2], (nxt[0] if nxt else None), (nxt[1] if nxt else None)


def _admins():
    return {u.strip().lower() for u in os.environ.get("ATC_ADMINS", "").split(",") if u.strip()}


def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000).hex()
    return h, salt


def check_password(password, pw_hash, salt):
    return hmac.compare_digest(hash_password(password, salt)[0], pw_hash)


# simple brute-force brake: max 8 failed logins per username per 10 minutes (per server process)
@st.cache_resource
def _fails():
    return {}


def _too_many(username):
    now = time.time()
    f = [t for t in _fails().get(username.lower(), []) if now - t < 600]
    _fails()[username.lower()] = f
    return len(f) >= 8


def register(username, password, password2):
    """Returns (user row, error message)."""
    username = (username or "").strip()
    if not USERNAME_RE.match(username):
        return None, "Username: 3-20 letters, numbers or _ (no spaces)."
    if len(password or "") < 8:
        return None, "Password: at least 8 characters."
    if password != password2:
        return None, "The two passwords are different."
    if db.get_user_by_name(username):
        return None, "That username is taken. Try another."
    h, salt = hash_password(password)
    uid = db.create_user(username, h, salt, is_admin=username.lower() in _admins())
    return db.get_user(uid), None


def login(username, password):
    username = (username or "").strip()
    if _too_many(username):
        return None, "Too many wrong tries. Wait 10 minutes."
    u = db.get_user_by_name(username)
    if not u or not check_password(password or "", u["pw_hash"], u["salt"]):
        _fails().setdefault(username.lower(), []).append(time.time())
        time.sleep(0.4)
        return None, "Wrong username or password."
    if username.lower() in _admins() and not u["is_admin"]:
        db.set_admin(u["id"], True)
        u = db.get_user(u["id"])
    return u, None


def start_session(user):
    """Log the user in for this browser tab and remember them with a cookie."""
    token = secrets.token_urlsafe(32)
    db.create_session(token, user["id"])
    db.touch_login(user["id"])
    st.session_state.user_id = user["id"]
    st.session_state.token = token
    st.session_state.set_cookie = token


def logout():
    if st.session_state.get("token"):
        db.delete_session(st.session_state.token)
    for k in ("user_id", "token"):
        st.session_state.pop(k, None)
    st.session_state.set_cookie = ""     # empty = delete the cookie
    st.session_state.logged_out = True


def write_cookie():
    """Runs once per page draw: writes (or deletes) the login cookie in the browser if needed."""
    if "set_cookie" not in st.session_state:
        return
    token = st.session_state.pop("set_cookie")
    age = 30 * 86400 if token else 0
    components.html(
        f"""<script>
        var secure = window.parent.location.protocol === 'https:' ? '; Secure' : '';
        window.parent.document.cookie = '{COOKIE}={token}; Path=/; Max-Age={age}; SameSite=Lax' + secure;
        </script>""",
        height=0,
    )


def current_user():
    """The logged-in user row, or None. Restores the login from the cookie after a page reload."""
    uid = st.session_state.get("user_id")
    if uid:
        u = db.get_user(uid)
        if u:
            return u
        st.session_state.pop("user_id", None)
    if st.session_state.get("logged_out"):
        return None
    token = st.context.cookies.get(COOKIE) if hasattr(st, "context") else None
    if token:
        u = db.session_user(token)
        if u:
            st.session_state.user_id = u["id"]
            st.session_state.token = token
            return u
    return None
