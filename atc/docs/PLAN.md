# SkyControl Academy: research, design and business plan

*An online ATC game + aviation training tool, built with Streamlit, linked from [Global NFT Legend](https://globalnftlegend.net/).*
*Working name: "SkyControl Academy". Change it any time.*

> **Honesty note.** Market and price numbers below come from the sources listed at the end (checked November 2026).
> Where sources disagree, we say so. Anything marked *estimate* is our own rough guess. Check before you spend money.

---

## STEP 1: Research

### 1.1 Existing games and simulators

| Product | Type | What it does well | What's missing (our chance) |
|---|---|---|---|
| **Tower!3D Pro** | PC ATC tower sim | Real airports in 3D, real voice commands, very realistic | PC only, paid add-ons, steep learning curve, no lessons |
| **Endless ATC** | PC/mobile radar ATC | Simple, addictive radar gameplay, many airports | Little teaching of *why*; no pilot side, no certificates |
| **MSFS 2020/2024** | PC/Xbox flight sim | Photo-real world, huge community | Needs a powerful PC or console; no structured lessons for beginners |
| **X-Plane** | PC/mobile flight sim | Accurate flight physics, used in real training | Complex, paid |
| **GeoFS** | Browser flight sim | Runs in a browser, free, multiplayer | Basic graphics, almost no training content |
| **Infinite Flight** | Mobile flight sim | Best mobile sim, has a live ATC mode | Subscription; ATC needs experience; no beginner path |
| **VATSIM / IVAO** | Online ATC networks | Real humans as pilots and ATC, real procedures | Hard to join: you need a flight sim and must study; intimidating |

**The gap:** nobody combines (1) a *fun, phone-friendly* ATC game, (2) *short lessons that explain the real rules*,
and (3) an *Indian focus* (Indian airports, DGCA/AAI career info). That is our niche.

### 1.2 How pilots and controllers are trained (India + ICAO)

**Pilots (DGCA, India)**
- Age 17 for a Student Pilot Licence, 18 for a **Commercial Pilot Licence (CPL)**. Class 12 with Physics and Maths.
- Medical: DGCA **Class 2**, then **Class 1**.
- Ground exams (DGCA): Air Navigation, Meteorology, Air Regulations, Technical General, Technical Specific, plus the radio licence **RTR(A)**.
- Flying: about **200 hours** for a CPL (including pilot-in-command, cross-country, instrument and night hours), at a DGCA-approved
  Flying Training Organisation (FTO). Then a **type rating** (A320/B737) in a full-flight simulator, and airline line training.
- Cost: about **₹35-50 lakh** for an independent CPL; airline cadet programmes **₹70 lakh to ₹1 crore** (press estimates).
- India issued **1,622 CPLs in 2023** and about 1,628 in 2024. Industry projections need thousands more pilots by 2030;
  the government has said there is no overall shortage, so treat "shortage" claims carefully.

**Air Traffic Controllers (AAI, India)**
- **AAI** recruits **Junior Executives (ATC)** through an online exam (B.Sc. with Physics & Maths, or an engineering degree) plus a voice test.
- Training at AAI training colleges (e.g. the Civil Aviation Training College, Prayagraj), then on-the-job training and a **rating** at each unit (tower, approach, area).
- ICAO standards: **Annex 1** (licensing), **Annex 10** (communications), **Annex 11** (ATC services), **Doc 4444 PANS-ATM** (procedures,
  separation), **Doc 9432** (radio phraseology), and **English Language Proficiency Level 4** or higher.
- India is moving ATC licensing under DGCA in line with ICAO Annex 1. **Check the latest DGCA CAR before quoting details.**

**What our game teaches well:** phases of flight, checklists, runway logic, radio phraseology, separation, holding, emergencies.
**What it can't replace:** real flying, real simulators, DGCA exams, medicals. We must say this clearly everywhere.

### 1.3 Real operations used in the game

| Topic | Real rule (simplified) | In the game |
|---|---|---|
| Runway use | Take off and land into the wind; runway number = magnetic heading ÷ 10 | Level 3 switches Mumbai from 27 to 09 |
| Mumbai VABB | Two crossing runways: 09/27 (main) and 14/32 | Both drawn; one active runway per level (MVP) |
| Radar separation | 5 NM, or 3 NM where approved (terminal areas); 1,000 ft vertical | 3 NM / 1,000 ft |
| Wake turbulence | Heavy→Heavy 4 NM, Heavy→Medium 5 NM, Heavy→Light 6 NM | Applied on final approach |
| ILS approach | 3° glide slope (~318 ft per NM); intercept from below | Must be on the centre line and below the slope to capture |
| Holding | Racetrack, right turns, 1-minute legs, 3°/s turns | Simplified to an orbit in the MVP |
| Phraseology | ICAO Doc 9432 + readback of runway, level, heading, speed, frequency, squawk | Every command shows the real phrase + readback; wrong readbacks to catch |
| Emergencies | MAYDAY / PAN PAN, squawk 7700/7600/7500 | Level 3 emergencies with priority bonus |
| Weather | METAR/TAF, wind, visibility | Taught in lessons; weather effects in Phase 2 |

### 1.4 Market

- **Flight simulation (professional + training) market:** about **US$6.5-8 billion in 2024**, growing to about **US$9.5-12.6 billion by 2030**
  (5-7% a year, depending on the report). Most of this is professional simulators, *not* consumer games.
- **Consumer side:** flight-sim and ATC fans are a passionate niche worldwide (MSFS, X-Plane, Infinite Flight, GeoFS, VATSIM/IVAO communities).
- **India:** one of the world's fastest-growing aviation markets, thousands of student pilots in training or waiting for jobs,
  many more school/college students dreaming of aviation, and a huge mobile-first audience.

**Target players**
1. 🎓 **Aviation aspirants** (16-25): students planning CPL/ATC careers, preparing for DGCA/AAI exams.
2. ✈️ **Aviation fans**: plane spotters, sim players, YouTube aviation viewers.
3. 🎮 **Casual gamers**: like puzzle/strategy games; the radar is a "traffic puzzle".
4. 🏫 **Schools and flying clubs**: a free classroom tool for career awareness.

### 1.5 Flight data APIs

| API | Free tier | Commercial use | Notes |
|---|---|---|---|
| **OpenSky Network** | Yes: daily API credits (more with a free account; OAuth2 client credentials for new accounts since March 2025) | **Contact OpenSky for a licence** | Free data is for non-commercial/research/education use |
| **ADS-B Exchange** | Community API via RapidAPI, about **$10/month** for personal use | **Commercial licence required**, price on request | Owned by JETNET since 2023 |
| **AviationStack** | **100 requests/month**, non-commercial | From **$49.99/month** (10,000 requests) | Flight schedules/status, not live positions every second |
| **FlightAware AeroAPI** | Limited personal tier | Paid per query | Very reliable, more expensive |

**Recommendation:** MVP uses **OpenSky** (free, cached 60 s). Once the site earns money (ads, paid courses), get a
**commercial OpenSky licence**, or switch the map to AviationStack Basic/ADS-B Exchange commercial. The *game* never needs
live data: it uses our own simulation, so it has no API cost or licence risk.

### 1.6 Legal (not legal advice; ask a lawyer before launching paid features)

| Thing | Rule of thumb | What we do |
|---|---|---|
| Airline names and logos (Air India, IndiGo…) | Trademarks: using them in a product can imply endorsement | **Fictional airlines** (Skyline, Saffron, Legend…) |
| Real flight call signs on the live map | Public broadcast data shown as-is | Shown only on the live map, with the data source |
| Airport names and ICAO codes | Facts; generally fine to use | Used ("Mumbai VABB") |
| Official charts (AAI AIP India) | Copyrighted publications | **Our own simplified drawing**; "not for navigation" warnings |
| Aircraft type names (A320, B737) | Fine as descriptive references | Text only; no manufacturer logos |
| 3D models / photos | Need a licence (or make your own) | MVP uses simple vector graphics |
| "Certificates" | Must not look like DGCA licences | "Certificate of completion: game training, not a licence" |
| Player data | India DPDP Act 2023: collect the minimum, protect it, allow deletion | Username + hashed password only; admin can delete accounts |
| Crypto/NFT rewards | Taxes (e.g. 30% + 1% TDS on VDA in India); rules change | Optional, Phase 3, after legal advice |

---

## STEP 2: Game design

### 2.1 Modes

| Mode | What you do | Status |
|---|---|---|
| **(a) ATC Mode** | Control Mumbai approach + tower: vector arrivals to the ILS, clear landings, launch departures, keep separation, catch wrong readbacks, handle emergencies | ✅ **MVP (built)**: 3 levels |
| **(b) Pilot Mode** | Fly gate-to-gate: pre-flight checklist → taxi → takeoff → climb → cruise → descent → ILS → landing, with ATC calls | Phase 2 |
| **(c) Training Academy** | Lessons, quizzes, tests, certificates | ✅ **MVP (built)**: 5 lessons + quizzes; certificates in Phase 2 |
| **(d) Online Multiplayer** | Real players as pilots, a real player as ATC, live voice/text | Phase 3 |

### 2.2 Ranks, scoring, rewards

**Ranks (XP):** 🎒 Trainee (0) → 🧑‍✈️ Cadet (300) → ✈️ First Officer (1,200) → 👨‍✈️ Captain (3,000) → 🗼 Senior ATC (6,000)

**Scoring in ATC Mode**

| Event | Points | Skill trained |
|---|---|---|
| Landing | +100, + up to 60 for a quick, efficient approach | Efficient vectoring (= less fuel) |
| Departure handed off at its exit fix (≥ 6,000 ft) | +80, + up to 40 if fast | Sequencing |
| Emergency landed in time | +150 | Priority handling |
| Wrong readback caught | +30 (missed: −40, false alarm: −10) | Active listening (a real ATC skill) |
| Loss of separation (< 3 NM and < 1,000 ft) | −100 | Safety |
| Wake spacing too small on final | −30 | Wake turbulence rules |
| Go-around (no landing clearance, too high, runway occupied) | −50 | Runway safety |
| Aircraft leaves your airspace | −100 | Situational awareness |
| Collision risk | −500, shift ends | Safety first |

**Rewards:** XP (rank), coins, level unlocks, badges, weekly and all-time leaderboards, 3 daily missions.
Later: coins buy airports, aircraft skins, Pilot Mode aircraft, certificate printing.

### 2.3 Optional Web3/NFT rewards (simple explanation)

- **What:** players could earn a token (e.g. your NLT) for achievements, or own an NFT "licence card" showing their rank.
- **Why it's attractive:** fits Global NFT Legend, gives players real ownership, and makes good marketing.
- **Risks:**
  - Indian tax rules on crypto (30% tax + 1% TDS);
  - possible future regulation;
  - "play-to-earn" attracts cheaters and bots;
  - scams target your players;
  - token prices can crash and players blame you;
  - wallets confuse beginners.
- **Our advice:** launch **without** crypto. Add it in Phase 3 as an *optional* extra: NFT completion badges (no money value promised),
  wallet sign-in only, small daily caps, server-side checks, and legal advice first. Never make learning depend on buying anything.

### 2.4 Easy for beginners, real for students
- Big buttons, tap-to-turn, a 30-second tutorial, a calm first level (arrivals only).
- Real phraseology on every command (players *read* correct ICAO radio calls hundreds of times).
- Hints explain *why* the ILS won't capture ("too high for the glide slope").
- Lessons use plain English, tables and short quizzes; students can go deeper in later "Advanced" lessons.

---

## STEP 3: Tech plan (Streamlit)

### 3.1 Streamlit's limits (honest)
- Streamlit **re-runs the whole Python script on every click**. That's great for forms, lessons and dashboards, but **far too slow
  for a 30-fps game** (each click is a round trip to the server).
- Every open browser tab holds a WebSocket and some server memory, so one small VPS handles roughly **hundreds** of concurrent
  players, not tens of thousands. *(estimate: depends on the page)*
- Login sessions are lost on page reload unless you add a cookie (we did).

### 3.2 The workaround we use
- **Streamlit** for everything that is *not* real-time: login, Academy, quizzes, profile, leaderboards, admin, the live map.
- The **radar game is pure HTML5 canvas + JavaScript** inside a **Streamlit custom component** (`components/atc_radar/index.html`).
  It runs fully in the browser at 30 fps, and talks to Python only **twice**:
  - Python → game: airport layout + level settings (`streamlit:render` message)
  - game → Python: the final result (`Streamlit.setComponentValue`), which Python validates and saves
- No npm build needed: the component is one static HTML file using Streamlit's documented component messages.

### 3.3 Multiplayer (Phase 3): recommended design
- Streamlit is **not** a good multiplayer server. Run a small **FastAPI + WebSocket** server (Python, same VPS) as the "game room"
  service. The HTML5 game connects to it directly (`wss://atc.globalnftlegend.net/ws`).
- The server is **authoritative**: it moves aircraft and checks separation, so nobody can cheat.
- Alternatives: **Supabase Realtime** (easier, hosted, good for chat/presence) or **Firebase** (Google, easy, gets expensive at scale).
- Voice: WebRTC peer-to-peer with a TURN relay (the same approach as Ridge Rush).

### 3.4 Database
- **MVP: SQLite** (one file in a Docker volume). Simple, fast, zero cost. Fine for thousands of players.
- **Later: Supabase (PostgreSQL)** when you need multiple servers, realtime, or a managed backup. Only `utils/db.py` needs rewriting.

### 3.5 Packages
`streamlit`, `pandas`, `pydeck` (map), `requests` (OpenSky). Login uses Python's built-in `hashlib`/`secrets` (no extra package).
Later: `supabase`, `fastapi`, `uvicorn`, `reportlab` (PDF certificates).

### 3.6 Hosting

| | Streamlit Community Cloud | Your VPS (chosen) |
|---|---|---|
| Cost | Free | Already paid |
| Custom domain | ❌ (only *.streamlit.app) | ✅ atc.globalnftlegend.net |
| Sleeps when idle | Yes | No |
| Database | Files can be wiped on restart | Persistent Docker volume |
| Control | Limited | Full |

**Custom subdomain:** add a DNS **A record**: `atc` → `156.67.216.133`. Then run `atc/deploy/install.sh`; it adds an nginx site and HTTPS.

### 3.7 Folder structure

```
atc/
├── app.py                     # entry point: page setup, login, menu (st.navigation)
├── pages/                     # home, academy, radar, leaderboard, live_map, profile, admin
├── components/atc_radar/      # index.html: the HTML5 radar game (custom component)
├── game/config.py             # airport layout (Mumbai) + levels
├── utils/                     # db (SQLite), auth, lessons, progress (rewards, missions), radar, opensky, ui
├── data/                      # SQLite database (not in git)
├── deploy/                    # docker-compose.yml + install.sh for the VPS
├── .streamlit/config.toml     # theme + server settings
├── Dockerfile, requirements.txt, README.md
```

### 3.8 Fast on low-end Android phones
- Game: plain canvas, no libraries, drawing capped at 30 fps, devicePixelRatio capped at 2, simple shapes, no images.
- Phone layout puts the aircraft controls directly under the radar.
- Streamlit pages: small tables, caching (`st.cache_data` for API calls, `st.cache_resource` for setup), a "Table (lighter)"
  option instead of the WebGL map.
- Keep pages short; avoid heavy charts; dark theme saves battery on OLED screens.

---

## STEP 4: MVP and roadmap

| Phase | When | What |
|---|---|---|
| **MVP** ✅ | now (built) | Academy (5 lessons + quizzes), ATC radar game at Mumbai (3 levels), accounts, ranks, daily missions, leaderboards, live flight map, admin panel, VPS deploy |
| **Launch tasks** | week 1-2 | DNS record, run installer, invite 20-50 testers (flying-school students), fix feedback, add Google Analytics/Plausible |
| **Phase 2** | month 2-3 | Pilot Mode (checklists + simplified flight from gate to gate), Delhi/Bengaluru/Kolkata airports, PDF certificates, more lessons (METAR decoding, charts), racetrack holds, voice phrase practice (speech-to-text), Hindi/Bengali text |
| **Phase 3** | month 4-6 | Online multiplayer (FastAPI WebSocket server), events and tournaments, optional Web3 badges, Android app (WebView wrapper like Ridge Rush), partnerships with flying schools |

---

## STEP 5: Business

### 5.1 Ways to earn

| Idea | Earning potential | Risk / effort |
|---|---|---|
| Ads (AdSense or similar) on lesson/leaderboard pages | Low-medium | Easy; keep them out of the game screen |
| **Premium course** (DGCA exam prep: Air Regulations, Meteorology, RTR practice tests) | **Medium-high**: your best fit | Needs good content; must not promise exam results |
| Paid certificates (PDF with verify link) | Low-medium | Must say "not a licence" |
| **Flying school / academy partnerships** (lead generation, branded leagues) | Medium-high | Sales effort |
| In-app items (airports, skins, Pilot Mode aircraft) | Medium | Keep learning content free |
| Sponsorship (aviation YouTubers, colleges) | Medium | Needs an audience first |
| Web3 | Unclear | Legal/tax/reputation risk (see 2.3) |

### 5.2 Costs *(estimates)*

| Item | Cost |
|---|---|
| MVP build | Done (this code) |
| VPS (already have) | ₹0 extra at first; ₹1,000-3,000/month if you upgrade for more players |
| Domain/subdomain | ₹0 (subdomain of your domain) |
| HTTPS | ₹0 (Let's Encrypt) |
| OpenSky commercial licence (when monetising the map) | Ask OpenSky |
| Phase 2 (Pilot Mode, more airports): freelancer | ₹50,000-2,00,000 *(estimate)* |
| Phase 3 (multiplayer server, app) | ₹1,00,000-4,00,000 *(estimate)* |
| Legal review before paid/crypto features | ₹10,000-50,000 *(estimate)* |

### 5.3 Marketing
- **YouTube:** "Can you land 10 planes at Mumbai without a crash?" challenges; "Real ATC phrases explained in 60 seconds"; DGCA/AAI career explainers.
- **Instagram Reels / YouTube Shorts:** 20-second radar clips with near-misses, "spot the wrong readback" quizzes, rank-up moments.
- **Communities:** student pilot WhatsApp/Telegram groups, r/flightsim, r/ATC, r/IndianAviation, VATSIM/IVAO India divisions, college aviation clubs.
- **Partners:** flying schools (free classroom tool → leads), aviation YouTubers (sponsored challenges).
- **SEO keywords:**
  - "ATC game online", "air traffic control game India", "air traffic controller training India", "how to become ATC in India";
  - "AAI junior executive ATC preparation", "DGCA CPL exam preparation", "aviation radio phraseology", "phonetic alphabet aviation";
  - "pilot training game", "flight simulator browser", "Mumbai airport runway 27".

### 5.4 Biggest risks
1. **Retention**: radar games can feel repetitive → daily missions, events, new airports.
2. **Streamlit scaling**: fine for thousands, not millions → move the game server to FastAPI when needed.
3. **Accuracy complaints from pros**: say "simplified" everywhere, invite pilots/ATCOs to review lessons.
4. **Data licences**: no commercial use of OpenSky without a licence.
5. **Cheating on leaderboards**: results are validated, but browser games can be faked → server-authoritative game in Phase 3.

---

### Sources
- OpenSky API docs and terms: [REST API](https://openskynetwork.github.io/opensky-api/rest.html), [API documentation](https://openskynetwork.github.io/opensky-api)
- AviationStack pricing: [aviationstack.com/pricing](https://aviationstack.com/pricing)
- ADS-B Exchange: [Developer Hub](https://www.adsbexchange.com/api-lite/), [commercial licence FAQ](https://support.adsbexchange.com/hc/en-us/articles/37363886073613-I-m-building-a-project-for-my-company-but-we-aren-t-making-money-off-of-it-can-I-get-a-free-API-key), [JETNET acquisition (Hackaday)](https://hackaday.com/2023/01/26/ads-b-exchange-sells-up-contributors-unhappy)
- Flight simulator market: [Strategic Market Research](https://strategicmarketresearch.com/market-report/flight-simulator-market), [Fortune Business Insights](https://www.fortunebusinessinsights.com/press-release/global-flight-simulator-market-10094), [MarketsandMarkets](https://www.marketsandmarkets.com/PressReleases/flight-simulator.asp?utm_id=PaidPR)
- India pilots: [Deccan Herald (2025)](https://www.deccanherald.com/opinion/india-s-skies-face-a-talent-crunch-3826990), [PIB / Ministry of Civil Aviation](https://pib.gov.in/PressReleasePage.aspx?PRID=2040687), [Rajya Sabha answer (2025)](https://rsdebate.nic.in/bitstream/123456789/759359/1/PQ_267_10032025_U1137_p102_p103.pdf), [The Core](https://www.thecore.in/business/indias-pilot-shortage-looks-a-lot-like-a-bottleneck-843237)
- ICAO standards referenced: Annex 1, 2, 6, 10, 11; Doc 4444 (PANS-ATM); Doc 9432 (Radiotelephony Manual).
