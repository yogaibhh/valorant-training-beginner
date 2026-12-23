// Finds walking routes through a Level, for bots. Half-metre nodes, flooded
// once from a known open spot, then straightened so bots do not zigzag.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const CELL = 0.5;
  const BODY = 0.35;  // a little wider than the player, so bots do not scrape walls
  const EDGE = 0.15;  // room to keep from a drop, so a shortcut never clips the corner of a stair
  const STEP = 0.35;  // height difference a bot walks over
  const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const snap = (v) => Math.round(v / CELL);
  const key = (i, j) => i * 4096 + j;

  class Nav {
    constructor(level, start) {
      this.level = level;
      this.cell = CELL;
      this.nodes = new Map(); // key -> { i, j, y, links }
      const first = { i: snap(start.x), j: snap(start.z), y: 0, links: new Set() };
      this.nodes.set(key(first.i, first.j), first);
      const queue = [first];
      while (queue.length) {
        const n = queue.pop();
        for (const [di, dj] of WAYS.slice(0, 4)) {
          const i = n.i + di, j = n.j + dj, known = this.nodes.get(key(i, j));
          const y = this._walk(n.i * CELL, n.j * CELL, n.y, i * CELL, j * CELL, BODY);
          if (y === null || (known && Math.abs(known.y - y) > 0.01)) continue;
          const node = known || { i, j, y, links: new Set() };
          n.links.add(node);
          if (known) continue;
          this.nodes.set(key(i, j), node);
          queue.push(node);
        }
      }
    }

    // Goes from one point to another in small steps. Returns the height at the
    // end, or null if something is in the way or it is a drop. `edge` is how
    // much ground there has to be on both sides.
    _walk(x, z, y, toX, toZ, body, edge = 0) {
      const far = Math.hypot(toX - x, toZ - z), steps = Math.ceil(far / 0.25);
      const sideX = (edge * (toZ - z)) / far, sideZ = (-edge * (toX - x)) / far;
      const dx = (toX - x) / steps, dz = (toZ - z) / steps;
      for (let k = 0; k < steps; k++) {
        if (!this.level.canMove(x, z, x + dx, z + dz, y, body)) return null;
        x += dx;
        z += dz;
        const ground = this.level.groundAt(x, z, y);
        if (Math.abs(ground - y) > STEP) return null;
        y = ground;
        if (edge) for (const s of [-1, 1]) if (Math.abs(this.level.groundAt(x + s * sideX, z + s * sideZ, y) - y) > STEP) return null;
      }
      return y;
    }

    // y is the height of whoever asks. Without it, any height will do.
    nearest(x, z, y) {
      let best = null, gap = Infinity;
      for (let r = 0; r < 6 && (!best || r < 2); r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const n = this.nodes.get(key(snap(x) + di, snap(z) + dj));
        if (n && y !== undefined && Math.abs(n.y - y) > STEP) continue;
        const d = n ? Math.hypot(n.i * CELL - x, n.j * CELL - z) : Infinity;
        if (d < gap) [best, gap] = [n, d];
      }
      return best;
    }

    // Is there a straight, walkable line between two points?
    straight(x, z, y, toX, toZ) {
      return this._walk(x, z, y, toX, toZ, BODY - 0.05, EDGE) !== null;
    }

    neighbours(n) {
      const list = [...n.links].map((m) => [m, 1]);
      for (const [di, dj] of WAYS.slice(4)) {
        const a = this.nodes.get(key(n.i + di, n.j)), b = this.nodes.get(key(n.i, n.j + dj)), m = this.nodes.get(key(n.i + di, n.j + dj));
        if (m && n.links.has(a) && n.links.has(b) && a.links.has(m) && b.links.has(m)) list.push([m, 1.414]);
      }
      return list;
    }

    // Points to walk through, without the first one. Empty if there is no way.
    route(fromX, fromZ, toX, toZ, fromY) {
      const from = this.nearest(fromX, fromZ, fromY) || this.nearest(fromX, fromZ), to = this.nearest(toX, toZ);
      if (!from || !to) return [];
      const cost = new Map([[from, 0]]), came = new Map(), done = new Set();
      const open = [[0, from]];
      const guess = (n) => Math.hypot(n.i - to.i, n.j - to.j);
      while (open.length) {
        const [, n] = pop(open);
        if (n === to) break;
        if (done.has(n)) continue;
        done.add(n);
        for (const [m, step] of this.neighbours(n)) {
          const c = cost.get(n) + step;
          if (c >= (cost.has(m) ? cost.get(m) : Infinity)) continue;
          cost.set(m, c);
          came.set(m, n);
          push(open, [c + guess(m), m]);
        }
      }
      if (from !== to && !came.has(to)) return [];
      const nodes = [to];
      while (nodes[0] !== from) nodes.unshift(came.get(nodes[0]));
      return this._straighten(nodes).slice(1).map((n) => [n.i * CELL, n.j * CELL]);
    }

    _straighten(nodes) {
      const kept = [nodes[0]];
      for (let a = 0; a < nodes.length - 1;) {
        let b = a + 1;
        while (b + 1 < nodes.length && this._clear(nodes[a], nodes[b + 1])) b++;
        kept.push(nodes[b]);
        a = b;
      }
      return kept;
    }

    _clear(a, b) {
      return this._walk(a.i * CELL, a.j * CELL, a.y, b.i * CELL, b.j * CELL, BODY - 0.05, EDGE) !== null;
    }
  }

  // A small binary heap of [cost, node].
  function push(heap, item) {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  }
  function pop(heap) {
    const top = heap[0], last = heap.pop();
    if (!heap.length) return top;
    heap[0] = last;
    for (let i = 0; ;) {
      let low = i;
      for (const k of [2 * i + 1, 2 * i + 2]) if (k < heap.length && heap[k][0] < heap[low][0]) low = k;
      if (low === i) return top;
      [heap[low], heap[i]] = [heap[i], heap[low]];
      i = low;
    }
  }

  AT.Nav = Nav;
})(globalThis);
