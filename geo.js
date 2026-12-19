// 현재 좌표를 가장 가까운 고속도로 선분에 투영해 노선과 이정(km)을 추정한다.
(function (root) {
  const RAD = Math.PI / 180;

  // 위경도를 기준점 주변의 평면(km)으로 바꾼다
  function toXY(lat, lng, lat0) {
    return [lng * RAD * 6371 * Math.cos(lat0 * RAD), lat * RAD * 6371];
  }

  function nearestOnLine(pts, lat, lng) {
    const [px, py] = toXY(lat, lng, lat);
    let best = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const [ax, ay] = toXY(a[0], a[1], lat);
      const [bx, by] = toXY(b[0], b[1], lat);
      const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
      const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (!best || d < best.d) best = { d, km: a[2] + t * (b[2] - a[2]) };
    }
    return best;
  }

  function nearestPoint(pts, lat, lng) {
    const [px, py] = toXY(lat, lng, lat);
    let d = Infinity;
    for (const p of pts) {
      const [x, y] = toXY(p[0], p[1], lat);
      d = Math.min(d, Math.hypot(px - x, py - y));
    }
    return d;
  }

  // 반환: 거리순 후보 [{route, km|null, d}], 가까운 노선만
  function locate(data, lat, lng, maxKm = 0.6) {
    const out = [];
    for (const [route, r] of Object.entries(data.routes)) {
      const n = nearestOnLine(r.p, lat, lng);
      if (n && n.d <= maxKm) out.push({ route, km: Math.round(n.km * 10) / 10, d: n.d });
    }
    // 이정이 없는 노선은 지점 좌표로만 판별 (선분 대신 점이라 허용 거리를 넓힌다)
    for (const [route, pts] of Object.entries(data.anchors)) {
      const d = nearestPoint(pts, lat, lng);
      if (d <= maxKm * 3) out.push({ route, km: null, d: d / 3 });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  root.Geo = { locate, nearestOnLine };
  if (typeof module !== "undefined") module.exports = root.Geo;
})(typeof window !== "undefined" ? window : globalThis);
