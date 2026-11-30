"""ATC Radar game: pick a level, play a shift (HTML5 component), save the result."""
import uuid

import streamlit as st

from game.config import LEVELS, VABB
from utils import auth, db, progress, ui
from utils.radar import atc_radar

u = ui.user()
st.title("📡 ATC Radar · Mumbai (VABB)")

# ---------------------------------------------------------------------------- level picker (compact: fits on a phone)
uid = u["id"] if u else None
open_levels = {n: progress.level_unlocked(uid, n) for n in LEVELS}
cur = st.session_state.get("level", 1)
if not open_levels.get(cur):
    cur = st.session_state.level = 1
pick = st.segmented_control(
    "Level", list(LEVELS), default=cur, key="level_pick",
    format_func=lambda n: f"{LEVELS[n]['emoji']} {n}. {LEVELS[n]['name']}" + ("" if open_levels[n] else " 🔒"))
if pick and pick != cur:
    if open_levels[pick]:
        st.session_state.level = pick
        st.session_state.nonce = uuid.uuid4().hex      # a new nonce restarts the game
        st.session_state.pop("last_reward", None)
        st.rerun()
    else:
        need = LEVELS[pick]["unlock"]
        st.warning(f"🔒 Level {pick} unlocks after you score {need[1]}+ on level {need[0]}." if u else "🔒 Log in to unlock levels 2 and 3.")
level = st.session_state.get("level", 1)
nonce = st.session_state.setdefault("nonce", uuid.uuid4().hex)

with st.expander("📖 Controls & rules", expanded=False):
    st.markdown("""
- **Select** an aircraft by tapping it. **Tap empty radar space** to turn it that way, or use the heading buttons.
- **Arrivals**: get them onto the dashed centre line, **3,000 ft or lower**, heading roughly the runway direction → press **ILS**.
  When the tag shows **LOC** (established) → **Cleared to land** before 2 NM, or it goes around.
- **Departures** wait at the holding point: **Line up & wait** → **Cleared takeoff** → **Direct fix** → climb to **6,000 ft+** → handed off automatically at the fix.
- **Separation**: every pair must be **3 NM apart OR 1,000 ft apart**. Heavy (H) aircraft need **4-5 NM** behind them on final.
- **Wrong readback**: pilots sometimes repeat the wrong number (level 2+). Read the radio log; if it's wrong, press **❗ Wrong readback**.
- Points: landing +100 (+fast bonus), departure +80, conflict −100, go-around −50, leaving airspace −100.
""")

msg = st.container()            # result messages appear ABOVE the radar, where the player is looking
result = atc_radar(airport=VABB, level=LEVELS[level], nonce=nonce, key=f"radar_{nonce}")

# ---------------------------------------------------------------------------- the shift ended: save once
if result:
    with msg:
        if st.session_state.get("saved_game") != result.get("id"):
            st.session_state.saved_game = result.get("id")
            err = progress.validate_result(result)
            if err:
                st.error(f"Result not saved: {err}")
            elif not u:
                st.info(f"Guest score: **{result['score']}**. Create a free account on Home to save scores and unlock levels 2 and 3.")
            elif db.save_score(u["id"], result):
                xp, coins = progress.shift_rewards(result)
                db.add_xp_coins(u["id"], xp, coins)
                st.session_state.last_reward = (result["score"], xp, coins)
                if auth.rank_for(u["xp"] + xp)[0] != auth.rank_for(u["xp"])[0]:
                    st.session_state.promoted = auth.rank_for(u["xp"] + xp)[0]
                st.rerun()       # refresh the sidebar rank card
        if st.session_state.get("last_reward"):
            s, xp, coins = st.session_state.last_reward
            st.success(f"✅ Shift saved: **{s} points** · ⭐ +{xp} XP · 🪙 +{coins} coins")
        if st.session_state.get("promoted"):
            st.balloons()
            st.success(f"🎖️ Promotion! You are now **{st.session_state.pop('promoted')}**.")
        if st.button("▶ Play another shift", type="primary"):
            st.session_state.nonce = uuid.uuid4().hex
            st.session_state.pop("last_reward", None)
            st.rerun()

st.caption("Simplified simulation for learning and fun. Airline names and fixes are fictional; the runway layout is approximate.")
