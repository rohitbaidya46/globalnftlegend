# Ridge Rush

An original 2D physics hill-driving game for Android (iOS later), built with Unity 2D.
Drive Pip Pebbleton (a goggle-wearing tinkerer) over endless procedural hills, juggling fuel,
grip and gravity, and spend your coins on vehicles, upgrades and outfits.

Everything in the game is original. The characters, vehicles, level names, art and audio are all
generated in code, and no third-party assets are used.

---

## Quick start

1. Install **Unity 2022.3 LTS** with **Android Build Support** (Unity 6 also works, see notes).
2. In Unity Hub choose **Add → Add project from disk** and pick this `RidgeRush/` folder.
3. On first import, **Ridge Rush ▸ Setup Project** runs automatically. It:
   - writes the tuning ScriptableObjects to `Assets/Resources/Vehicles` and `Assets/Resources/Stages`,
   - creates `Assets/Scenes/Main.unity` (camera + `GameManager`) and adds it to Build Settings,
   - sets landscape orientation, IL2CPP, ARM64/ARMv7, min SDK 24 and the bundle id `com.yourstudio.ridgerush`.
4. Open `Scenes/Main` and press **Play**.
   - Editor controls: **→ / D / ↑** = gas, **← / A / ↓** = brake/reverse, **Esc** = back/pause.
   - On device: the two big on-screen pedals (multi-touch).
   - Testing helper: **Ridge Rush ▸ Save Data ▸ Give 100,000 Coins** (in Play mode).

> The game also boots from an empty scene: `GameBootstrap` creates the `GameManager` if a scene has none.

### Build for Android
**File ▸ Build Settings ▸ Android ▸ Switch Platform**, set your company name, bundle id and keystore in
**Player Settings**, then **Build** (APK) or enable **Build App Bundle** for Google Play (AAB).

---

## Game overview

| | |
|---|---|
| **Controls** | Right pedal = gas, left pedal = brake, then reverse once stopped. In the air, gas tilts back and brake tilts forward. |
| **Physics** | Chassis `Rigidbody2D` with a polygon collider and a custom centre of mass; each wheel is its own rigidbody on a `WheelJoint2D` (spring suspension + motor). Motor torque drives the wheels, and its reaction torque tilts the chassis, so wheelies and flips happen naturally. |
| **Run ends** | Out of fuel (stopped, or 8 s after the tank is empty), Pip's head touches the ground, or the vehicle lies on its roof for 2.5 s. |
| **Fuel** | Burns slowly at idle and faster on the throttle. Fuel cans refill the tank, and they get further apart the further you drive. |
| **Coins** | Clusters along the track (gold 5, jade 25, ruby 100; richer the further you go). They're banked when the run ends. |
| **Bonuses** | Air time (≥1 s, 10 coins/s), back/front flips (50 × flips²), close call (tilt past 105° and recover, 25). |
| **Markers** | A signpost every 100 m, plus a gold flag at your best distance for the stage. |

### Stages (`Assets/Resources/Stages`)
| Stage | Profile | Grip | Gravity | Unlock |
|---|---|---|---|---|
| Clover Meadow | gentle rolling hills | 1.0 | 1.0 | free |
| Amber Dunes | long dunes, loose sand | 0.55 | 1.0 | 1,500 |
| Frostcap Peak | icy, steadily climbing | 0.30 | 1.0 | 5,000 |
| Redrock Canyon | mesas with sudden cliff drops | 0.95 | 1.0 | 12,000 |
| Moon Base Selene | craters with rims, starry sky | 0.80 | 0.30 | 25,000 |

### Vehicles (`Assets/Resources/Vehicles`)
| Vehicle | Character | Unlock |
|---|---|---|
| Starter Jeep | balanced, forgiving | free |
| Dirt Bike | light, flips easily, rear-wheel drive | 2,500 |
| Tractor | huge torque, slow, frugal; big rear wheel | 6,000 |
| Race Kart | low, stiff, fastest, thirsty | 15,000 |
| Monster Truck | giant soft wheels, heavy on fuel | 30,000 |
| Moon Rover | 3 axles, all-wheel drive, cloud-soft suspension | 60,000 |

Each vehicle has four upgrade tracks (**Engine, Suspension, Tires, Fuel Tank**), 10 levels each.
Cost = `upgradeBaseCost × typeMultiplier × upgradeCostGrowth^level`, rounded to tidy numbers.

### Driver
**Pip** has six cosmetic outfits: Classic, Explorer, Frost Beanie, Racer Stripes, Astro Bubble and
Golden Pip. Pip's head gets dizzy "X" eyes when you crash.

### Screens
Splash → Main Menu → Stage Select → Garage (vehicle select + upgrades) → Gameplay HUD
(fuel bar, coins, distance/best, pause, pedals) → Run Over (distance, record, coin breakdown,
Continue / ×2 Coins / Retry / Upgrade / Menu) · Settings (sound, music, vibration, language, Remove Ads,
restore purchases, reset progress) · Driver wardrobe. The menus show the selected stage scrolling
behind them. The Android back button works everywhere.

---

## Project layout

```
RidgeRush/
├─ Assets/
│  ├─ Scripts/
│  │  ├─ Core/          GameManager (flow), GameBootstrap, RunSession, Compat (Unity 2022/6 shims)
│  │  ├─ Data/          VehicleStats, StageDefinition (ScriptableObjects), OutfitDefinition,
│  │  │                 DefaultContent (shipped tuning), GameDatabase (loads from Resources)
│  │  ├─ Vehicle/       VehicleController, VehicleBuilder, FuelSystem, DriverHead,
│  │  │                 AirTrickTracker, DriveInput, VehiclePart
│  │  ├─ Terrain/       TerrainGenerator (height function + chunk streaming), TerrainChunk
│  │  ├─ Gameplay/      CoinManager, UpgradeManager, PickupSpawner, Pickup, TrackMarkers, ObjectPool
│  │  ├─ Camera/        CameraFollow (look-ahead + speed zoom), BackgroundRenderer (sky + parallax)
│  │  ├─ Save/          SaveSystem (JSON + PlayerPrefs, backup slot, cloud hook), SaveData
│  │  ├─ UI/            UIManager, UIFactory, UIScreen, PedalButton, ButtonFX, VehiclePreview
│  │  │  └─ Screens/    Splash, MainMenu, StageSelect, VehicleSelect, Driver, Hud, Pause, RunOver, Settings
│  │  ├─ Audio/         AudioManager, ProceduralAudio (SFX + engine loop), MusicSynth (per-stage music)
│  │  ├─ FX/            Effects (dust/snow/sand, sparks, crash, sparkle), Haptics
│  │  ├─ Art/           TextureCanvas (AA vector rasteriser), VehicleArt, SpriteFactory
│  │  ├─ Monetization/  AdsManager (+ AdMobAdsProvider), IAPManager (+ UnityIapProvider)
│  │  └─ Localization/  Loc (EN, ES, FR, DE, PT)
│  ├─ Editor/           RidgeRushSetup (auto setup, menu tools, scripting-define toggles)
│  ├─ Resources/        Vehicles/*.asset, Stages/*.asset (generated on first open)
│  ├─ Scenes/           Main.unity (generated on first open)
│  ├─ Prefabs/ Art/ Audio/   (see the READMEs inside: content is built in code; override slots exist)
├─ Tools/tuning_sim.py   Box2D tuning sandbox (outside Unity)
├─ web/                 HTML5 browser version (no build step): index.html + js/
├─ server/              race + web3 server (Node.js): lobbies, voice signalling, bots, wallet sign-in, shop, claims
├─ deploy/              VPS installer + updater (Caddy / nginx / Apache)
├─ Packages/manifest.json
└─ ProjectSettings/ProjectVersion.txt
```

The scripts you asked for, by name: `VehicleController`, `TerrainGenerator`, `CameraFollow`, `FuelSystem`,
`CoinManager`, `UpgradeManager`, `SaveSystem`, `UIManager`, `AdsManager`.

---

## Tuning guide

Select any asset in `Assets/Resources/Vehicles` or `Assets/Resources/Stages` and edit it in the
Inspector. Changes apply on the next run, with no code changes needed.

**VehicleStats** (main fields)
- `bodyOutline`: the chassis collider polygon in metres. The body art is drawn from it too.
- `chassisMass`, `centerOfMass`: lower and further forward = harder to flip.
- `wheels[]`: `anchor` (rest position), `radius`, `mass`, `driven`, `torqueShare`.
- `suspensionFrequency` (Hz, stiffness) and `suspensionDamping` (0–1).
- `motorTorque` (per driven wheel), `maxWheelSpeed` (deg/s), `brakeTorque`, `reverseSpeedFactor`.
- `airControlTorque` / `groundTiltTorque`: how strongly the pedals rotate the chassis.
- `tireGrip`: combined with the stage's `groundFriction` as √(grip × ground).
- `fuelCapacity`, `fuelBurnIdle`, `fuelBurnThrottle` (litres, litres/s).
- `headPosition` / `headRadius`: Pip's head collider (touching the ground ends the run).
- Upgrade bonuses per level and `upgradeBaseCost` / `upgradeCostGrowth`.
- Optional overrides: `bodySpriteOverride`, `wheelSpriteOverride`, `engineLoopOverride`.

**StageDefinition**
- `octaves[]`: wavelength, amplitude and kind (Smooth/Ridged/Billowed) of each noise layer.
- `difficultyPerKm`, `maxDifficulty`: hills grow taller with distance. `uphillBias` makes a stage climb.
- `feature`: `Cliffs` (ramp up, sudden drop) or `Craters` (bowl with rim), plus spacing, chance, depth and width.
- `groundFriction`, `gravityScale`.
- Colours, particle style, decorations, sky body and stars.
- Fuel can spacing (`fuelSpacingStart`, `fuelSpacingPerKm`, `fuelSpacingMax`), coin spacing and value.
- Music: root note, scale, tempo, timbre, or `musicOverride` for a recorded track.

To start over, **Ridge Rush ▸ Regenerate Content Assets** rewrites every asset with the defaults
from `DefaultContent.cs`.

---

## Play in the browser: deploy to your VPS

`web/` holds a complete **HTML5 version** of Ridge Rush that needs no Unity build. It's plain
JavaScript with [planck.js](https://github.com/piqnt/planck.js) (Box2D, MIT licence) for physics, the same
tuning, stages, vehicles, upgrades, tricks and 5 languages as the Unity project, and Web Audio
for the engine, sound effects and generative music. Progress is saved in the player's browser.
The currency is **NLT Points**. On the web there are no ads or store: Continue and x2 are free, once per run.

What the web version adds:
- **Levels:** 10 per stage, each with a finish line, getting longer, harder and better paid.
- **Characters:** Pip (6 outfits) plus Mira, Kiko, Bolt the robot and Zara.
- **Vehicle colours:** 3 extra skins for every vehicle.
- **Bridges:** wooden rope bridges over ravines (metal ones on the Moon).
- **Online racing:** enter a name, then **Quick Race** (computer racers fill the empty places) or a
  **private room** with a 4-letter code. Up to 4 players race to 1,000 m on the same track, with
  checkpoints, live positions and names above every car. Rewards are 300 / 200 / 120 / 80 NLT by rank.
  The race server lives in `server/` (Node.js + `ws`) and shares the track maths in `web/js/terrain.js`.

- **Voice chat:** in online lobbies and races, players can switch their mic on or off and mute any other
  player. Audio goes peer-to-peer (WebRTC); the race server only introduces the players.
- **Day / Night / Auto:** night has a moon, stars and headlight beams. Auto follows the player's clock.
- **How to play:** a short guide on the first run, plus a HELP button.
- **Web3 (Ethereum / Base),** using your existing NLT token. See the section below.

Try it locally, including online racing:

```bash
cd server && npm install && cd .. && STATIC=1 node server/server.js
```

Then open http://localhost:8080 in two browser windows. Controls are the on-screen pedals, or the arrow
keys / A-D, and P or Esc to pause.

**Deploy to a VPS** (Ubuntu 22.04/24.04 or Debian 12), logged in as root. First point a DNS **A record**
for your domain at the VPS IP. Then run this, adding `YOUR_TOKEN@` before `github.com` with a read-only
GitHub token if the repository is private:

```bash
git clone https://github.com/rohitbaidya46/globalnftlegend.git /opt/globalnftlegend && bash /opt/globalnftlegend/deploy/install.sh
```

It asks for the domain and an email address, then builds the game and the online race server
(Docker), and:
- **Ports 80/443 free:** installs Caddy (Docker) with automatic HTTPS, plus a firewall (SSH/HTTP/HTTPS).
- **nginx or Apache already running:** adds the game as an extra site. Other sites are untouched, and
  the config is validated and rolled back on any error. A free Let's Encrypt certificate is added.
- **Anything else on 80/443** (for example another Docker web server): runs the game on a private port
  and prints the one remaining step. Nothing else is changed.

**Updating:** push changes to GitHub, then on the VPS run:

```bash
sudo bash /opt/globalnftlegend/deploy/update.sh
```

### Daily rewards, missions, weekly event, ghosts, cloud save

These work on the web version with no setup:

- **Daily gift + login streak:** 100 → 150 → 200 → 300 → 400 → 500 → 1,000 points; missing a day restarts the streak.
  The gift is game points only (not reported for token claims).
- **3 daily missions** (drive, flips, fuel cans, air time, levels, races, the event), new every midnight.
- **Weekly event:** every player drives the same track that week (stage + a twist: rain, low gravity,
  gold rush, big hills or night). Distances go on a leaderboard (top 20 shown, stored in the
  `race_data` volume). No free-refuel continues in the event. To show a prize line, add for example
  `LB_PRIZE=Top 10 each week win 100 NLT` to `deploy/.env` and run `update.sh` (prizes are sent by you).
- **Ghosts:** your best run in each level and in the event races along with you.
- **Cloud save:** Settings → Cloud save gives a 10-character code. Enter it on another phone to load
  the progress. It re-saves after each run. Saves are stored in the `race_data` volume.
- **Online races:** quick race waits 8 s (set `QUICK_WAIT` in `deploy/.env`), bots are marked 🤖 and make
  mistakes, the server limits how fast anyone can move (45 m/s) and times the finish with its own clock.

### Voice chat relay (TURN), recommended

Voice chat connects phones directly. On some mobile networks that fails, so run once:

```bash
sudo bash /opt/globalnftlegend/deploy/turn-setup.sh
```

It starts a coturn relay in Docker (ports 3478 and UDP 49160-49200; open them in your VPS
provider's firewall too) and saves `TURN_URLS`, `TURN_USER`, `TURN_PASS` in `deploy/.env`.
You can also use any TURN service by putting its details in those three settings.

### Web3: wallets, Creator Shop and NLT airdrop

Web3 is off until you run this on the VPS:

```bash
sudo bash /opt/globalnftlegend/deploy/web3-setup.sh
```

The script asks for the chain (Base, Ethereum, or a free test network), your **existing NLT token
contract** and your **creator wallet**. It checks the contract on-chain and creates a separate
**payout wallet** on the server for airdrop claims. Send that wallet an NLT budget and a little ETH
for gas; it can only pay out what you put in it. Your own wallets' keys are never needed.

- **Sign in:** players connect MetaMask, Coinbase Wallet or any browser wallet and sign a free message.
  On phones, open the game inside the wallet app's browser; the WEB3 screen has buttons for this.
- **Creator Shop:** vehicles, characters, colour packs and stages can be bought with ETH. The payment
  goes **straight to your creator wallet**. The server checks the transaction on-chain (right
  recipient, right sender, enough ETH, success, used only once) before unlocking the item.
  Set prices in `deploy/.env` with `SHOP_PRICES='{"veh:monster":"0.002","stage:moonbase":"off"}'`.
- **Airdrop:** NLT Points earned while signed in can be claimed as real NLT tokens.
  The x2 button and the daily gift are game-only and are never reported for claims.
  Online race rewards are credited by the server itself.
  The defaults are `CLAIM_RATE=0.1` (10 points = 1 NLT), `CLAIM_DAILY_CAP=200` NLT per wallet per day,
  `CLAIM_MIN=10`, and `EARN_DAILY_CAP=5000` points.
  Single-player points are reported by the player's browser, so the daily caps are what limit
  cheating. Keep them modest.
- The ledger (sign-ins, points, purchases, claims) is stored in the `race_data` Docker volume.
  Back it up like any other data.

Tokens, airdrops and crypto sales can be regulated where you or your players live. Check the rules
for your country before going live on mainnet. Testing first on Base Sepolia (free) is recommended.

**Unity WebGL instead (optional).** Unity's **Ridge Rush ▸ Build WebGL for VPS** writes `WebBuild/`.
Push it, then install with `SITE_DIR=WebBuild bash /opt/globalnftlegend/deploy/install.sh`.

---

## Tech notes

- **Terrain.** `TerrainGenerator.HeightAt(x)` is a deterministic function: layered Perlin noise × a
  difficulty ramp, plus stage features, blended flat at the start. A steep slope behind the start line
  acts as a wall. The ground is built in 40 m chunks (0.5 m samples), each a vertex-coloured mesh
  (surface band, edge band and depth gradient) plus an `EdgeCollider2D` with adjacent ("ghost")
  vertices so wheels don't snag on the seams. Chunks are built 2 ahead of the car and recycled 1
  behind it. They're pooled rather than destroyed, which avoids garbage.
- **Pooling.** Coins, fuel cans and signposts come from `ObjectPool<T>`, and particles are emitted from
  four shared systems.
- **Camera.** SmoothDamp follow with velocity look-ahead. The orthographic size goes from 6.5 to 10.5
  with speed, and the camera shakes on landings and crashes.
- **Performance.** Targets 60 fps (`targetFrameRate = 60`, fixed step 1/60). The rigidbodies are
  interpolated, and all sprites are generated once at startup and cached. The HUD only rewrites text
  when a value changes. Only a few dozen colliders are active at any time.
- **Save.** `SaveData` is plain `[Serializable]` data (JsonUtility) stored in PlayerPrefs, with a
  backup slot that's used automatically if the primary copy is corrupt. For cloud save, implement
  `ICloudSaveProvider` (for example Google Play Games Saved Games) and call
  `SaveSystem.SetCloudProvider(...)`. `SaveData.Merge` resolves conflicts: unlocks are unioned,
  upgrades and records are maxed, and the wallet comes from the newer copy.
- **Haptics.** On Android, the native Vibrator is called with amplitude (API 26+): light for UI and
  landings, strong for crashes. iOS falls back to `Handheld.Vibrate`. It respects the setting.
- **Audio.** The engine loop's pitch and volume follow RPM and throttle. `MusicSynth` generates a calm,
  endless track per stage (pad, arpeggio, bass, sparse melody) in `OnAudioFilterRead`.
- **Unity 6.** `Compat.cs` switches to `linearVelocity` / `linearDamping` / `FindFirstObjectByType`
  automatically. If the project is set to *Input System (New)* only, the UI uses
  `InputSystemUIInputModule` (install `com.unity.inputsystem`). Keyboard controls need
  **Active Input Handling = Both**.

---

## Monetization (optional, fair by design)

- **There are no forced ads.** There are no interstitials and no banners. Only two optional rewarded videos, both on the Run Over screen:
  - **×2 Coins**: doubles the run's coins (once per run).
  - **Continue**: a full tank, and the vehicle is put back upright if it crashed (once per run).
- **Remove Ads** (one-time, non-consumable): grants both rewards instantly without watching anything.

Out of the box, a **simulated** ad and store are used, so the full flow works in the editor. To go live:

**AdMob**
1. Import the Google Mobile Ads Unity plugin (v9+) and set your AdMob App IDs under *Assets ▸ Google Mobile Ads ▸ Settings*.
2. Run **Ridge Rush ▸ Monetization ▸ Enable AdMob** (adds the `RIDGE_ADMOB` define).
3. Replace the test rewarded unit ids on the `AdsManager` component (`androidRewardedId`, `iosRewardedId`).
4. Add a consent flow (Google UMP) before showing ads in the EEA/UK.

**Google Play Billing (via Unity IAP 4.x)**
1. Install *In-App Purchasing* (`com.unity.purchasing` 4.8+), and enable it in *Services*.
2. Run **Ridge Rush ▸ Monetization ▸ Enable Unity IAP** (adds `RIDGE_IAP`).
3. Create the non-consumable product **`ridgerush.remove_ads`** in Play Console (and later App Store Connect).
4. Restore works automatically on Android. There's a *Restore Purchases* button in Settings for iOS.

---

## Art & audio

- The art is drawn at startup by `TextureCanvas`, a small anti-aliased signed-distance rasteriser.
  The style is flat cartoon colours with dark outlines: vehicles, wheels with treads and spokes, Pip
  and the outfits, coins, fuel cans, signposts, trees, cacti, pines, rocks, antennas and domes, sky
  gradients, a sun or planet, tiling parallax hills, and UI icons.
- The audio is synthesised in `ProceduralAudio`: engine, coin, fuel, crash, landing, click, bonus,
  purchase and low-fuel beep. The music comes from `MusicSynth`.
- Want hand-made or CC0 assets (for example kenney.nl)? Use the override fields. See `Assets/Art/README.md`
  and `Assets/Audio/README.md`.

---

## Localization

`Loc.cs` holds every UI string in English, Spanish, French, German and Portuguese. It picks up the
device language and can be changed in Settings. To add a language, add a column to each row and an
entry to `Language` and `LanguageNames`. For non-Latin scripts, also assign a font that covers them in
`Compat.DefaultFont`.

---

## How this was verified

- All runtime scripts compile with zero errors and zero warnings against the official UnityEngine
  module reference assemblies (2021.3 API surface, a subset of 2022.3 and 6). The checked define sets
  were default, `UNITY_ANDROID`, the Input System path and `UNITY_2023_1_OR_NEWER`. The UGUI API was
  checked against a stub of its public surface.
- The vehicle and terrain tuning was checked in a Box2D simulation (the engine behind Unity's 2D
  physics) that mirrors `DefaultContent`, `VehicleController` and `TerrainGenerator`, driven by a
  simple bot. Every vehicle drives, climbs and stays upright on every stage. Canyon cliffs and icy or
  low-gravity stages produce crashes, and fuel spacing ends runs on the gentle stages.
  The sim is included as `Tools/tuning_sim.py` (`pip install box2d`), so you can re-check after retuning.
- **Not yet done:** a run inside the Unity editor or on a device. Please press Play and give feedback.
  Feel (torque, grip, air control) is best fine-tuned by hand in the ScriptableObjects. The AdMob and
  Unity IAP providers compile only with their SDKs installed, so they were reviewed but not compiled.

## Roadmap ideas
- Ragdoll driver on crash, fuel gauge needle and speedometer
- Achievements and Play Games sign-in for the Android app
- More stages and vehicles (it's just new ScriptableObjects plus a `VehicleShape` art case)
