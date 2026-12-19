import json, math, sys, collections

SRC, OUT = sys.argv[1], sys.argv[2]

# 이정이 커지는 쪽 / 작아지는 쪽 방향 이름 (데이터의 기점·종점 지점명 기준)
DIRS = {
    "경부선": ("서울", "부산"), "서해안선": ("서울", "목포"), "영동선": ("강릉", "인천"),
    "중부내륙선": ("양평", "창원"), "중앙선": ("춘천", "부산"), "남해선": ("부산", "순천"),
    "호남선": ("천안", "순천"), "통영대전선": ("대전", "통영"), "광주대구선": ("대구", "광주"),
    "서울양양선": ("양양", "서울"), "청주영덕선": ("영덕", "청주"), "중부선": ("하남", "남이"),
    "평택제천선": ("제천", "평택"), "익산포항선": ("포항", "익산"), "순천완주선": ("완주", "순천"),
    "당진대전선": ("대전", "당진"), "세종포천선": ("포천", "세종"), "서천공주선": ("공주", "서천"),
    "호남지선": ("회덕", "논산"), "부산울산선": ("울산", "부산"), "중부내륙지선": ("대구", "현풍"),
    "제2경인선": ("안양", "인천"), "부산외곽선": ("기장", "창원"), "구리포천선": ("포천", "구리"),
    "제2중부선": ("하남", "이천"), "당진청주선": ("청주", "당진"), "무안광주선": ("광주", "무안"),
    "함양울산선": ("울산", "함양"), "남해2지선": ("부산", "김해"), "남해1지선": ("창원", "함안"),
    "고창담양선": ("담양", "고창"), "경인선": ("서울", "인천"), "울산선": ("울산", "언양"),
    "동해선": ("속초", "삼척"), "중앙지선": ("양산", "김해"),
}
ALIAS = {"함양울산선(창녕밀양)": "함양울산선"}
LOOPS = {"수도권제1순환선", "대구외곽순환선", "광주외곽순환선"}  # 순환선: 방향은 사용자가 고름


def geo(a, b):
    p = math.radians
    dl, dg = p(b[0] - a[0]), p(b[1] - a[1])
    x = math.sin(dl / 2) ** 2 + math.cos(p(a[0])) * math.cos(p(b[0])) * math.sin(dg / 2) ** 2
    return 12742 * math.asin(math.sqrt(x))


def ok(a, b):
    dm, dg = b[2] - a[2], geo(a, b)
    return dg <= dm * 1.5 + 0.8 and dg >= dm * 0.6 - 0.8


def chain(pts):
    # 앞뒤 지점과 거리가 맞는 가장 긴 연결만 남긴다 (이정·좌표 오류 제거)
    n = len(pts)
    best, prev = [1] * n, [-1] * n
    for j in range(n):
        for i in range(max(0, j - 12), j):
            if ok(pts[i], pts[j]) and best[i] + 1 > best[j]:
                best[j], prev[j] = best[i] + 1, i
    j = max(range(n), key=best.__getitem__)
    out = []
    while j >= 0:
        out.append(pts[j]); j = prev[j]
    return out[::-1]


raw = json.load(open(SRC))
by = collections.defaultdict(list)
anchors = collections.defaultdict(list)  # 이정 없는 노선도 노선 판별용 좌표는 쓴다
for c in raw:
    r = ALIAS.get(c["route"], c["route"])
    if not c.get("lat") or not c.get("lng"):
        continue
    if c["mile"] is None:
        anchors[r].append((round(c["lat"], 5), round(c["lng"], 5)))
    elif 0 <= c["mile"] < 600:
        by[r].append((c["lat"], c["lng"], float(c["mile"])))

routes = {}
for r, pts in by.items():
    g = collections.defaultdict(list)
    for p in pts:
        g[round(p[2], 1)].append(p)
    pts = sorted((sum(q[0] for q in v) / len(v), sum(q[1] for q in v) / len(v), k) for k, v in g.items())
    pts.sort(key=lambda p: p[2])
    if len(pts) < 3:
        continue
    kept = chain(pts)
    if len(kept) < 3:
        continue
    up, down = DIRS.get(r, (None, None))
    routes[r] = {"p": [[round(a, 5), round(b, 5), k] for a, b, k in kept],
                 "up": up, "down": down, "loop": r in LOOPS, "dropped": len(pts) - len(kept)}

extra = {r: v for r, v in anchors.items() if r not in routes and len(v) >= 2}
json.dump({"routes": routes, "anchors": extra}, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
for r, v in sorted(routes.items(), key=lambda x: -len(x[1]["p"])):
    print(f'{r}: {len(v["p"])}점 (제외 {v["dropped"]}) {v["up"]}/{v["down"]}')
print("이정 없는 노선(좌표만):", len(extra))
