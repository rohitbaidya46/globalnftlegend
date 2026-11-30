"""
Game data: the airport layout and the levels, sent to the radar game (JavaScript).

Coordinates are in nautical miles (NM) from the centre of runway 09/27. x = east, y = north.
Headings are true degrees (0 = north, 90 = east).

Mumbai (VABB) is SIMPLIFIED for gameplay: real runway headings and lengths are approximated,
and the entry/exit fixes have made-up names. NEVER use this for real-world navigation.
"""
import math


def _rwy_end(cx, cy, heading, half_len):
    """Point half_len NM from the centre in the direction of `heading`."""
    r = math.radians(heading)
    return round(cx + math.sin(r) * half_len, 3), round(cy + math.cos(r) * half_len, 3)


# Runway 09/27: ~3.4 km (1.86 NM), heading ~087/267.  Runway 14/32: ~2.9 km (1.58 NM), heading ~137/317. They cross.
_27_thr = _rwy_end(0, 0, 87, 0.93)      # the 27 threshold is the EAST end (aircraft land towards the west)
_09_thr = _rwy_end(0, 0, 267, 0.93)
_14_thr = _rwy_end(-0.35, 0.35, 317, 0.79)
_32_thr = _rwy_end(-0.35, 0.35, 137, 0.79)

VABB = {
    "icao": "VABB",
    "city": "Mumbai",
    "name": "Mumbai (Chhatrapati Shivaji Maharaj Intl.)",
    "elevation": 39,              # ft
    "radius": 20,                 # radar range in NM (compact so a shift has plenty of action)
    "runways": [
        # each landing direction: threshold (where wheels touch), course (direction of travel when landing)
        {"id": "27", "thr": _27_thr, "course": 267, "opposite": "09"},
        {"id": "09", "thr": _09_thr, "course": 87, "opposite": "27"},
        {"id": "14", "thr": _14_thr, "course": 137, "opposite": "32"},
        {"id": "32", "thr": _32_thr, "course": 317, "opposite": "14"},
    ],
    # strips to draw: pairs of threshold points
    "strips": [[_09_thr, _27_thr], [_14_thr, _32_thr]],
    # fictional fixes on the edge of the radar (entry for arrivals, exit for departures)
    "fixes": [
        {"name": "PAVAN", "x": 2.5, "y": 17.5, "use": "arr"},
        {"name": "KIRAN", "x": 17.0, "y": 5.0, "use": "arr"},
        {"name": "SAGAR", "x": 9.5, "y": -15.5, "use": "arr"},
        {"name": "TEJAS", "x": -17.0, "y": 6.5, "use": "dep"},
        {"name": "MEERA", "x": -11.5, "y": -13.5, "use": "dep"},
        {"name": "VAYU", "x": -5.0, "y": 17.0, "use": "dep"},
    ],
}

# Levels. "seconds" = game-clock length of one shift. "spawn" = seconds between new aircraft (it gets busier).
LEVELS = {
    1: {"level": 1, "name": "Calm Morning", "emoji": "🌅", "runway": "27", "departures": False, "emergencies": False,
        "readbackErrors": False, "seconds": 900, "spawn": 75, "maxTraffic": 4, "heavyChance": 0.1,
        "unlock": None,
        "brief": "Arrivals only. Guide each aircraft onto the runway 27 extended centre line, below 3,000 ft, "
                 "then clear it for the ILS. When it is established, clear it to land."},
    2: {"level": 2, "name": "Rush Hour", "emoji": "🚦", "runway": "27", "departures": True, "emergencies": False,
        "readbackErrors": True, "seconds": 1020, "spawn": 55, "maxTraffic": 6, "heavyChance": 0.25,
        "unlock": (1, 300),
        "brief": "Arrivals AND departures share runway 27. Launch departures between arrivals and send them to their exit fix "
                 "at 6,000 ft or higher. Listen carefully: pilots sometimes read back the wrong number."},
    3: {"level": 3, "name": "Monsoon Evening", "emoji": "⛈️", "runway": "09", "departures": True, "emergencies": True,
        "readbackErrors": True, "seconds": 1140, "spawn": 42, "maxTraffic": 8, "heavyChance": 0.35,
        "unlock": (2, 500),
        "brief": "The wind has turned easterly: runway 09 is in use, so arrivals land towards the east. "
                 "Expect emergencies (MAYDAY / PAN PAN): give them priority."},
}


def scoring_limits(level, duration):
    """Upper bound for a believable score, used to reject faked results."""
    lv = LEVELS[level]
    max_traffic = duration / max(20, lv["spawn"] * 0.6) + lv["maxTraffic"]
    return int(max_traffic * 400) + 500
