"""Training Academy: 5 lessons, each followed by a quiz (pass = 80%)."""
import streamlit as st

from utils import db, ui
from utils.lessons import COINS_LESSON, LESSONS, PASS_PCT, XP_LESSON, BY_ID

u = ui.user()
done = db.lesson_progress(u["id"]) if u else {}

st.title("🎓 Training Academy")
passed_n = sum(1 for l in LESSONS if done.get(l["id"], {}).get("passed"))
st.progress(passed_n / len(LESSONS), text=f"Course progress: {passed_n} of {len(LESSONS)} lessons passed")
if not u:
    st.caption("You're a guest: you can read and try the quizzes, but nothing is saved. Log in on Home to earn XP and coins.")

# ---------------------------------------------------------------------------- pick a lesson
def label(l):
    p = done.get(l["id"], {})
    mark = "✅" if p.get("passed") else ("📝" if p.get("attempts") else "⬜")
    return f"{mark} {l['emoji']} {l['title']} ({l['minutes']} min)"

ids = [l["id"] for l in LESSONS]
default = next((i for i, l in enumerate(LESSONS) if not done.get(l["id"], {}).get("passed")), 0)
lid = st.selectbox("Choose a lesson", ids, index=st.session_state.get("lesson_idx", default), format_func=lambda i: label(BY_ID[i]))
st.session_state.lesson_idx = ids.index(lid)
L = BY_ID[lid]

st.header(f"{L['emoji']} {L['title']}")
st.markdown(f"*{L['intro']}*")
for i, (title, body) in enumerate(L["sections"]):
    with st.expander(f"{i + 1}. {title}", expanded=(i == 0)):
        st.markdown(body)

# ---------------------------------------------------------------------------- quiz
st.subheader("📝 Quiz")
prev = done.get(lid)
if prev:
    st.caption(f"Your best: {prev['best_pct']}% · attempts: {prev['attempts']}" + (" · passed ✅" if prev["passed"] else ""))
st.caption(f"Pass mark: {PASS_PCT}%. First pass: ⭐ {XP_LESSON} XP + 🪙 {COINS_LESSON} coins.")

form_key = f"quiz_{lid}_{st.session_state.get('quiz_round_' + lid, 0)}"
with st.form(form_key):
    answers = []
    for qi, (q, opts, _, _) in enumerate(L["quiz"]):
        answers.append(st.radio(f"**Q{qi + 1}. {q}**", opts, index=None, key=f"{form_key}_{qi}"))
    submitted = st.form_submit_button("Check my answers", type="primary", use_container_width=True)

if submitted:
    if any(a is None for a in answers):
        st.warning("Please answer every question.")
    else:
        right = 0
        for qi, (q, opts, ans, why) in enumerate(L["quiz"]):
            ok = answers[qi] == opts[ans]
            right += ok
            (st.success if ok else st.error)(f"Q{qi + 1}: {'Correct' if ok else 'Not quite'}. **{opts[ans]}**. {why}")
        pct = round(100 * right / len(L["quiz"]))
        passed = pct >= PASS_PCT
        if passed:
            st.balloons()
            st.success(f"🎉 You scored {pct}%. Lesson passed!")
        else:
            st.warning(f"You scored {pct}%. You need {PASS_PCT}%. Re-read the lesson and try again.")
        if u:
            if db.save_quiz(u["id"], lid, pct, passed):
                db.add_xp_coins(u["id"], XP_LESSON, COINS_LESSON)
                st.toast(f"+{XP_LESSON} XP, +{COINS_LESSON} coins", icon="⭐")
        if st.button("Try the quiz again"):
            st.session_state["quiz_round_" + lid] = st.session_state.get("quiz_round_" + lid, 0) + 1
            st.rerun()

if passed_n == len(LESSONS):
    st.info("🏅 You passed every lesson! Certificates arrive in the next update (Phase 2).")
