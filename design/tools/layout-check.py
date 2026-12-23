# Fails when parts on the Components page overlap, inside a set or between sets. Takes the converted JSON.
import json, sys
n = json.load(open(sys.argv[1]))["nodes"]
def box(i):
    k = n[str(i)]
    x, y = k.get("transform", [1, 0, 0, 1, 0, 0])[4:6]
    return k.get("name"), x, y, x + k.get("width", 0), y + k.get("height", 0)
def overlaps(ids):
    b = [box(i) for i in ids]
    return [(p[0], q[0]) for a, p in enumerate(b) for q in b[a + 1:] if min(p[3], q[3]) - max(p[1], q[1]) > 0.5 and min(p[4], q[4]) - max(p[2], q[2]) > 0.5]
page = next(k for k in n.values() if k.get("type") == "page" and k.get("name") == "Components")
bad = [("page", a, b) for a, b in overlaps(page["children"])]
for i in page["children"]:
    k = n[str(i)]
    if k.get("type") != "componentSet":
        continue
    bad += [(k["name"], a, b) for a, b in overlaps(k["children"])]
    for c in k["children"]:
        name, x, y, r, btm = box(c)
        if x < -0.5 or y < -0.5 or r > k["width"] + 0.5 or btm > k["height"] + 0.5:
            bad.append((k["name"], name, "spills out of its set"))
from collections import Counter
for (where, a, b) in bad[:40]:
    print(f"{where}: {a} / {b}")
print("layout overlaps:", len(bad), dict(Counter(w for w, _, _ in bad)))
sys.exit(1 if bad else 0)
