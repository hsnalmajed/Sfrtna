"""Agoda Hotel Data File (English + Arabic) -> EVERY Agoda hotel in the world.

Run by agoda-data.yml: python3 -I build-world.py <EN.csv> <AR.csv> <out>
Out (copied into public/data/agoda/ at release; read by our server only):
  g/<lat>_<lng>.json   every hotel in that 1-degree square, most reviewed first:
                       [id, name, nameAr, stars, rating/10, reviews, lat, lng,
                        photo, type, agodaCityId]
  d/<id % 4096>.json   {id: details}: more photos, address, overview (Arabic
                       when Agoda has it, else English; trimmed), check-in/out,
                       rooms, chain
  c/<cityId % 512>.json {cityId: [name, nameAr, country, countryAr, lat, lng,
                       hotels, [tiles], ourSlug]}
  (cityidx/ and words/ for search: build-words.ts, after this)
  ours.json            {ourSlug: [agoda city ids]} — Agoda's ids for our cities
  gap.tsv / stats.txt  Agoda cities we do not cover, most hotels first
"""
import csv, json, math, os, re, sys
from urllib.parse import urlparse
from collections import Counter, defaultdict

en_csv, ar_csv, out = sys.argv[1], sys.argv[2], sys.argv[3]
OV = int(os.environ.get("OVERVIEW_MAX", "320"))
csv.field_size_limit(10**8)
AR = re.compile(r"[؀-ۿ]")

body = open("src/data/cityCoords.ts", encoding="utf-8").read().split("CITY_COORDS", 1)[1].split("LANDMARK_COORDS", 1)[0]
ours = {m.group(1): (float(m.group(2)), float(m.group(3)))
        for m in re.finditer(r'"([a-z0-9-]+)":\s*\{\s*lat:\s*(-?[\d.]+),\s*lon:\s*(-?[\d.]+)', body)}

tile = lambda la, lo: f"{math.floor(la)}_{math.floor(lo)}"
def km(a, b, c, d):
    p = math.pi / 180
    return 6371 * math.hypot((d - b) * p * math.cos((a + c) * p / 2), (c - a) * p)
def num(v, f=float):
    try:
        return f(v) if v not in ("", None) else 0
    except ValueError:
        return 0
PHOTO = re.compile(r"^https?://pix\d*\.agoda\.net/hotel[iI]mages/", re.I)
def photo(u):
    u = (u or "").strip()
    return PHOTO.sub("", u).split("?")[0] if PHOTO.match(u) else ""
def cut(text, n):
    t = re.sub(r"\s+", " ", (text or "")).strip()
    if len(t) <= n:
        return t
    t = t[:n]
    i = max(t.rfind(". "), t.rfind("، "))
    return (t[: i + 1] if i > n * 0.5 else t.rsplit(" ", 1)[0] + "…").strip()
ar = {}
ar_city, ar_country = {}, {}
with open(ar_csv, encoding="utf-8-sig", newline="") as f:
    for r in csv.DictReader(f):
        n = (r.get("hotel_translated_name") or "").strip()
        ov = r.get("overview") or ""
        ad = (r.get("addressline1") or "").strip()
        ar[r["hotel_id"]] = (n if AR.search(n) else "", cut(ov, OV) if AR.search(ov) else "", ad if AR.search(ad) else "")
        c, k = (r.get("city") or "").strip(), (r.get("country") or "").strip()
        if AR.search(c) and r.get("city_id"):
            ar_city.setdefault(r["city_id"], Counter())[c] += 1
        if AR.search(k) and r.get("country_id"):
            ar_country.setdefault(r["country_id"], Counter())[k] += 1
print("AGODA arabic rows:", len(ar))

tiles = defaultdict(list)
det = defaultdict(dict)
city = {}  # cid -> dict
near = defaultdict(Counter)
our_tiles = defaultdict(list)
for slug, (la, lo) in ours.items():
    our_tiles[tile(la, lo)].append(slug)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy or dx:
                our_tiles[tile(la + dy, lo + dx)].append(slug)
total = 0
with open(en_csv, encoding="utf-8-sig", newline="") as f:
    for r in csv.DictReader(f):
        try:
            la, lo = float(r["latitude"]), float(r["longitude"])
            hid, cid = int(r["hotel_id"]), int(r["city_id"] or 0)
        except (ValueError, KeyError):
            continue
        if not (la or lo) or abs(la) > 90 or abs(lo) > 180:
            continue
        total += 1
        t = tile(la, lo)
        a = ar.pop(r["hotel_id"], ("", "", ""))
        photos = [p for p in (photo(r.get(f"photo{i}")) for i in range(1, 6)) if p]
        tiles[t].append([hid, r["hotel_name"].strip(), a[0], num(r["star_rating"]), round(num(r["rating_average"]), 1),
                         int(num(r["number_of_reviews"], int)), round(la, 5), round(lo, 5), photos[0] if photos else "",
                         (r.get("accommodation_type") or "").strip(), cid])
        d = {"p": photos[1:], "a": a[2] or (r.get("addressline1") or "").strip(), "o": a[1] or cut(r.get("overview"), OV),
             "oe": cut(r.get("overview"), OV) if a[1] else "", "i": (r.get("checkin") or "").strip(),
             "x": (r.get("checkout") or "").strip(), "r": int(num(r.get("numberrooms"), int)),
             "c": (r.get("chain_name") or "").strip() if (r.get("chain_name") or "").strip() not in ("", "No chain") else "",
             # Agoda's own page for the hotel (path only): /api/go/agoda lands there, not on a city list.
             "u": urlparse((r.get("url") or "").strip()).path if "agoda.com" in (r.get("url") or "") else ""}
        det[hid % 4096][hid] = {k: v for k, v in d.items() if v}
        c = city.get(cid)
        if not c:
            c = city[cid] = {"n": (r.get("city") or "").strip(), "k": (r.get("country") or "").strip(),
                             "kid": r.get("country_id") or "", "sla": 0.0, "slo": 0.0, "h": 0, "t": set()}
        c["sla"] += la; c["slo"] += lo; c["h"] += 1; c["t"].add(t)
        for slug in our_tiles.get(t, ()):
            cla, clo = ours[slug]
            if abs(cla - la) < 0.2 and abs(clo - lo) < 0.25 and km(cla, clo, la, lo) <= 15:
                near[slug][cid] += 1
del ar
print("AGODA hotels:", total, "cities:", len(city), "tiles:", len(tiles))

ours_ids = {}
for slug, cnt in near.items():
    s = sum(cnt.values())
    ours_ids[slug] = sorted(cid for cid, n in cnt.items() if cid and n >= 0.15 * s) or [cnt.most_common(1)[0][0]]
slug_of = {}
for slug, ids in ours_ids.items():
    for cid in ids:
        slug_of.setdefault(cid, slug)

for sub in ("g", "d", "c"):
    os.makedirs(f"{out}/{sub}", exist_ok=True)
for t, rows in tiles.items():
    rows.sort(key=lambda r: (-r[5], -r[4], r[0]))
    json.dump(rows, open(f"{out}/g/{t}.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
for b, d in det.items():
    json.dump(d, open(f"{out}/d/{b}.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

cbucket = defaultdict(dict)
for cid, c in city.items():
    if not cid:
        continue
    nar = ar_city.get(str(cid), Counter()).most_common(1)
    kar = ar_country.get(c["kid"], Counter()).most_common(1)
    nar = nar[0][0] if nar else ""
    kar = kar[0][0] if kar else ""
    la, lo = round(c["sla"] / c["h"], 4), round(c["slo"] / c["h"], 4)
    slug = slug_of.get(cid, "")
    cbucket[cid % 512][cid] = [c["n"], nar, c["k"], kar, la, lo, c["h"], sorted(c["t"])[:40], slug]
for b, d in cbucket.items():
    json.dump(d, open(f"{out}/c/{b}.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump(ours_ids, open(f"{out}/ours.json", "w"), separators=(",", ":"), sort_keys=True)

gap = sorted(((c["h"], cid, c["n"], c["k"]) for cid, c in city.items() if cid and cid not in slug_of), reverse=True)
with open(f"{out}/gap.tsv", "w", encoding="utf-8") as f:
    f.write("hotels\tagoda_city_id\tcity\tcountry\tcity_ar\n")
    for h, cid, n, k in gap:
        nar = ar_city.get(str(cid), Counter()).most_common(1)
        f.write(f"{h}\t{cid}\t{n}\t{k}\t{nar[0][0] if nar else ''}\n")
covered = sum(c["h"] for cid, c in city.items() if cid in slug_of)
open(f"{out}/stats.txt", "w").write(
    f"hotels {total}\ncities {len(city)}\nour cities mapped {len(ours_ids)}/{len(ours)}\n"
    f"hotels in Agoda cities we map {covered}\ncities we do not cover {len(gap)}\n"
    f"of them with >=100 hotels {sum(1 for g in gap if g[0] >= 100)}\n")
print(open(f"{out}/stats.txt").read().replace("\n", " | "))
