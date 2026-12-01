"""
Builds the small data files for the Sky Legend Flight simulator (web/flight/data/):
  airports.json : airports with paved runways (OurAirports, public domain)
  world.json    : countries, coastlines, lakes, big cities (Natural Earth, public domain)

    python3 tools/build_flight_data.py <folder with airports.csv, runways.csv and the Natural Earth .geojson files>
"""
import csv, json, sys
from pathlib import Path

src = Path(sys.argv[1]); out = Path(__file__).resolve().parent.parent / "web" / "flight" / "data"
out.mkdir(parents=True, exist_ok=True)
FT = 0.3048

# ------------------------------------------------------------------ airports + runways
PAVED = ("ASP", "CON", "PEM", "BIT", "TAR", "PAV", "ASPH", "CONC", "BITUMEN", "ASPHALT", "CONCRETE")
apts = {}
for a in csv.DictReader(open(src / "airports.csv", encoding="utf-8")):
    big = a["type"] == "large_airport"
    mid = a["type"] == "medium_airport" and (a["scheduled_service"] == "yes" or a["iso_country"] == "IN")
    if not (big or mid) or not a["ident"]:
        continue
    code = a["icao_code"] or a["gps_code"] or a["ident"]
    if len(code) != 4:
        continue
    apts[a["ident"]] = {"c": code, "n": a["name"], "m": a["municipality"], "k": a["iso_country"], "big": big, "reg": a["iso_region"],
                        "intl": 1 if "international" in a["name"].lower() else 0,
                        "lat": round(float(a["latitude_deg"]), 5), "lon": round(float(a["longitude_deg"]), 5),
                        "e": int(float(a["elevation_ft"] or 0)), "r": []}
for r in csv.DictReader(open(src / "runways.csv", encoding="utf-8")):
    ap = apts.get(r["airport_ident"])
    if not ap or r["closed"] == "1" or not all(r[k] for k in ("le_latitude_deg", "le_longitude_deg", "he_latitude_deg", "he_longitude_deg")):
        continue
    surf = (r["surface"] or "").upper()
    if not surf.startswith(PAVED) or not r["length_ft"] or int(float(r["length_ft"])) < 4000:
        continue
    ap["r"].append([r["le_ident"], round(float(r["le_latitude_deg"]), 6), round(float(r["le_longitude_deg"]), 6),
                    r["he_ident"], round(float(r["he_latitude_deg"]), 6), round(float(r["he_longitude_deg"]), 6),
                    round(int(float(r["length_ft"])) * FT), round(int(float(r["width_ft"] or 148)) * FT)])
rows = []
for ap in apts.values():
    if not ap["r"]:
        continue
    rows.append([ap["c"], ap["n"], ap["m"], ap["k"], ap["lat"], ap["lon"], ap["e"], 1 if ap["big"] else 0, ap["r"], ap["reg"], ap["intl"]])
rows.sort(key=lambda r: (-r[7], r[0]))
json.dump(rows, open(out / "airports.json", "w"), separators=(",", ":"), ensure_ascii=False)
# names of the countries and states/regions that have airports in the list (for the "my state" picker)
used_reg = {r[9] for r in rows}; used_cty = {r[3] for r in rows}
regions = {x["code"]: x["name"] for x in csv.DictReader(open(src / "regions.csv", encoding="utf-8")) if x["code"] in used_reg}
countries = {x["code"]: x["name"] for x in csv.DictReader(open(src / "countries.csv", encoding="utf-8")) if x["code"] in used_cty}
json.dump({"regions": regions, "countries": countries}, open(out / "places.json", "w"), separators=(",", ":"), ensure_ascii=False)
print("places:", len(regions), "regions,", len(countries), "countries")
print("airports:", len(rows), "India:", sum(1 for r in rows if r[3] == "IN"))

# ------------------------------------------------------------------ world map (simplified so it loads fast on phones)
def dp(pts, tol):
    """Douglas-Peucker line simplification."""
    if len(pts) < 3: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True; stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        (x1, y1), (x2, y2) = pts[i], pts[j]; dx, dy = x2 - x1, y2 - y1; L = (dx * dx + dy * dy) ** 0.5 or 1e-12
        best, bi = -1, -1
        for k in range(i + 1, j):
            d = abs(dy * (pts[k][0] - x1) - dx * (pts[k][1] - y1)) / L
            if d > best: best, bi = d, k
        if best > tol: keep[bi] = True; stack += [(i, bi), (bi, j)]
    return [p for p, kp in zip(pts, keep) if kp]
def flat(coords, tol, prec=3):
    pts = [(round(x, prec), round(y, prec)) for x, y in coords]
    if len(pts) > 3 and pts[0] == pts[-1]:      # closed ring: simplify the two halves separately
        h = len(pts) // 2
        s = dp(pts[:h + 1], tol)[:-1] + dp(pts[h:], tol)
    else:
        s = dp(pts, tol)
    return [c for p in s for c in p]
def rings(geom):
    t, c = geom["type"], geom["coordinates"]
    if t == "Polygon": return [c[0]]
    if t == "MultiPolygon": return [p[0] for p in c]
    if t == "LineString": return [c]
    if t == "MultiLineString": return c
    return []
world = {"land": [], "borders": [], "lakes": [], "cities": []}
for key, fname, tol, mn in (("land", "ne_50m_land", 0.02, 8), ("borders", "ne_50m_admin_0_boundary_lines_land", 0.03, 4), ("lakes", "ne_50m_lakes", 0.02, 8)):
    for f in json.load(open(src / (fname + ".geojson")))["features"]:
        for r in rings(f["geometry"]):
            s = flat(r, tol)
            if len(s) >= mn: world[key].append(s)
for f in json.load(open(src / "ne_10m_populated_places_simple.geojson"))["features"]:
    p = f["properties"]
    if (p.get("pop_max") or 0) >= 300000:
        lon, lat = f["geometry"]["coordinates"]
        world["cities"].append([p["name"], round(lat, 3), round(lon, 3), int(p["pop_max"])])
world["cities"].sort(key=lambda c: -c[3])
json.dump(world, open(out / "world.json", "w"), separators=(",", ":"), ensure_ascii=False)
print("world:", {k: len(v) for k, v in world.items()})
