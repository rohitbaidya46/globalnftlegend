# 🗼 SkyControl Academy: ATC game + aviation training (Streamlit)

Be the Air Traffic Controller at Mumbai (VABB): vector arrivals onto the ILS, clear landings and takeoffs, keep
aircraft 3 NM / 1,000 ft apart, and learn real pilot and ATC procedures in the Training Academy.

**Full research, design, tech and business plan:** [docs/PLAN.md](docs/PLAN.md)

## What's in the MVP
- 🎓 **Training Academy**: 5 lessons + quizzes (phases of flight, pre-flight, runways, radio phraseology, separation and emergencies)
- 📡 **ATC Radar game**: an HTML5 canvas game inside Streamlit. 3 levels (Calm Morning, Rush Hour, Monsoon Evening),
  real ICAO phraseology and readbacks, wrong-readback catching, wake turbulence, go-arounds, emergencies
- 👤 Accounts (username + hashed password, stay logged in for 30 days), ranks Trainee → Senior ATC, XP, coins, badges
- 📅 3 daily missions · 🏆 weekly / all-time leaderboards · 🗺️ live flight map (OpenSky) · 🛠️ admin panel

## Run it on your computer
You need **Python 3.10 or newer**.

```bash
cd atc
```

```bash
python -m venv .venv
```

Windows: `.venv\Scripts\activate`. Mac/Linux:

```bash
source .venv/bin/activate
```

```bash
pip install -r requirements.txt
```

```bash
streamlit run app.py
```

Your browser opens **http://localhost:8501**. To make yourself admin, start it like this (Mac/Linux) and then create the account `admin`:

```bash
ATC_ADMINS=admin streamlit run app.py
```

On Windows PowerShell: `$env:ATC_ADMINS="admin"; streamlit run app.py`

## Put it online at atc.globalnftlegend.net (your VPS)
1. In your domain's DNS settings add an **A record**: name `atc`, value `156.67.216.133`.
2. On the VPS (the Ridge Rush repo is already in `/opt/globalnftlegend`):

```bash
sudo bash /opt/globalnftlegend/atc/deploy/install.sh
```

It asks for the domain and your admin username, builds the Docker container, adds an nginx site and HTTPS.
Run the same command again to update after new code is pushed.

**Optional:** for more live-map data, create a free OpenSky account, make an API client, and put `OPENSKY_CLIENT_ID` and
`OPENSKY_CLIENT_SECRET` in `atc/deploy/.env`, then run the installer again.

## How the game talks to Streamlit
`components/atc_radar/index.html` is a Streamlit **custom component** (no npm build). Python sends it the airport and level;
when a shift ends, the game sends the result back with Streamlit's `setComponentValue` message. `pages/radar.py` checks
the result (`utils/progress.validate_result`) and saves it. A new `nonce` from Python restarts the game.

## Important
This is a **game and learning aid**. It is **not** an approved DGCA/ICAO training course and must **never** be used for real
navigation. Airlines and fixes are fictional; the Mumbai layout is simplified. Live map data is from the OpenSky Network
(free for non-commercial use only).
