// Judges where to stand from real sight lines on a top-down map (metres).
// Nothing is hand-graded: every spot is scored by the same rules.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { clamp } = AT.math;
  const STEP = 0.5;
  const BODY = 0.35;

  // Distance along a ray to a rectangle [x, y, w, h], or Infinity.
  function rayToRect(px, py, dx, dy, [x, y, w, h]) {
    let near = -Infinity;
    let far = Infinity;
    for (const [p, d, lo, hi] of [[px, dx, x, x + w], [py, dy, y, y + h]]) {
      if (Math.abs(d) < 1e-9) {
        if (p <= lo || p >= hi) return Infinity;
      } else {
        const a = (lo - p) / d;
        const b = (hi - p) / d;
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
      }
    }
    return near < far && far > 0 ? Math.max(0, near) : Infinity;
  }

  function sees(map, a, b) {
    return map.walls.every((r) => rayToRect(a.x, a.y, b.x - a.x, b.y - a.y, r) >= 1);
  }

  function blocked(map, p) {
    if (p.x < BODY || p.y < BODY || p.x > map.width - BODY || p.y > map.height - BODY) return true;
    return map.walls.some(([x, y, w, h]) =>
      p.x > x - BODY && p.x < x + w + BODY && p.y > y - BODY && p.y < y + h + BODY);
  }

  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // How far to the nearest spot no enemy direction can see.
  function coverDistance(map, p) {
    for (let r = 0; r <= 6; r += STEP) {
      const turns = r ? 24 : 1;
      for (let i = 0; i < turns; i++) {
        const a = (i / turns) * 2 * Math.PI;
        const q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
        if (!blocked(map, q) && sees(map, p, q) && !map.enemies.some((e) => sees(map, q, e))) return r;
      }
    }
    return Infinity;
  }

  function evaluate(map, p) {
    const seen = map.enemies.filter((e) => sees(map, p, e));
    const cover = coverDistance(map, p);
    const nearest = Math.min(...map.enemies.map((e) => distance(p, e)));
    const spike = sees(map, p, map.spike);
    let score = [10, 50, 18][seen.length] || 0;
    if (seen.length) score += 28 * clamp((4.5 - cover) / 3.5, 0, 1);
    if (spike) score += seen.length ? 14 : 5;
    score += 8 * clamp((nearest - 3) / 5, 0, 1);
    return { point: p, seen, cover, nearest, spike, raw: score };
  }

  function best(map) {
    if (map.solution) return map.solution;
    let top = null;
    for (let x = STEP; x < map.width; x += STEP) {
      for (let y = STEP; y < map.height; y += STEP) {
        const p = { x, y };
        if (blocked(map, p)) continue;
        const r = evaluate(map, p);
        if (!top || r.raw > top.raw) top = r;
      }
    }
    return (map.solution = top);
  }

  function grade(map, p) {
    const result = evaluate(map, p);
    return Object.assign(result, { score: Math.min(100, Math.round((result.raw / best(map).raw) * 100)) });
  }

  // Outline of everything visible from p.
  function viewArea(map, p) {
    const bounds = [[-1, -1, map.width + 2, 1], [-1, map.height, map.width + 2, 1],
      [-1, -1, 1, map.height + 2], [map.width, -1, 1, map.height + 2]];
    const rects = map.walls.concat(bounds);
    return Array.from({ length: 540 }, (_, i) => {
      const a = (i / 540) * 2 * Math.PI;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const t = Math.min(...rects.map((r) => rayToRect(p.x, p.y, dx, dy, r)));
      return { x: p.x + dx * t, y: p.y + dy * t };
    });
  }

  function explain(map, r) {
    const notes = [];
    if (r.seen.length === 0) notes.push([false, "Kamu nggak ngawasin arah mana pun. Aman, tapi musuh bebas masuk."]);
    else if (r.seen.length === 1) notes.push([true, `Cuma kebuka ke ${r.seen[0].name}. Kamu bisa lawan satu arah dulu.`]);
    else notes.push([false, `Kebuka ke ${r.seen.map((e) => e.name).join(" dan ")} sekaligus. Kamu bisa ditembak dari ${r.seen.length} arah.`]);
    if (r.seen.length) {
      if (r.cover <= 1.5) notes.push([true, "Cover cuma selangkah. Habis nembak bisa langsung sembunyi."]);
      else if (r.cover <= 3) notes.push([false, `Cover masih ${String(r.cover).replace(".", ",")} meter. Mepet lagi ke tembok.`]);
      else notes.push([false, "Jauh dari cover. Kalau tembakan pertama meleset, kamu susah kabur."]);
    }
    notes.push(r.spike
      ? [true, map.planted ? "Spike kelihatan, jadi kamu tahu kalau ada yang defuse." : "Tempat plant kelihatan dari sini."]
      : [false, map.planted ? "Spike nggak kelihatan. Kamu cuma bisa ngandelin suara defuse." : "Tempat plant nggak kelihatan dari sini."]);
    if (r.nearest < 5) notes.push([false, "Terlalu dekat ke arah musuh datang. Kamu gampang kena serbu."]);
    return notes;
  }

  AT.positioning = { sees, blocked, evaluate, best, grade, viewArea, explain };
})(globalThis);
