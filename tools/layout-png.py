#!/usr/bin/env python3
"""PNG renders of the 0.24.16 layout evidence (from layouts.json
emitted by tools/layout-evidence.mjs — actual geometry.ts data).
Usage: python3 tools/layout-png.py [layoutsDir]"""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser(
    "~/workspace/your_files/dreamfall-0.24.16-layouts")
data = json.load(open(os.path.join(out, "layouts.json")))
COLORS = ["#ffc440", "#22d3ee", "#78ffaa", "#ff2d95", "#a855f7", "#ff2d5f"]

def font(size, bold=False):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold
              else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def render(ch, geo, width=760):
    b = geo["bounds"]; pad, header, footer = 46, 86, 54
    scale = (width - pad * 2) / (b["maxX"] - b["minX"])
    map_h = (b["maxZ"] - b["minZ"]) * scale
    height = int(header + map_h + footer)
    img = Image.new("RGB", (width, height), "#0b0618")
    d = ImageDraw.Draw(img, "RGBA")
    X = lambda x: pad + (x - b["minX"]) * scale
    Y = lambda z: header + (z - b["minZ"]) * scale  # north up
    d.text((pad, 12), f"CH {ch['chapter']} · {ch['title'].upper()} — {geo['shape']}",
           fill="#ffffff", font=font(20, True))
    m = ch["metrics"]
    d.text((pad, 40), f"bounds {m['boundsWidth']}x{m['boundsDepth']}m · route "
           f"{m['routeLength']:.0f}m · x-extent {m['routeXExtent']:.0f}m · "
           f"{m['flankCount']} flanks · {m['wallCount']} walls · "
           f"{m['bridgeCount']} bridges · north up",
           fill="#a5f3fc", font=font(12))
    d.rectangle([X(b["minX"]), Y(b["minZ"]), X(b["maxX"]), Y(b["maxZ"])],
                fill="#150b2e", outline="#e9d5ff", width=2)
    for zone in geo["zones"]:
        c = zone["color"]
        d.rectangle([X(zone["cx"]-zone["w"]/2), Y(zone["cz"]-zone["d"]/2),
                     X(zone["cx"]+zone["w"]/2), Y(zone["cz"]+zone["d"]/2)],
                    fill=c + "22", outline=c)
        d.text((X(zone["cx"]-zone["w"]/2)+5, Y(zone["cz"]-zone["d"]/2)+4),
               f"{zone['sec']} {zone['label']}", fill=c, font=font(11, True))
    for w in geo["walls"]:
        d.line([X(w["ax"]), Y(w["az"]), X(w["bx"]), Y(w["bz"])],
               fill="#e7e5e4", width=max(2, int(w["h"])))
    for br in geo["bridges"]:
        pts = [(X(p["x"]), Y(p["z"])) for p in br["points"]]
        d.line(pts, fill="#fb923c", width=max(3, int(br["width"]*scale*0.6)),
               joint="curve")
        mid = br["points"][len(br["points"])//2]
        lx = X(mid["x"]) + 6
        if lx > width - 190:
            lx = width - 190
        d.text((lx, Y(mid["z"])-6), f"{br['label']} y{mid['y']}",
               fill="#fdba74", font=font(10, True))
    for flank in geo["flanks"]:
        pts = [(X(p["x"]), Y(p["z"])) for p in flank["points"]]
        for i in range(1, len(pts)):
            a, c = pts[i-1], pts[i]
            length = math.hypot(c[0]-a[0], c[1]-a[1])
            steps = max(1, int(length // 10))
            for s in range(steps):
                if s % 2 == 0:
                    t0, t1 = s/steps, (s+1)/steps
                    d.line([a[0]+(c[0]-a[0])*t0, a[1]+(c[1]-a[1])*t0,
                            a[0]+(c[0]-a[0])*t1, a[1]+(c[1]-a[1])*t1],
                           fill="#22d3ee", width=3)
    pts = [(X(p["x"]), Y(p["z"])) for p in geo["route"]]
    d.line(pts, fill=COLORS[ch["chapter"]-1], width=5, joint="curve")
    for i, p in enumerate(geo["route"]):
        d.ellipse([X(p["x"])-3, Y(p["z"])-3, X(p["x"])+3, Y(p["z"])+3],
                  fill="#ffffff", outline="#111111")
        if i % 4 == 0:
            d.text((X(p["x"])+5, Y(p["z"])-4), str(i), fill="#ffffff",
                   font=font(9))
    for lm in geo["landmarks"]:
        x, y = X(lm["x"]), Y(lm["z"])
        d.polygon([(x, y-8), (x+5, y), (x, y+8), (x-5, y)],
                  fill="#ff2d95", outline="#ffffff")
        d.text((x+8, y+4), lm["label"], fill="#fbcfe8", font=font(10))
    d.text((pad, header + map_h + 14),
           "route (numbered) · dashed flank · orange bridge · white wall · "
           "diamond landmark · top-down, north up",
           fill="#e9d5ff", font=font(11))
    return img

imgs = []
for ch in data["chapters"]:
    geo = data["geometry"][str(ch["chapter"])]
    img = render(ch, geo)
    name = ch["file"].replace(".svg", ".png")
    img.save(os.path.join(out, name))
    imgs.append(img)
    print(name, img.size)

cell_w = max(i.width for i in imgs)
cell_h = max(i.height for i in imgs)
sheet = Image.new("RGB", (cell_w*2, cell_h*3), "#070312")
for i, img in enumerate(imgs):
    sheet.paste(img, ((i % 2)*cell_w, (i//2)*cell_h))
sheet.save(os.path.join(out, "contact-sheet.png"))
print("contact-sheet.png", sheet.size)
