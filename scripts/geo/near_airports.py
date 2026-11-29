"""«How to get there»: the two nearest airports with scheduled flights for
every city — the site's (src/data/cityCoords.ts) and the staged ones
(scripts/geo/out/*.staged.json).

    python3 scripts/geo/near_airports.py      (needs scripts/geo/out/airports.csv,
                                               written by geocode_cities.py)
    → src/data/cityNearAirports.ts

The first is the city's own gateway (src/data/cityAirports.ts, the one the
site's flight search uses). The other is the nearest airport with scheduled
service (OurAirports) that is large, or named «International», or already
in the site's airport list or someone's gateway — a medium airport alone
lets in airfields with no airline (Hanscom, Boulder City, Rockcliffe). The
distance is a straight line from the city centre (rounded km), never a
drive time. Arabic names come from the site's airport list, else
«مطار <city>» where the airport is one of our cities' gateway; with neither,
the name is left empty and the page shows the code.
"""

import csv
import json
import math
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SKIP_IATA = {"DIA", "RML", "KCT"}


def hav(a, b, c, d):
    p1, p2 = math.radians(a), math.radians(c)
    x = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(d - b) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(x))


def main():
    coords_ts = (ROOT / "src/data/cityCoords.ts").read_text(encoding="utf-8").split("LANDMARK_COORDS", 1)[0]
    cities = {m[1]: (float(m[2]), float(m[3])) for m in re.finditer(r'^ {2}"([a-z0-9-]+)": \{ lat: (-?[\d.]+), lon: (-?[\d.]+)', coords_ts, re.M)}
    names_ts = (ROOT / "src/lib/cities.ts").read_text(encoding="utf-8")
    city_ar = {m[1]: m[2] for m in re.finditer(r'slug: "([a-z0-9-]+)", nameAr: "([^"]+)"', names_ts)}
    city_en = {m[1]: m[2] for m in re.finditer(r'slug: "([a-z0-9-]+)", nameAr: "[^"]+", nameEn: "([^"]+)"', names_ts)}
    gate = {m[1]: m[2] for m in re.finditer(r'^ {2}"([a-z0-9-]+)": \{ iata: "([A-Z]{3})"', (ROOT / "src/data/cityAirports.ts").read_text(encoding="utf-8"), re.M)}
    for p in sorted((HERE / "out").glob("*.staged.json")):
        for slug, c in json.loads(p.read_text(encoding="utf-8"))["cities"].items():
            if c.get("lat") is None or slug in cities:
                continue
            cities[slug] = (float(c["lat"]), float(c["lon"]))
            city_ar[slug] = c["nameAr"]
            city_en[slug] = c["nameEn"]
            if c.get("airport"):
                gate[slug] = c["airport"]["iata"]

    air_ts = (ROOT / "src/lib/airports.ts").read_text(encoding="utf-8")
    ar = {m[1]: m[2] for m in re.finditer(r'iata: "([A-Z]{3})", nameAr: "([^"]+)"', air_ts)}
    # Hand-written Arabic names for airports that are nobody's gateway.
    for iata, name in json.loads((HERE / "airport_names_ar.json").read_text(encoding="utf-8")).items():
        ar.setdefault(iata, name)
    listed = set(re.findall(r'iata: "([A-Z]{3})"', air_ts)) | set(gate.values())
    usable, by_iata = [], {}
    with open(HERE / "out" / "airports.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            i = r["iata_code"]
            if not i or i in SKIP_IATA:
                continue
            row = (float(r["latitude_deg"]), float(r["longitude_deg"]), i, r["name"])
            by_iata[i] = row
            if r["scheduled_service"] == "yes" and (
                i in listed
                or r["type"] == "large_airport"
                or (r["type"] == "medium_airport" and "International" in r["name"])
            ):
                usable.append(row)

    # Else «مطار <city>» after the nearest of our cities that uses it as
    # gateway — only when that city is within 35 km of the airport
    # (Bern's airport is Grindelwald's gateway; it is not «مطار غريندلفالد»).
    best = {}
    for slug, iata in gate.items():
        row = by_iata.get(iata)
        if row and slug in city_ar and slug in cities:
            d = hav(cities[slug][0], cities[slug][1], row[0], row[1])
            if d <= 35 and (iata not in best or d < best[iata][0]):
                best[iata] = (d, city_ar[slug])
    # An airport whose English name holds one of our nearby cities' names
    # is that city's («Lugano Airport» → لوغانو, not Locarno next door).
    for iata, row in by_iata.items():
        if iata in ar:
            continue
        hits = [(-re.search(rf"\b{re.escape(city_en[sl])}\b", row[3]).start(), len(city_en[sl]), sl) for sl in city_en if sl in cities and sl in city_ar
                and re.search(rf"\b{re.escape(city_en[sl])}\b", row[3])
                and hav(cities[sl][0], cities[sl][1], row[0], row[1]) <= 60]
        if hits:
            ar[iata] = f"مطار {city_ar[max(hits)[2]]}"
    for iata, (_, name) in best.items():
        ar.setdefault(iata, f"مطار {name}")

    lines, unnamed = [], set()
    for slug in sorted(cities):
        la, lo = cities[slug]
        g = by_iata.get(gate.get(slug, ""))
        first = [(hav(la, lo, g[0], g[1]), g[2], g[3])] if g else []
        rest = sorted(((hav(la, lo, a, b), i, n) for a, b, i, n in usable if not g or i != g[2]), key=lambda x: x[0])
        near = (first + rest)[:2]
        cells = []
        for k, i, n in near:
            if i not in ar:
                unnamed.add(i)
            cells.append(f'["{i}", {round(k)}, {json.dumps(ar.get(i, ""), ensure_ascii=False)}, {json.dumps(n, ensure_ascii=False)}]')
        lines.append(f'  "{slug}": [{", ".join(cells)}],')

    head = (
        "// Generated by scripts/geo/near_airports.py — do not edit by hand.\n"
        "// The two nearest airports with scheduled flights (OurAirports) for each\n"
        "// city: [IATA, straight-line km from the centre, Arabic name or \"\", English name].\n\n"
        "export type NearAirport = [iata: string, km: number, nameAr: string, nameEn: string];\n\n"
        "export const CITY_NEAR_AIRPORTS: Record<string, NearAirport[]> = {\n"
    )
    (ROOT / "src/data/cityNearAirports.ts").write_text(head + "\n".join(lines) + "\n};\n", encoding="utf-8")
    print(f"{len(lines)} cities → src/data/cityNearAirports.ts; airports without an Arabic name: {len(unnamed)} {sorted(unnamed)}")


if __name__ == "__main__":
    main()
