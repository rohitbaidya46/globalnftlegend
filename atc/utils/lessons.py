"""
Training Academy content: 5 lessons, each with a quiz.

Written in simple English for beginners, based on ICAO standards (Annex 2, Annex 11, Doc 4444,
Doc 9432 radiotelephony manual) and common airline practice. Simplified for learning.
NOT a substitute for DGCA-approved ground school, and never for real-world navigation.

Each quiz question: (question, [options], index of the right answer, why it is right)
"""

PASS_PCT = 80          # % needed to pass a quiz
XP_LESSON = 100        # first pass of a lesson
COINS_LESSON = 50

LESSONS = [
    {
        "id": "L1",
        "emoji": "🛫",
        "title": "How a flight works: the phases of flight",
        "minutes": 6,
        "intro": "Every airline flight, from a short hop to a long-haul trip, follows the same steps. "
                 "Pilots and controllers use these phases to know what happens next.",
        "sections": [
            ("The 10 phases", """
| # | Phase | What happens |
|---|---|---|
| 1 | **Pre-flight** | Weather, flight plan, fuel, walk-around, cockpit set-up |
| 2 | **Pushback & start** | A tug pushes the aircraft back; engines are started |
| 3 | **Taxi out** | Drive on taxiways to the runway holding point |
| 4 | **Takeoff** | Full power, accelerate, rotate, lift off |
| 5 | **Climb** | Climb to cruising altitude, following ATC instructions |
| 6 | **Cruise** | Level flight, the longest part of most flights |
| 7 | **Descent** | Start down ~100-150 NM before the airport |
| 8 | **Approach** | Line up with the runway, often using the ILS |
| 9 | **Landing** | Touch down, brake, leave the runway |
| 10 | **Taxi in** | Drive to the gate, shut down engines |
"""),
            ("The four forces", """
- **Lift** (up) comes from air flowing over the wings.
- **Weight** (down) is gravity pulling on the aircraft, fuel and passengers.
- **Thrust** (forward) comes from the engines.
- **Drag** (backward) is air resistance.

In steady level flight, lift = weight and thrust = drag.
"""),
            ("Takeoff speeds: V1, VR, V2", """
- **V1**: the *decision speed*. Below V1 the crew can still stop safely on the runway. At or above V1 they **continue** the takeoff, even if an engine fails.
- **VR**: *rotation speed*. The pilot gently raises the nose.
- **V2**: *takeoff safety speed*. The speed to climb at if an engine fails after V1.

The crew calculate these speeds before every flight, from the weight, runway, wind and temperature.
"""),
            ("Who talks to the aircraft?", """
Control is handed from one ATC unit to the next as the flight progresses:

**Clearance Delivery → Ground → Tower → Departure/Approach (radar) → Area Control (en route) → Approach → Tower → Ground**

In this game you play the **radar approach/departure controller** plus tower jobs (takeoff and landing clearances).
"""),
        ],
        "quiz": [
            ("Which phase comes straight after takeoff?", ["Cruise", "Climb", "Taxi", "Approach"], 1,
             "After lifting off, the aircraft climbs to its cruising altitude."),
            ("What does V1 mean?", ["Top speed in cruise", "Speed to raise the landing gear",
                                    "Decision speed: after it, the takeoff continues", "Landing speed"], 2,
             "V1 is the go/no-go decision speed. At or above V1 the crew continue the takeoff."),
            ("In steady level flight, lift is equal to…", ["Thrust", "Drag", "Weight", "Speed"], 2,
             "Lift balances weight; thrust balances drag."),
            ("Which ATC unit gives the clearance to take off?", ["Ground", "Tower", "Area Control", "Clearance Delivery"], 1,
             "The Tower (aerodrome control) is responsible for the runway: takeoff and landing clearances."),
            ("Pushing the aircraft back from the gate is done by…", ["The engines in reverse", "A tug (pushback truck)",
                                                                     "Ground staff by hand", "The pilots taxiing backwards"], 1,
             "Airliners are pushed back by a tug. They do not taxi backwards under their own power at the gate."),
        ],
    },
    {
        "id": "L2",
        "emoji": "📋",
        "title": "Pre-flight: planning and checklists",
        "minutes": 7,
        "intro": "Most of a safe flight happens before the wheels move. Pilots plan carefully and use checklists so nothing is forgotten.",
        "sections": [
            ("Weather and NOTAMs", """
- **METAR**: the current weather report at an airport, e.g. `VABB 301130Z 27012KT 6000 FEW020 31/24 Q1008`
  means wind from 270° at 12 knots, visibility 6,000 m, a few clouds at 2,000 ft, 31 °C, pressure 1008 hPa.
- **TAF**: the weather *forecast* for an airport.
- **NOTAM** (Notice to Air Missions): temporary news, such as a closed runway, broken lights or a drone area.
"""),
            ("Fuel planning", """
An airliner never carries "just enough" fuel. A typical plan (ICAO Annex 6 style) adds up:

1. **Taxi fuel**
2. **Trip fuel**: takeoff to landing at the destination
3. **Contingency fuel**: extra for surprises, often 5% of trip fuel
4. **Alternate fuel**: to fly to another airport if the destination is closed
5. **Final reserve**: about **30 minutes** of holding for jets
6. **Extra fuel**: if the captain decides more is wise (storms, busy airport)
"""),
            ("The walk-around", """
Before every flight a pilot walks around the aircraft and checks for:
- leaks (fuel, oil, hydraulic fluid),
- tyre wear and damage,
- covers and pins removed (pitot covers, gear pins),
- dents, bird strikes, open panels,
- clean, undamaged sensors and lights.
"""),
            ("Flows and checklists", """
- A **flow** is a set pattern of hand movements around the cockpit to set every switch.
- The **checklist** is read afterwards to *confirm* the important items.
- Airlines use **challenge and response**: one pilot reads the item ("Flaps?"), the other checks and answers ("Set, five").
- Typical checklists: *Before Start, Before Taxi, Before Takeoff, After Takeoff, Approach, Landing, After Landing, Shutdown*.
"""),
        ],
        "quiz": [
            ("A METAR is…", ["A weather forecast", "The current weather report", "A runway closure notice", "A flight plan"], 1,
             "METAR = current observed weather. TAF = forecast."),
            ("In the METAR wind `27012KT`, the wind is…", ["From 270° at 12 knots", "Towards 270° at 12 knots",
                                                            "From 120° at 27 knots", "Gusting to 27 knots"], 0,
             "Wind is always reported as the direction it blows FROM, then the speed in knots."),
            ("What is a NOTAM?", ["A type of engine", "A notice about temporary changes or hazards", "A cockpit checklist", "A radio call sign"], 1,
             "NOTAMs warn pilots about things like closed runways or unserviceable navigation aids."),
            ("Final reserve fuel for a jet is about…", ["5 minutes", "30 minutes", "3 hours", "Not needed"], 1,
             "About 30 minutes of holding is kept as final reserve and is never planned to be used."),
            ("In 'challenge and response', one pilot reads the item and the other…", ["Ignores it", "Calls ATC",
                                                                                      "Checks it and answers", "Writes it down"], 2,
             "The second pilot verifies the item and responds, so two people confirm it."),
        ],
    },
    {
        "id": "L3",
        "emoji": "🛬",
        "title": "Airports, runways and wind",
        "minutes": 6,
        "intro": "Runways have numbers, lines and lights that tell pilots exactly where they are. Wind decides which way they are used.",
        "sections": [
            ("Runway numbers", """
A runway's number is its **magnetic direction ÷ 10**, rounded.
Runway **27** points about **270°** (west). The other end of the same strip is **09** (about 090°, east).
The two ends always differ by 18 (180°).

Parallel runways add **L**, **C** or **R** (left, centre, right), e.g. 09L/09R.

**Mumbai (VABB)** has two runways that cross each other: **09/27** (the main runway, about 3.4 km long) and **14/32**.
Because they cross, controllers must make sure two aircraft never use them at the same moment.
"""),
            ("Take off and land into the wind", """
Aircraft take off and land **into the wind** whenever possible. A headwind:
- lowers the speed over the ground, so the aircraft needs **less runway**,
- gives better control.

So if the wind is from the west (270°), runway **27** is used. A wind blowing across the runway is a **crosswind**;
every aircraft type has a maximum crosswind limit.
"""),
            ("Markings and lights", """
- **Runway edge lights**: white. **Threshold lights**: green (start of the runway). **Runway end lights**: red.
- **Taxiway**: yellow lines on the ground, blue edge lights and green centre-line lights.
- **Holding point (hold-short) markings**: two solid and two dashed yellow lines across the taxiway.
  Never cross from the **solid** side without a clearance. The solid side faces the taxiway, the dashed side faces the runway.
- **PAPI**: 4 lights beside the runway. 2 white + 2 red = on the correct 3° glide path.
"""),
            ("ATIS", """
**ATIS** (Automatic Terminal Information Service) is a recorded broadcast of the airport's weather, active runway and
pressure setting. Each version has a letter (Information **Alpha**, **Bravo**…). Pilots tell ATC which letter they have:
"*…with information Charlie*".
"""),
        ],
        "quiz": [
            ("Runway 27 points roughly…", ["North", "East", "South", "West"], 3, "27 × 10 = 270° = west."),
            ("The opposite end of runway 14 is…", ["Runway 41", "Runway 32", "Runway 04", "Runway 23"], 1, "14 + 18 = 32."),
            ("Why do aircraft take off into the wind?", ["To save the engines", "It needs less runway and gives better control",
                                                         "It is quieter", "ATC likes it"], 1,
             "A headwind lowers ground speed, so takeoff and landing need less runway."),
            ("On a PAPI, 2 white and 2 red lights mean…", ["Too high", "Too low", "On the correct glide path", "Runway closed"], 2,
             "Two white and two red = on slope. More white = too high, more red = too low."),
            ("Mumbai's two runways are special because they…", ["Are made of grass", "Cross each other",
                                                                 "Are on water", "Are both called 27"], 1,
             "09/27 and 14/32 intersect, so they cannot be used independently at the same time."),
        ],
    },
    {
        "id": "L4",
        "emoji": "🎙️",
        "title": "Talking to ATC: radio phraseology",
        "minutes": 8,
        "intro": "On the radio, every word matters. Pilots and controllers use standard ICAO phrases so there is no confusion, even between different languages.",
        "sections": [
            ("The phonetic alphabet", """
| | | | |
|---|---|---|---|
| A Alfa | H Hotel | O Oscar | V Victor |
| B Bravo | I India | P Papa | W Whiskey |
| C Charlie | J Juliett | Q Quebec | X X-ray |
| D Delta | K Kilo | R Romeo | Y Yankee |
| E Echo | L Lima | S Sierra | Z Zulu |
| F Foxtrot | M Mike | T Tango | |
| G Golf | N November | U Uniform | |

Numbers are said digit by digit: **3** "tree", **5** "fife", **9** "niner".
Heading 230 = "**two three zero**". Altitudes in thousands are said in full: 4,000 ft = "**four thousand**".
"""),
            ("How a call is built", """
**Who you are calling → who you are → the message.**

> Pilot: *"Mumbai Approach, Skyline two one four, descending to flight level one two zero, information Bravo."*
>
> ATC: *"Skyline two one four, Mumbai Approach, descend to four thousand feet, turn left heading two three zero."*
>
> Pilot: *"Descend four thousand feet, left heading two three zero, Skyline two one four."*

The pilot's repeat is called a **readback**. ATC listens to it and corrects any mistake.
"""),
            ("What MUST be read back", """
ICAO (Doc 4444) requires a readback of safety-critical items:
- **Runway** instructions: line up, cleared for takeoff, cleared to land, hold short, cross, backtrack
- **Altitude / level**, **heading** and **speed** instructions
- **Route clearances**, **radio frequencies**, **transponder (squawk) codes**, **altimeter settings (QNH)**

The pilot always ends the readback with the **call sign**.
"""),
            ("Useful words", """
| Word | Meaning |
|---|---|
| **Roger** | I have received your message (it is NOT an answer to a question) |
| **Wilco** | I will comply |
| **Affirm** | Yes |
| **Negative** | No |
| **Say again** | Repeat your message |
| **Standby** | Wait, I will call you back |
| **Correction** | I made a mistake, the right version is… |
"""),
        ],
        "quiz": [
            ("How do you say the letter 'K' on the radio?", ["King", "Kilo", "Kite", "Knot"], 1, "K = Kilo."),
            ("Heading 230 is spoken as…", ["Two hundred thirty", "Two three zero", "Twenty-three zero", "Two thirty"], 1,
             "Headings are spoken digit by digit: two three zero."),
            ("The word for 'Yes' is…", ["Roger", "Wilco", "Affirm", "Copy"], 2,
             "Affirm means yes. Roger only means 'message received'."),
            ("Which of these MUST be read back?", ["A traffic information call", "'Cleared to land runway 27'",
                                                   "'Good morning'", "The weather at another airport"], 1,
             "Runway clearances (land, take off, line up, cross, hold short) must always be read back."),
            ("A readback should end with…", ["'Over'", "The controller's name", "Your call sign", "'Thank you'"], 2,
             "Pilots end each readback with their own call sign so ATC knows who answered."),
            ("The number 9 is spoken as…", ["Nine", "Niner", "Nein", "November"], 1, "'Niner', so it is never confused with the German 'nein' (no)."),
        ],
    },
    {
        "id": "L5",
        "emoji": "🛡️",
        "title": "Separation, holding and emergencies",
        "minutes": 8,
        "intro": "ATC's first job is to keep aircraft apart. This lesson covers the safety rules you will use in the ATC Radar game.",
        "sections": [
            ("Separation: the safety bubble", """
Two aircraft must be apart **sideways OR up-and-down**:
- **Horizontal (radar)**: at least **5 NM** in most radar airspace, or **3 NM** where approved, e.g. near busy airports.
- **Vertical**: at least **1,000 ft** (up to FL410 in RVSM airspace).

If both distances are smaller at the same time, it is a **loss of separation**, a serious incident.
**In the game: 3 NM and 1,000 ft.** Aircraft inside a red circle are in conflict.
"""),
            ("Wake turbulence", """
Wings leave spinning air (**wake vortices**) behind them. Heavy aircraft make stronger wake. On final approach,
ICAO radar spacing behind a **Heavy** (e.g. Boeing 777) is:

| Leader → Follower | Minimum |
|---|---|
| Heavy → Heavy | 4 NM |
| Heavy → Medium (e.g. A320) | 5 NM |
| Heavy → Light | 6 NM |
| Medium → Light | 5 NM |

The A380 (category **Super/J**) needs even more.
"""),
            ("Holding patterns", """
When the airport is busy, ATC tells aircraft to **hold**: fly an oval "racetrack" over a fix.
- Standard holds use **right turns**.
- At or below 14,000 ft each straight leg takes **1 minute**.
- Turns are **standard rate**: 3° per second (a full circle in 2 minutes).

*In the game's MVP, "HOLD" makes the aircraft orbit (circle) where it is, a simplified hold.*
"""),
            ("Emergencies", """
| Call | Meaning |
|---|---|
| **MAYDAY, MAYDAY, MAYDAY** | Distress: serious and immediate danger (engine fire, failure) |
| **PAN PAN, PAN PAN, PAN PAN** | Urgency: a problem, but no immediate danger (sick passenger) |
| **MINIMUM FUEL** | Any more delay could cause a fuel emergency |

Transponder emergency codes: **7700** emergency, **7600** radio failure, **7500** unlawful interference (hijack).
ATC gives emergency aircraft **priority**: clear the way and keep other traffic away.
"""),
        ],
        "quiz": [
            ("Minimum vertical separation (in the game and in RVSM) is…", ["100 ft", "500 ft", "1,000 ft", "5,000 ft"], 2,
             "1,000 ft vertical, or enough horizontal distance."),
            ("Two aircraft are 2 NM apart and 500 ft apart vertically. In the game this is…", ["Fine", "A loss of separation",
                                                                                                "Only a problem at night", "A go-around"], 1,
             "Both distances are below the minimum (3 NM and 1,000 ft), so separation is lost."),
            ("A Medium aircraft following a Heavy on final needs at least…", ["2 NM", "3 NM", "5 NM", "10 NM"], 2,
             "Heavy → Medium is 5 NM because of strong wake turbulence."),
            ("Standard holding patterns use…", ["Left turns", "Right turns", "No turns", "Climbing turns"], 1,
             "Standard holds use right turns unless ATC or the chart says otherwise."),
            ("Squawk 7600 means…", ["Hijack", "Emergency", "Radio failure", "Low fuel"], 2,
             "7600 = radio communication failure. 7700 = emergency, 7500 = hijack."),
            ("Which call means immediate danger?", ["PAN PAN", "MAYDAY", "Roger", "Standby"], 1,
             "MAYDAY is distress (immediate danger). PAN PAN is urgency."),
        ],
    },
]

BY_ID = {l["id"]: l for l in LESSONS}
