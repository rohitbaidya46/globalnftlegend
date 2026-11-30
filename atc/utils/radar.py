"""
Loads the HTML5 radar game (components/atc_radar/index.html) as a Streamlit custom component.

    result = atc_radar(airport=VABB, level=LEVELS[1], nonce="abc", key="radar")

`result` is None while the shift is running, and a dict with the final score when it ends.
No npm/React build is needed: the component is a single static HTML file.
"""
from pathlib import Path

import streamlit.components.v1 as components

_FRONTEND = Path(__file__).resolve().parent.parent / "components" / "atc_radar"
_component = components.declare_component("atc_radar", path=str(_FRONTEND))


def atc_radar(airport, level, nonce, speed=2, key=None):
    return _component(airport=airport, level=level, nonce=nonce, speed=speed, key=key, default=None)
