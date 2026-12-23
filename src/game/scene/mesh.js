// Builds triangle meshes out of simple solids, plus the few matrices we need.
// Vertex: position 3, normal 3, outward 3 (for outlines), colour 3, material 1.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const MATERIAL = { plain: 0, floor: 1, plaster: 2, wood: 3, metal: 4, glow: 5, panel: 6, paving: 7, ribbed: 8, cloud: 9, flame: 10 };
  const STRIDE = 13;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => {
    const l = Math.hypot(...a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);

  class Builder {
    constructor() {
      this.data = [];
      this.place(0, 0, 0, 0);
    }

    // Everything added next is turned by `yaw` around y, then moved.
    place(x, y, z, yaw) {
      const s = Math.sin(yaw || 0), c = Math.cos(yaw || 0);
      this.turn = (p) => [p[0] * c + p[2] * s, p[1], p[2] * c - p[0] * s];
      this.move = (p) => {
        const q = this.turn(p);
        return [q[0] + x, q[1] + y, q[2] + z];
      };
      return this;
    }

    paint(hex, material) {
      this.colour = rgb(hex);
      this.material = MATERIAL[material || "plain"];
      return this;
    }

    triangle(points, normals, centre) {
      const n = normals[0];
      const flip = dot(cross(sub(points[1], points[0]), sub(points[2], points[0])), n) > 0;
      for (const i of flip ? [0, 2, 1] : [0, 1, 2]) {
        this.data.push(...this.move(points[i]), ...this.turn(normals[i]), ...this.turn(unit(sub(points[i], centre))), ...this.colour, this.material);
      }
    }

    face(points, normal, centre) {
      for (let i = 1; i < points.length - 1; i++) this.triangle([points[0], points[i], points[i + 1]], [normal, normal, normal], centre);
    }

    box(x0, y0, z0, x1, y1, z1) {
      return this.prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1);
    }

    // A convex outline in x and y, pushed out along z.
    prism(outline, z0, z1) {
      const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length;
      const cy = outline.reduce((s, p) => s + p[1], 0) / outline.length;
      const c = [cx, cy, (z0 + z1) / 2];
      this.face(outline.map(([x, y]) => [x, y, z0]), [0, 0, -1], c);
      this.face(outline.map(([x, y]) => [x, y, z1]), [0, 0, 1], c);
      outline.forEach((a, i) => {
        const b = outline[(i + 1) % outline.length];
        let n = unit([b[1] - a[1], a[0] - b[0], 0]);
        if (n[0] * (a[0] - cx) + n[1] * (a[1] - cy) < 0) n = [-n[0], -n[1], 0];
        this.face([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], n, c);
      });
      return this;
    }

    // Same outline with cut edges on both sides, so the rims catch light.
    bevelled(outline, width, cut) {
      const range = (i) => [Math.min(...outline.map((p) => p[i])), Math.max(...outline.map((p) => p[i]))];
      const [x0, x1] = range(0), [y0, y1] = range(1);
      const c = [(x0 + x1) / 2, (y0 + y1) / 2, 0];
      const b = Math.min(cut, width * 0.3, (x1 - x0) * 0.22, (y1 - y0) * 0.22);
      const inner = outline.map(([x, y]) => [c[0] + (x - c[0]) * (1 - (2 * b) / (x1 - x0)), c[1] + (y - c[1]) * (1 - (2 * b) / (y1 - y0))]);
      const z = width / 2;
      for (const s of [-1, 1]) this.face(inner.map(([x, y]) => [x, y, s * z]), [0, 0, s], c);
      outline.forEach((p, i) => {
        const k = (i + 1) % outline.length, q = outline[k];
        let n = unit([q[1] - p[1], p[0] - q[0], 0]);
        if (n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) < 0) n = [-n[0], -n[1], 0];
        this.face([[...p, b - z], [...q, b - z], [...q, z - b], [...p, z - b]], n, c);
        for (const s of [-1, 1]) this.face([[...p, s * (z - b)], [...q, s * (z - b)], [...inner[k], s * z], [...inner[i], s * z]], unit([n[0], n[1], s]), c);
      });
      return this;
    }

    // Round tower between two heights; r1 of 0 makes a cone.
    tower(x, z, y0, y1, r0, r1, sides) {
      const at = (i, r, y) => [x + Math.cos((i / sides) * 2 * Math.PI) * r, y, z + Math.sin((i / sides) * 2 * Math.PI) * r];
      const c = [x, (y0 + y1) / 2, z];
      const slope = (r0 - r1) / (y1 - y0);
      for (let i = 0; i < sides; i++) {
        const n = (k) => unit([Math.cos((k / sides) * 2 * Math.PI), slope, Math.sin((k / sides) * 2 * Math.PI)]);
        this.triangle([at(i, r0, y0), at(i + 1, r0, y0), at(i + 1, r1, y1)], [n(i), n(i + 1), n(i + 1)], c);
        if (r1) {
          this.triangle([at(i, r0, y0), at(i + 1, r1, y1), at(i, r1, y1)], [n(i), n(i + 1), n(i)], c);
          this.triangle([[x, y1, z], at(i, r1, y1), at(i + 1, r1, y1)], [[0, 1, 0], [0, 1, 0], [0, 1, 0]], c);
        }
      }
      return this;
    }

    ball(x, y, z, rx, ry, rz) {
      const U = 20, V = 12, c = [x, y, z];
      const n = (u, v) => {
        const a = (u / U) * 2 * Math.PI, b = (v / V) * Math.PI;
        return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
      };
      const p = (d) => [x + d[0] * rx, y + d[1] * ry, z + d[2] * rz];
      for (let u = 0; u < U; u++) {
        for (let v = 0; v < V; v++) {
          const [a, b, d, e] = [n(u, v), n(u + 1, v), n(u + 1, v + 1), n(u, v + 1)];
          if (v) this.triangle([p(a), p(b), p(d)], [a, b, d], c);
          if (v < V - 1) this.triangle([p(a), p(d), p(e)], [a, d, e], c);
        }
      }
      return this;
    }

    // A straight limb between two points.
    limb(a, b, width, height) {
      const f = unit(sub(b, a));
      const s = unit(cross(Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], f));
      const u = cross(f, s);
      const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      const at = (p, i, j) => p.map((v, k) => v + s[k] * i * width / 2 + u[k] * j * height / 2);
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      this.face(ring.map(([i, j]) => at(a, i, j)), f.map((v) => -v), c);
      this.face(ring.map(([i, j]) => at(b, i, j)), f, c);
      ring.forEach(([i, j], k) => {
        const [m, n] = ring[(k + 1) % 4];
        this.face([at(a, i, j), at(a, m, n), at(b, m, n), at(b, i, j)], unit(s.map((v, q) => v * (i + m) + u[q] * (j + n))), c);
      });
      return this;
    }
  }

  // Column-major 4x4 matrices.
  function multiply(a, b) {
    const m = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      m[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return m;
  }
  const frame = (x, y, z, o) => new Float32Array([...x, 0, ...y, 0, ...z, 0, ...o, 1]);
  const at = (x, y, z, sx = 1, sy = sx, sz = sx) => frame([sx, 0, 0], [0, sy, 0], [0, 0, sz], [x, y, z]);

  AT.mesh = { Builder, STRIDE, multiply, frame, at, unit, cross, rgb };
})(globalThis);
