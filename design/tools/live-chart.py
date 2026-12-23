# Reads line charts' geometry out of a live capture, so a proposal draws the same marks in the same places.
import json, sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
def tag(e): return e.tag.split("}")[1]

def chart(svg):
    series = {e.get("data-series"): e for e in svg.iter() if e.get("data-series")}
    lines = lambda name: [p.get("d") for p in series[name] if tag(p) == "path" and p.get("fill") == "none"][0]
    ticks, rules = [], []
    for t in (e for e in svg.iter() if e.get("data-tick")):
        rule = next(c for c in t if tag(c) == "line")
        rules = [float(rule.get("x1")), float(rule.get("x2"))]
        label = next((c for c in t if tag(c) == "text"), None)
        ticks.append([float(t.get("data-y")), "".join(label.itertext()).strip() if label is not None else ""])
    in_ticks = {id(x) for t in svg.iter() if t.get("data-tick") for x in t.iter()}
    diamonds = []
    for p in series.get("checkpoints", []):
        if tag(p) == "path" and p.get("data-time"):
            n = p.get("d").split()
            d = [float(n[1]), float(n[2]) + 7]
            if d not in diamonds: diamonds.append(d)
    out = {
        "value": lines("value"),
        "rings": [[float(c.get("cx")), float(c.get("cy")), float(c.get("r"))] for c in series["value"] if tag(c) == "circle"],
        "diamonds": diamonds, "ticks": ticks, "left": rules[0], "right": rules[1],
        "xlabels": [[float(t.get("x").split()[0]), "".join(t.itertext()).strip()] for t in svg.iter() if tag(t) == "text" and id(t) not in in_ticks],
    }
    if "invested" in series:
        out["invested"] = lines("invested")
        out["investedEnd"] = [[float(c.get("cx")), float(c.get("cy"))] for c in series["invested"] if tag(c) == "circle"][0]
    return out

out = {}
for layout in ("phone", "desktop"):
    group = next(e for e in root if e.get("id") == layout + "-light")
    parent = {c: p for p in group.iter() for c in p}
    found = []
    for value in (e for e in group.iter() if e.get("data-series") == "value"):
        svg = value
        while not any(tag(x) == "g" and x.get("data-tick") for x in svg.iter()):
            svg = parent[svg]
        found.append(chart(svg))
    out[layout] = found
print(json.dumps(out))
