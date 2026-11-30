"""
Live aircraft positions from the OpenSky Network REST API.

- Free for non-commercial / research / education use. Commercial use needs a licence from OpenSky:
  check https://opensky-network.org before adding ads or paid features to the map page.
- Anonymous requests have a small daily credit limit. With an OpenSky account you get more:
  set OPENSKY_CLIENT_ID and OPENSKY_CLIENT_SECRET (OAuth2 "client credentials", required for accounts
  created since March 2025).
- Results are cached for 60 seconds, so 100 players looking at the map = 1 request per minute.
"""
import os
import time

import requests
import streamlit as st

API = "https://opensky-network.org/api/states/all"
TOKEN_URL = "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token"
UA = {"User-Agent": "SkyControlAcademy/1.0 (training game)"}


@st.cache_data(ttl=1500, show_spinner=False)
def _token(client_id, secret):
    r = requests.post(TOKEN_URL, data={"grant_type": "client_credentials", "client_id": client_id, "client_secret": secret},
                      headers=UA, timeout=10)
    r.raise_for_status()
    return r.json()["access_token"]


@st.cache_data(ttl=60, show_spinner=False)
def states(lamin, lomin, lamax, lomax):
    """Returns (list of aircraft dicts, source text, error or None)."""
    headers = dict(UA)
    cid, sec = os.environ.get("OPENSKY_CLIENT_ID"), os.environ.get("OPENSKY_CLIENT_SECRET")
    try:
        if cid and sec:
            headers["Authorization"] = "Bearer " + _token(cid, sec)
        r = requests.get(API, params={"lamin": lamin, "lomin": lomin, "lamax": lamax, "lomax": lomax}, headers=headers, timeout=12)
        if r.status_code == 429:
            return [], "OpenSky", "OpenSky's free limit for today is used up. Showing nothing until it resets."
        r.raise_for_status()
        out = []
        for s in r.json().get("states") or []:
            # https://openskynetwork.github.io/opensky-api/rest.html#response : index meanings
            if s[5] is None or s[6] is None:
                continue
            out.append({
                "callsign": (s[1] or "").strip() or s[0], "country": s[2], "lon": s[5], "lat": s[6],
                "alt_ft": round((s[7] or s[13] or 0) * 3.28084), "on_ground": bool(s[8]),
                "speed_kt": round((s[9] or 0) * 1.94384), "heading": round(s[10] or 0), "vrate_fpm": round((s[11] or 0) * 196.85),
            })
        return out, f"OpenSky Network · updated {time.strftime('%H:%M:%S UTC', time.gmtime())}", None
    except requests.RequestException as e:
        return [], "OpenSky", f"Could not reach OpenSky ({type(e).__name__}). Try again in a minute."
