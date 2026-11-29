#!/usr/bin/env python3
"""App Store images (6.9", 1320x2868) from the simulator shots of ios.yml.

Each image = a caption (title, gold line, small line) on the navy brand
background, over the real screenshot in a rounded frame. Nothing is drawn
into the screenshot itself: every price and name in it is the live site's.

  python3 scripts/ios/store-art.py <shots dir (branch ios-shots)>

Writes docs/app-store/screenshots/{ar,en}-<n>-<name>.png, which
scripts/ios/asc-store.mjs uploads (they win over the raw shots).
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1320, 2868
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "docs", "app-store", "screenshots")
FONT = os.path.join(ROOT, "public", "fonts")
NAVY_TOP, NAVY_BOTTOM = (8, 27, 58), (14, 45, 92)
WHITE, GOLD, SOFT = (255, 255, 255), (245, 166, 35), (200, 212, 232)

# (raw shot name, Arabic caption, English caption): title, gold line, small line.
SHOTS = [
    ("1-home", ("دليلك العربي للسفر", "وجهات ومواسم وأسعار حية", "اختر وجهتك أو دعنا نقترحها ضمن ميزانيتك"),
     ("Your Arabic travel guide", "Places, seasons, live prices", "Pick a place, or let us suggest one for your budget")),
    ("2-flights", ("قارن أسعار الطيران", "الأفضل والأرخص والأسرع", "أسعار حية من مواقع موثوقة لتواريخك"),
     ("Compare flight prices", "Best, cheapest, fastest", "Live prices from trusted sites for your dates")),
    ("3-hotels", ("فنادق حول العالم", "بأسعار حية وصور وتقييمات", "قائمة وخريطة وتفاصيل كل فندق"),
     ("Hotels worldwide", "Live prices, photos, ratings", "A list, a map and every hotel's details")),
    ("4-city", ("دليل المدينة", "معالمها ووقت زيارتها", "وكيف تصل إليها: أقرب المطارات"),
     ("City guide", "Its sights and when to go", "And how to get there: the nearest airports")),
    ("5-plan", ("خطة رحلتك يوماً بيوم", "أماكن حقيقية بترتيب قربها", "مع المطاعم القريبة وأوقات الصلاة"),
     ("Your day-by-day plan", "Real places, in order of distance", "With nearby restaurants and prayer times")),
    ("6-map", ("خريطة سياحية لكل مدينة", "كل المعالم في مكان واحد", "اضغط أي مكان لترى تفاصيله"),
     ("A travel map for every city", "Every sight in one place", "Tap any place to see its details")),
    ("9-mymap", ("خريطتي", "لوّن العالم بالدول التي زرتها", "نسبتك من العالم وأوسمة وصورة تشاركها"),
     ("My map", "Colour the world you've visited", "Your share of the world, badges, a picture to share")),
    ("7-discover", ("اقترح لي وجهة", "وجهات تناسب ميزانيتك", "مع أفضل وقت للزيارة والتأشيرة"),
     ("Suggest a destination", "Places that fit your budget", "With the best time to go and the visa")),
    ("8-seasons", ("مواسم السفر", "أفضل الوجهات لكل شهر", "وتقييم الطقس لمئات المدن"),
     ("Travel seasons", "The best places each month", "And weather ratings for hundreds of cities")),
]


# The site's Arabic fonts are Arabic-only subsets: English captions use
# Inter (npm pack @fontsource/inter; LATIN_FONTS = its files/ folder) or,
# without it, Liberation Sans.
LATIN = os.environ.get("LATIN_FONTS", "")


def font(weight, size, rtl=True):
    if rtl:
        return ImageFont.truetype(os.path.join(FONT, f"tajawal-ar-{weight}.woff2"), size)
    bold = weight >= 700
    if LATIN:
        return ImageFont.truetype(os.path.join(LATIN, f"inter-latin-{800 if bold else 500}-normal.woff2"), size)
    return ImageFont.truetype(f"/usr/share/fonts/truetype/liberation/LiberationSans-{'Bold' if bold else 'Regular'}.ttf", size)


def centred(draw, y, text, weight, size, fill, rtl):
    kw = {"direction": "rtl", "language": "ar"} if rtl else {}
    while True:  # shrink a long line until it fits the width
        fnt = font(weight, size, rtl)
        box = draw.textbbox((0, 0), text, font=fnt, **kw)
        w = box[2] - box[0]
        if w <= W - 140 or size < 40:
            break
        size -= 4
    draw.text(((W - w) / 2 - box[0], y), text, font=fnt, fill=fill, **kw)
    return y + (box[3] - box[1])


def make(shot_path, caption, rtl, out_path):
    bg = Image.new("RGB", (W, H))
    px = ImageDraw.Draw(bg)
    for y in range(H):  # vertical navy gradient
        t = y / H
        px.line([(0, y), (W, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(NAVY_TOP, NAVY_BOTTOM)))
    d = ImageDraw.Draw(bg)
    title, gold, small = caption
    y = 150
    y = centred(d, y, title, 900, 100, WHITE, rtl) + 44
    y = centred(d, y, gold, 900, 92, GOLD, rtl) + 52
    centred(d, y, small, 500, 52, SOFT, rtl)

    shot = Image.open(shot_path).convert("RGB")
    if shot.size != (W, H):
        raise SystemExit(f"{shot_path}: {shot.size}, expected {(W, H)}")
    scale = 0.8
    sw, sh = int(W * scale), int(H * scale)
    shot = shot.resize((sw, sh), Image.LANCZOS)
    x0, y0 = (W - sw) // 2, 640
    radius = 96
    mask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, sw - 1, sh - 1], radius, fill=255)
    # Soft shadow, then a thin light frame, then the screenshot.
    shadow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shadow).rounded_rectangle([x0, y0 + 24, x0 + sw, y0 + sh + 24], radius, fill=150)
    bg.paste((0, 0, 0), (0, 0), shadow.filter(ImageFilter.GaussianBlur(40)))
    d = ImageDraw.Draw(bg)
    d.rounded_rectangle([x0 - 10, y0 - 10, x0 + sw + 10, y0 + sh + 10], radius + 10, fill=(40, 62, 100))
    bg.paste(shot, (x0, y0), mask)
    bg.save(out_path, optimize=True)


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    src = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):  # the set is replaced whole
        if f.endswith(".png"):
            os.remove(os.path.join(OUT, f))
    for i, (name, ar, en) in enumerate(SHOTS, 1):  # store order = list order
        tag = name.split("-", 1)[1]
        make(os.path.join(src, f"store-{name}.png"), ar, True, os.path.join(OUT, f"ar-{i}-{tag}.png"))
        make(os.path.join(src, f"store-en-{name}.png"), en, False, os.path.join(OUT, f"en-{i}-{tag}.png"))
    print(f"{2 * len(SHOTS)} images in {OUT}")


if __name__ == "__main__":
    main()
