# Copies each view out of a combined live capture into its own SVG. The capture is only read.
import sys, os, copy
import xml.etree.ElementTree as ET
ET.register_namespace("", "http://www.w3.org/2000/svg")
ET.register_namespace("xlink", "http://www.w3.org/1999/xlink")
NS = "{http://www.w3.org/2000/svg}"
root = ET.parse(sys.argv[1]).getroot()
os.makedirs(sys.argv[2], exist_ok=True)
# HEADER=only keeps the header strip (for the Header page); HEADER=cut takes the header out of a screen
HEADER = os.environ.get("HEADER")
VIEWS = ("phone-light", "phone-dark", "desktop-light", "desktop-dark")
for group in root.findall(NS + "g"):
    if HEADER == "only" and group.get("id") not in VIEWS:
        continue
    screen = group.find(NS + "g")
    box = next(e for e in screen if e.tag == NS + "rect" and e.get("data-el") in ("page", "backdrop"))
    tx, ty = [float(v) for v in screen.get("transform").split("(")[1].rstrip(")").split()]
    x, y, w, h = [float(box.get(k)) for k in ("x", "y", "width", "height")]
    if len(sys.argv) > 3 and box.get("data-el") == "page" and group.get("id").startswith("desktop"):
        x, w = float(sys.argv[3]), float(sys.argv[4])  # one side of the sidebar's edge
    if group.get("id") in ("phone-light", "phone-dark") and box.get("data-el") == "page":
        BAR = 57  # height of the bottom navigation in the capture
        if os.environ.get("ONLY_BAR"):
            y, h = y + h - BAR, BAR
        else:
            h -= BAR
    kept = copy.deepcopy(group)
    kept.attrib.pop("clip-path", None)
    if HEADER == "only":
        if group.get("id").startswith("phone"):
            h = 64  # the 56 header and its shadow
        else:
            y, h = y + 16, 96  # the 64 bar at 32, 16 around it
    elif HEADER == "cut" and group.get("id") in VIEWS:
        # cut 16 above the first thing under the header (the notice), so it starts where the proposal does; the header's
        # own height is not assumed, and its group goes too, since its shadow reaches below the cut
        under = next(e for e in kept.iter(NS + "g") if e.get("data-el") == "presence")
        cut = min(float(r.get("y")) for r in under.iter(NS + "rect") if float(r.get("width", 0)) > 300) - 16
        y, h = cut, y + h - cut
        for parent in list(kept.iter()):
            for child in [c for c in parent if c.get("data-el") == "topbar"]:
                parent.remove(child)
    out = ET.Element(NS + "svg", {"width": str(w), "height": str(h), "viewBox": f"{tx + x} {ty + y} {w} {h}"})
    for e in root:
        if e.tag in (NS + "style", NS + "defs"):
            out.append(e)
    out.append(kept)
    ET.ElementTree(out).write(os.path.join(sys.argv[2], group.get("id") + ".svg"), encoding="unicode")
