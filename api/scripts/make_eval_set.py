"""Build the fake accuracy-test set: receipt photos plus typed and voice messages, each with the right answer.

    .venv/bin/python scripts/make_eval_set.py

Writes eval/cases.json and eval/media/. Everything is made up (fictional vendors, amounts),
so it is safe to commit. Photos are drawn like thermal slips and invoices, then roughed up
(faded, crumpled, dim, skewed) to look like what drivers actually send.
Voice notes use macOS `say` (English and Hindi voices; macOS has no Punjabi voice).
"""

import json
import random
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent / "eval"
MEDIA = ROOT / "media"
FONT = "/System/Library/Fonts/Supplemental/Courier New.ttf"
FONT_B = "/System/Library/Fonts/Supplemental/Courier New Bold.ttf"
rng = random.Random(7)

TAX = {"AB": (0.05, 0, "GST"), "SK": (0.05, 0.06, "PST"), "MB": (0.05, 0.07, "RST"), "BC": (0.05, 0.07, "PST"),
       "ON": (0.13, 0, "HST")}
CITY = {"AB": ["Edmonton", "Nisku", "Red Deer", "Calgary", "Lloydminster"], "SK": ["Regina", "Saskatoon", "Swift Current"],
        "MB": ["Brandon", "Winnipeg"], "BC": ["Kamloops", "Prince George", "Golden"], "ON": ["Thunder Bay", "Kenora"]}


def money(x: float) -> str:
    return f"{x:,.2f}"


def fuel_slip(prov, vendor, d, litres, ppl, def_l=0.0, card="FLEET CARD ****4821"):
    city = rng.choice(CITY[prov])
    fuel = round(litres * ppl, 2)
    defc = round(def_l * 1.689, 2)
    sub = round(fuel + defc, 2)
    gst_rate, pst_rate, _ = TAX[prov]
    # Pump prices include tax; the slip shows GST/HST included.
    gst = round(sub * gst_rate / (1 + gst_rate), 2)
    lines = [("C", vendor.upper(), True), ("C", f"{city}, {prov}", False), ("C", f"GST/HST# 81234 5678 RT0001", False),
             ("", "", False), ("L", f"DATE {d}   TIME {rng.randint(0,23):02d}:{rng.randint(0,59):02d}", False),
             ("L", f"PUMP {rng.randint(1,14):02d}  DIESEL", False), ("L", f"{litres:.3f} L @ {ppl:.3f} $/L", False),
             ("R", f"FUEL   {money(fuel)}", False)]
    if def_l:
        lines += [("L", f"DEF {def_l:.1f} L @ 1.689", False), ("R", f"DEF   {money(defc)}", False)]
    lines += [("R", "-" * 22, False), ("R", f"TOTAL  ${money(sub)}", True),
              ("L", f"GST/HST INCL   {money(gst)}", False), ("L", card, False), ("C", "APPROVED  THANK YOU", False)]
    truth = {"kind": "receipt", "category": "fuel", "amount": sub, "gst": gst, "province": prov, "litres": litres,
             "date": d, "vendor": vendor}
    return lines, truth


def invoice(prov, vendor, d, items, category, card="VISA ****1180"):
    city = rng.choice(CITY[prov])
    sub = round(sum(q * p for _, q, p in items), 2)
    gst_rate, pst_rate, pst_name = TAX[prov]
    gst = round(sub * gst_rate, 2)
    pst = round(sub * pst_rate, 2)
    total = round(sub + gst + pst, 2)
    gst_label = "HST 13%" if prov == "ON" else "GST 5%"
    lines = [("C", vendor.upper(), True), ("C", f"{rng.randint(100,9999)} Industrial Rd, {city} {prov}", False),
             ("C", "GST# 79881 2234 RT0001", False), ("", "", False),
             ("L", f"INVOICE #{rng.randint(10000,99999)}    {d}", False), ("L", "UNIT 07", False), ("", "", False)]
    for name, q, p in items:
        lines.append(("L", f"{q} x {name}", False))
        lines.append(("R", money(q * p), False))
    lines += [("R", "-" * 22, False), ("R", f"SUBTOTAL  {money(sub)}", False), ("R", f"{gst_label}  {money(gst)}", False)]
    if pst:
        lines.append(("R", f"{pst_name} {int(pst_rate*100)}%  {money(pst)}", False))
    lines += [("R", f"TOTAL  ${money(total)}", True), ("L", card, False), ("C", "Thank you for your business", False)]
    truth = {"kind": "receipt", "category": category, "amount": total, "gst": gst, "province": prov, "litres": None,
             "date": d, "vendor": vendor}
    return lines, truth


def us_fuel(state, vendor, d, gallons, ppg):
    total = round(gallons * ppg, 2)
    lines = [("C", vendor.upper(), True), ("C", f"EXIT 112, {state}", False), ("", "", False),
             ("L", f"DATE {d}", False), ("L", "DIESEL #2", False), ("L", f"{gallons:.3f} GAL @ ${ppg:.3f}", False),
             ("R", f"TOTAL USD ${money(total)}", True), ("L", "COMDATA ****2210", False)]
    truth = {"kind": "receipt", "category": "fuel", "amount": None, "gst": None, "province": state,
             "litres": round(gallons * 3.78541, 1), "date": d, "vendor": vendor,
             "note": "US slip in gallons and USD: litres should be converted; amount is USD, so it should be flagged, not taken as CAD"}
    return lines, truth


def draw(lines, width=520):
    f = ImageFont.truetype(FONT, 22)
    fb = ImageFont.truetype(FONT_B, 26)
    h = 70 + 34 * len(lines)
    img = Image.new("L", (width, h), 250)
    g = ImageDraw.Draw(img)
    y = 35
    for align, text, bold in lines:
        font = fb if bold else f
        w = g.textlength(text, font=font)
        x = {"C": (width - w) / 2, "R": width - w - 30}.get(align, 30)
        g.text((x, y), text, fill=25, font=font)
        y += 34
    return img


def rough(img, style):
    if style == "faded":  # old thermal paper: low contrast, grey
        img = ImageEnhance.Contrast(img).enhance(0.28)
        img = ImageEnhance.Brightness(img).enhance(1.12)
    elif style == "crumpled":  # noise, blur, slight rotation
        px = img.load()
        for _ in range(img.width * img.height // 18):
            x, y = rng.randrange(img.width), rng.randrange(img.height)
            px[x, y] = rng.randint(120, 255)
        img = img.filter(ImageFilter.GaussianBlur(1.1)).rotate(rng.uniform(-6, 6), expand=True, fillcolor=90)
    elif style == "dim":  # cab at night
        img = ImageEnhance.Brightness(img).enhance(0.45)
        img = img.filter(ImageFilter.GaussianBlur(0.8))
    elif style == "skewed":  # photo taken at an angle on the dash
        w, h = img.size
        img = img.transform((w, h), Image.Transform.QUAD, (0, 0, -40, h, w + 40, h, w, 0), fillcolor=60)
        img = img.rotate(rng.uniform(-12, 12), expand=True, fillcolor=60)
    # Put it on a "dashboard" background like a phone photo, then compress as JPEG
    bg = Image.new("L", (img.width + 120, img.height + 120), rng.randint(40, 90))
    bg.paste(img, (60, 60))
    return bg.convert("RGB")


def receipts():
    S = ["clean", "faded", "crumpled", "dim", "skewed"]
    specs = [
        (fuel_slip, ("AB", "Northway Truck Stop", "2026-11-03", 412.380, 1.459), {}),
        (fuel_slip, ("AB", "Prairie Fuel Stop", "2026-11-05", 388.020, 1.479), {"def_l": 37.9}),
        (fuel_slip, ("SK", "Plainsview Travel Centre", "2026-11-07", 455.100, 1.529), {}),
        (fuel_slip, ("MB", "Red River Cardlock", "2026-11-08", 301.550, 1.549), {}),
        (fuel_slip, ("BC", "Rogers Pass Fuels", "2026-11-12", 350.000, 1.869), {}),
        (fuel_slip, ("ON", "Lakehead Diesel", "2026-11-14", 420.660, 1.649), {}),
        (fuel_slip, ("AB", "Westlock Co-op Cardlock", "2026-11-20", 198.400, 1.449), {"card": "CASH"}),
        (fuel_slip, ("SK", "Highway 1 Fuel & Food", "2026-11-22", 510.900, 1.519), {"def_l": 20.0}),
        (invoice, ("AB", "Strathcona Truck Repair", "2026-11-04", [("Brake chamber", 2, 89.50), ("Labour hr", 3, 145.0)], "repairs_maintenance"), {}),
        (invoice, ("AB", "Yellowhead Tire Ltd", "2026-11-09", [("295/75R22.5 drive tire", 4, 489.0), ("Mount & balance", 4, 35.0)], "tires"), {}),
        (invoice, ("SK", "Regina Fleet Parts", "2026-11-11", [("Air filter", 1, 112.40), ("Oil 15W40 pail", 2, 96.99)], "repairs_maintenance"), {}),
        (invoice, ("BC", "Kamloops Truck Wash", "2026-11-13", [("Tractor wash", 1, 85.0)], "repairs_maintenance"), {}),
        (invoice, ("AB", "Gateway Family Restaurant", "2026-11-15", [("Breakfast special", 1, 16.95), ("Coffee", 2, 2.75)], "meals"), {"card": "DEBIT ****3302"}),
        (invoice, ("MB", "Trans-Canada Motor Inn", "2026-11-16", [("Room, 1 night", 1, 119.0)], "lodging"), {}),
        (invoice, ("ON", "Kenora Truck & Trailer", "2026-11-18", [("Mud flap", 2, 64.0), ("Labour hr", 1, 160.0)], "repairs_maintenance"), {}),
        (invoice, ("AB", "Nisku DEF Supply", "2026-11-19", [("DEF 9.46L jug", 3, 24.99)], "def"), {}),
        (invoice, ("AB", "Leduc Truck Parking", "2026-11-21", [("Overnight parking", 2, 25.0)], "parking"), {}),
        (invoice, ("SK", "Swift Current Scale", "2026-11-23", [("Certified weigh", 1, 14.0)], "tolls_scales"), {}),
    ]
    out = []
    for i, (fn, args, kw) in enumerate(specs):
        lines, truth = fn(*args, **kw)
        for style in ([S[i % 5]] + (["clean"] if i % 5 and i < 6 else [])):
            out.append((lines, truth, style))
    out.append((*us_fuel("MT", "Big Sky Truck Plaza", "2026-11-25", 120.500, 4.159), "clean"))
    out.append((*us_fuel("ND", "Dakota Fuel Center", "2026-11-26", 98.250, 3.989), "crumpled"))
    cases = []
    for n, (lines, truth, style) in enumerate(out, 1):
        name = f"r{n:02d}_{style}.jpg"
        rough(draw(lines), style).save(MEDIA / name, quality=rng.choice([60, 72, 85]))
        cases.append({"id": f"r{n:02d}", "type": "photo", "file": f"media/{name}", "style": style, "expect": truth})
    return cases


def messages():
    R = lambda **k: {"kind": "receipt", **k}  # noqa: E731
    T = lambda **k: {"kind": "trip", **k}  # noqa: E731
    return [
        ("en", "Paid 380 for 2 steer tires in Saskatoon today", R(category="tires", amount=380, province="SK")),
        ("en", "Fuel at Nisku, 412 litres, 601.50 total", R(category="fuel", amount=601.5, province="AB", litres=412)),
        ("hinglish", "bhai aaj Red Deer ch 85 dollar da khana khaya", R(category="meals", amount=85, province="AB")),
        ("pa", "ਅੱਜ ਰੇਜਾਈਨਾ ਵਿੱਚ 220 ਡਾਲਰ ਦੀ ਰਿਪੇਅਰ ਕਰਵਾਈ", R(category="repairs_maintenance", amount=220, province="SK")),
        ("pa", "ਕੈਲਗਰੀ ਵਿੱਚ ਡੀਜ਼ਲ ਪਵਾਇਆ, 350 ਲੀਟਰ, 512 ਡਾਲਰ", R(category="fuel", amount=512, province="AB", litres=350)),
        ("hi", "विनिपेग में होटल का 129 डॉलर दिया", R(category="lodging", amount=129, province="MB")),
        ("hi", "आज केनोरा में 18 डॉलर पार्किंग", R(category="parking", amount=18, province="ON")),
        ("en", "Edmonton to Regina and back, 1,560 km", T(total_km=1560, provinces=["AB", "SK"])),
        ("pa", "ਐਡਮਿੰਟਨ ਤੋਂ ਵੈਨਕੂਵਰ, 1160 ਕਿਲੋਮੀਟਰ", T(total_km=1160, provinces=["AB", "BC"])),
        ("hinglish", "Calgary to Winnipeg gaya 1330 km", T(total_km=1330, provinces=["AB", "SK", "MB"])),
        ("en", "send my cab card", {"kind": "question"}),
        ("pa", "ਮੇਰਾ ਇੰਸ਼ੋਰੈਂਸ ਕਾਰਡ ਭੇਜੋ", {"kind": "question"}),
    ]


VOICES = [
    ("Rishi", "en", "Paid 145 dollars for a tire repair in Brandon", {"kind": "receipt", "category": "tires", "amount": 145, "province": "MB"}),
    ("Lekha", "hi", "रेड डियर में डीज़ल डलवाया, चार सौ लीटर, पाँच सौ अस्सी डॉलर", {"kind": "receipt", "category": "fuel", "amount": 580, "province": "AB", "litres": 400}),
    ("Lekha", "hi", "एडमंटन से सस्काटून गया, पाँच सौ बीस किलोमीटर", {"kind": "trip", "total_km": 520, "provinces": ["AB", "SK"]}),
]


def main():
    if MEDIA.exists():
        shutil.rmtree(MEDIA)
    MEDIA.mkdir(parents=True)
    cases = receipts()
    for i, (lang, text, exp) in enumerate(messages(), 1):
        cases.append({"id": f"t{i:02d}", "type": "text", "lang": lang, "text": text, "expect": exp})
    if shutil.which("say"):
        for i, (voice, lang, text, exp) in enumerate(VOICES, 1):
            f = MEDIA / f"v{i:02d}_{lang}.m4a"
            subprocess.run(["say", "-v", voice, "-o", str(f), "--file-format=m4af", text], check=True)
            cases.append({"id": f"v{i:02d}", "type": "voice", "lang": lang, "file": f"media/{f.name}", "spoken": text, "expect": exp})
    (ROOT / "cases.json").write_text(json.dumps(cases, indent=1, ensure_ascii=False))
    print(f"{len(cases)} cases in {ROOT}")


if __name__ == "__main__":
    main()
