"""Live flight map: real aircraft near big Indian airports (OpenSky Network data, refreshed every 60 s)."""
import math
import random

import pandas as pd
import pydeck as pdk
import streamlit as st

from utils import opensky

AIRPORTS = {
    "Mumbai (VABB)": (19.0887, 72.8679),
    "Delhi (VIDP)": (28.5665, 77.1031),
    "Kolkata (VECC)": (22.6547, 88.4467),
    "Bengaluru (VOBL)": (13.1986, 77.7066),
    "Chennai (VOMM)": (12.9941, 80.1709),
}

st.title("🗺️ Live flight map")
c1, c2 = st.columns([2, 1])
name = c1.selectbox("Airport area", list(AIRPORTS))
view = c2.radio("View", ["Map", "Table (lighter)"], horizontal=True, help="Old phones: the table is faster than the 3D map.")
lat, lon = AIRPORTS[name]
box = (lat - 1.0, lon - 1.0, lat + 1.0, lon + 1.0)     # about 110 x 110 km around the airport

planes, source, err = opensky.states(*box)
demo = False
if err or not planes:
    st.warning(err or "No aircraft reported in this area right now.")
    if st.toggle("Show DEMO traffic instead (not real)", value=True):
        demo = True
        rnd = random.Random(int(lat * 1000))
        planes = []
        for i in range(14):
            a, d = rnd.uniform(0, 2 * math.pi), rnd.uniform(0.05, 0.9)
            planes.append({"callsign": f"DEMO{100 + i}", "country": "Demo", "lat": lat + d * math.cos(a), "lon": lon + d * math.sin(a),
                           "alt_ft": rnd.choice([0, 2500, 5000, 9000, 15000, 24000, 35000]), "on_ground": False,
                           "speed_kt": rnd.randint(150, 450), "heading": rnd.randint(0, 359), "vrate_fpm": rnd.choice([-1500, 0, 1800])})
        source = "DEMO data (randomly generated)"

if planes:
    df = pd.DataFrame(planes)
    df["phase"] = df.apply(lambda r: "On ground" if r.on_ground else ("Climbing" if r.vrate_fpm > 300 else ("Descending" if r.vrate_fpm < -300 else "Level")), axis=1)
    colors = {"On ground": [160, 160, 160], "Climbing": [255, 170, 60], "Descending": [80, 190, 255], "Level": [120, 230, 150]}
    df["color"] = df["phase"].map(colors)
    n = df.phase.value_counts()
    st.markdown(f"✈️ **{len(df)} aircraft** · 🟠 {n.get('Climbing', 0)} climbing · 🔵 {n.get('Descending', 0)} descending · "
                f"🟢 {n.get('Level', 0)} level · ⚪ {n.get('On ground', 0)} on ground")
    if view == "Map":
        layers = [
            pdk.Layer("ScatterplotLayer", df, get_position="[lon, lat]", get_fill_color="color", get_radius=1400, pickable=True),
            pdk.Layer("TextLayer", df, get_position="[lon, lat]", get_text="callsign", get_size=12, get_color=[30, 30, 30],
                      get_pixel_offset=[0, -16]),
            pdk.Layer("ScatterplotLayer", pd.DataFrame([{"lat": lat, "lon": lon}]), get_position="[lon, lat]",
                      get_fill_color=[230, 60, 60], get_radius=2200),
        ]
        st.pydeck_chart(pdk.Deck(layers=layers, initial_view_state=pdk.ViewState(latitude=lat, longitude=lon, zoom=8.3),
                                 tooltip={"text": "{callsign}\n{alt_ft} ft · {speed_kt} kt · hdg {heading}°\n{phase}"}),
                        use_container_width=True, height=480)
        st.caption("🔴 = the airport")
    show = df[["callsign", "phase", "alt_ft", "speed_kt", "heading", "country"]].sort_values("alt_ft")
    st.dataframe(show.rename(columns={"callsign": "Call sign", "phase": "Phase", "alt_ft": "Altitude (ft)", "speed_kt": "Speed (kt)",
                                      "heading": "Heading", "country": "Registered in"}),
                 hide_index=True, use_container_width=True, height=280 if view == "Map" else 520)

st.caption(f"Source: {source}. Data may be delayed or incomplete. OpenSky data is free for non-commercial use only. "
           "Never use this for real navigation.")
if st.button("🔄 Refresh"):
    st.rerun()
