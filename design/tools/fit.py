# Finds labels that do not fit: text closer than 8px to the side of its control, or layers spilling out of a clipping box.
import json, sys
n = json.load(open(sys.argv[1]))["nodes"]
# a placed copy only stores what differs from its source: fill the rest in, or it cannot be measured
def resolve(k, seen=()):
    src = n.get(str(k.get("source")))
    if src and src["id"] not in seen:
        resolve(src, seen + (src["id"],))
        for key in ("width", "height", "corners", "fills", "strokes", "characters", "visible", "name", "children", "transform"):
            if key not in k and key in src:
                k[key] = src[key]
        t = src.get("type") or (src.get("kind") or {}).get("type")
        k.setdefault("type", "instance" if (k.get("kind") or {}).get("type") == "instance" else t)
for k in list(n.values()):
    resolve(k)
def chain(k):
    while k is not None:
        yield k
        k = n.get(str(k.get("parent")))
def visible_box(k):
    return any(p.get("visible", True) and p.get("color", {}).get("a", 1) > 0 for p in (k.get("fills") or [])) or bool(k.get("strokes"))
found = {}
for t in n.values():
    if t.get("type") != "text" or not t.get("characters", "").strip():
        continue
    path = list(chain(t))
    if any(p.get("name", "").startswith(("Live today", "Emphasis=")) for p in path):
        continue
    x = 0
    for p in path[1:]:
        x += path[path.index(p) - 1].get("transform", [1, 0, 0, 1, 0, 0])[4]
        if p.get("type") in ("frame", "component", "instance") and visible_box(p):
            if p.get("height", 0) <= 64:
                left, right = x, p.get("width", 0) - x - t.get("width", 0)
                if min(left, right) < 6 and t.get("width", 0) < p.get("width", 0):
                    key = (p.get("name", ""), t["characters"], round(p.get("width", 0)), round(left, 1), round(right, 1))
                    found[key] = found.get(key, 0) + 1
            break
for (box, label, w, l, r), count in sorted(found.items(), key=lambda i: min(i[0][3], i[0][4]))[:40]:
    print(f"{label!r} in {box} ({w}px): left {l}, right {r}  x{count}")
print("tight labels:", len(found))
# layers that stick out of the frame that holds them (auto layout squeezed past its width)
out = {}
for k in n.values():
    p = n.get(str(k.get("parent")))
    if not p or p.get("type") not in ("frame", "component", "instance") or "transform" not in k or "width" not in k or "width" not in p:
        continue
    if any(a.get("name", "").startswith("Live today") or a.get("name", "") in ("Panel", "Scroll") for a in chain(k)):
        continue
    x = k["transform"][4]
    y = k["transform"][5]
    over = max(-x, x + k["width"] - p.get("width", 0), y + k.get("height", 0) - p.get("height", 1e9))
    if over > 1:
        key = (p.get("name", ""), k.get("name", ""), round(over))
        out[key] = out.get(key, 0) + 1
for (box, child, over), count in sorted(out.items(), key=lambda i: -i[0][2])[:30]:
    print(f"{child!r} sticks {over}px out of {box!r}  x{count}")
print("overflowing layers:", len(out))

# neighbors in a row must line up: the same named text sits at the same height in each of them
def texts(k, y=0, out=None):
    out = {} if out is None else out
    for c in k.get("children", []):
        c = n[str(c)]
        if c.get("visible") is False:
            continue
        cy = y + c.get("transform", [1, 0, 0, 1, 0, 0])[5]
        if c.get("type") == "text":
            out.setdefault(c.get("name", ""), []).append(cy)
        texts(c, cy, out)
    return out
uneven = {}
for row in n.values():
    kids = [n[str(c)] for c in row.get("children", [])]
    if len(kids) < 2 or any(a.get("name", "").startswith(("Live today", "Component")) for a in chain(row)) or row.get("type") == "page":
        continue
    if len({round(k.get("transform", [0]*6)[5]) for k in kids}) != 1 or len({k.get("type") for k in kids}) != 1 or kids[0].get("type") not in ("instance", "frame"):
        continue
    found_ = [texts(k) for k in kids]
    for name in set.intersection(*(set(t) for t in found_)):
        ys = [t[name][-1] for t in found_]
        if max(ys) - min(ys) > 0.5:
            key = (row.get("name", ""), name, round(max(ys) - min(ys)))
            uneven[key] = uneven.get(key, 0) + 1
for (row, name, by), count in sorted(uneven.items(), key=lambda i: -i[0][2])[:30]:
    print(f"{name!r} differs by {by}px across {row!r}  x{count}")
print("uneven rows:", len(uneven))

# nested corners: where a rounded shape sits closer to its rounded parent than the parent's radius,
# its radius must be parent radius − gap (concentric); farther away, the two corners are unrelated
def radius(k):
    c = k.get("corners")
    r = c.get("radii") if isinstance(c, dict) else c
    if isinstance(r, list): r = max(r)
    if isinstance(r, dict): r = max(v for v in r.values() if isinstance(v, (int, float)))
    return min(r or 0, k.get("height", 0) / 2, k.get("width", 0) / 2)
nest = {}
for k in n.values():
    if k.get("type") not in ("frame", "instance", "component", "rectangle") or not visible_box(k):
        continue
    if any(a.get("name", "").startswith("Live today") for a in chain(k)):
        continue
    x, y, c = 0, 0, k
    while True:
        x += c.get("transform", [0]*6)[4]; y += c.get("transform", [0]*6)[5]
        c = n.get(str(c.get("parent")))
        if not c or (visible_box(c) and radius(c)) or c.get("type") in ("page", "group"):
            break
    if not c or not radius(c):
        continue
    gx = min(x, c["width"] - x - k["width"]); gy = min(y, c["height"] - y - k["height"])
    gap = max(gx, gy)  # a corner is only shared when both sides are close
    if gap >= radius(c) - 1.5:
        continue
    want = radius(c) - gap
    if abs(radius(k) - want) > 1.5:
        key = (c.get("name", ""), k.get("name", ""), round(radius(c)), round(gap), round(radius(k)), round(want))
        nest[key] = nest.get(key, 0) + 1
for (p, k, o, g, i, w), count in sorted(nest.items())[:60]:
    print(f"{k!r} in {p!r}: outer {o}, gap {g}, inner {i}, should be {w}  x{count}")
print("corner mismatches:", len(nest))
