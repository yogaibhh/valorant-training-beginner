// Turns map data into solid boxes, and answers what the game asks about them:
// what does a ray hit, can I step there, how high is the ground, where am I.
// World metres, y measured from the ground.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const STEP_UP = 0.35;  // ledges this low are walked onto
  const TALL = 1.75;     // the player's own height
  const FOOTING = 0.15;  // how far past an edge you still stand
  const FAR = 200;

  const box = (kind, x0, x1, y0, y1, z0, z1, extra) => Object.assign({ kind, x0, x1, y0, y1, z0, z1 }, extra);

  // Joins grid cells into as few rectangles as possible.
  function buildings({ grid, cell }) {
    const rows = grid.length, cols = grid[0].length;
    const used = grid.map((row) => [...row].map((c) => c !== "#"));
    const list = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (used[r][c]) continue;
      let w = 1, d = 1;
      while (c + w < cols && !used[r][c + w]) w++;
      while (r + d < rows && used[r + d].slice(c, c + w).every((u) => !u)) d++;
      for (let i = r; i < r + d; i++) used[i].fill(true, c, c + w);
      const h = 5 + ((r * 7 + c * 3) % 4) * 0.5;
      list.push(box("building", (c - cols / 2) * cell, (c + w - cols / 2) * cell, 0, h, (rows - r - d) * cell, (rows - r) * cell));
    }
    return list;
  }

  const prop = (p) => box(p.kind, p.x - p.w / 2, p.x + p.w / 2, p.y || 0, (p.y || 0) + p.h, p.z - p.d / 2, p.z + p.d / 2, { tone: p.tone });

  // Steps rise towards the north, unless they are marked `down`.
  const steps = (s) => Array.from({ length: s.steps }, (_, i) => {
    const deep = (s.z1 - s.z0) / s.steps, nth = s.down ? s.steps - i : i + 1;
    return box("step", s.x0, s.x1, 0, (s.h * nth) / s.steps, s.z0 + i * deep, s.z0 + (i + 1) * deep, { down: Boolean(s.down) });
  });

  class Level {
    constructor(data) {
      this.data = data;
      this.boxes = [...buildings(data), ...data.props.map(prop), ...data.stairs.flatMap(steps)];
      this.fixed = this.boxes;
      this.extra = [];
      this.width = data.grid[0].length * data.cell;
      this.depth = data.grid.length * data.cell;
    }

    // Solid things that come and go during a round.
    setExtra(boxes) {
      this.extra = boxes;
      this.boxes = boxes.length ? this.fixed.concat(boxes) : this.fixed;
    }

    // Walking routes for bots, worked out the first time they are needed.
    get nav() {
      if (!this._nav) {
        const extra = this.extra;
        this.setExtra([]);
        this._nav = new AT.Nav(this, this.data.attackers);
        this.setExtra(extra);
      }
      return this._nav;
    }

    isFloor(x, z) {
      const { grid, cell } = this.data;
      const row = grid[grid.length - 1 - Math.floor(z / cell)];
      return Boolean(row) && row[Math.floor((x + this.width / 2) / cell)] === ".";
    }

    // How far along a ray the first box is, in lengths of d.
    ray(o, d) {
      let best = FAR;
      for (const b of this.boxes) {
        let near = 0, far = best;
        for (const [at, go, low, high] of [[o.x, d.x, b.x0, b.x1], [o.z, d.z, b.z0, b.z1], [o.y, d.y, b.y0, b.y1]]) {
          if (Math.abs(go) < 1e-9) {
            if (at < low || at > high) near = Infinity;
            continue;
          }
          const a = (low - at) / go, c = (high - at) / go;
          near = Math.max(near, Math.min(a, c));
          far = Math.min(far, Math.max(a, c));
        }
        if (near < far && near > 0) best = near;
      }
      return best;
    }

    // May someone with their feet at this height move from one spot to the next?
    // Already touching a box is fine as long as the step does not go deeper into it.
    canMove(x, z, toX, toZ, feet, radius) {
      const depth = (b, px, pz) => Math.min(px - b.x0, b.x1 - px, pz - b.z0, b.z1 - pz) + radius;
      return !this.boxes.some((b) => b.y1 > feet + STEP_UP && b.y0 < feet + TALL && depth(b, toX, toZ) > 0 &&
        depth(b, toX, toZ) > Math.max(0, depth(b, x, z)) + 1e-9);
    }

    // Height of the ground under someone whose feet are here.
    groundAt(x, z, feet) {
      let top = 0;
      for (const b of this.boxes) {
        if (b.y1 > top && b.y1 <= feet + STEP_UP && x > b.x0 - FOOTING && x < b.x1 + FOOTING && z > b.z0 - FOOTING && z < b.z1 + FOOTING) top = b.y1;
      }
      return top;
    }

    callout(x, z) {
      const spot = this.data.callouts.find(([, x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
      return spot ? spot[0] : "";
    }
  }

  const levels = {};
  AT.Level = Level;
  AT.level = (id) => (levels[id] = levels[id] || new Level(AT.mapData[id]));
  AT.level.STEP_UP = STEP_UP;
})(globalThis);
