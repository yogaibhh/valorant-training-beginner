// Draws what abilities leave behind, and the spike. Gets the renderer's own
// brushes, so this file only decides shapes, sizes and colours.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { at, frame } = AT.mesh;
  const G = AT.world.FLOOR;
  const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

  // brush: { gl, mesh, put, tint, fade, clear }
  function drawAbilities(brush, range) {
    const s = range.scene;
    if (!s) return;
    const { now } = s, X = (x) => x - range.eyeX, Z = (z) => z - range.eyeZ;
    if (s.spike) spike(brush, s.spike, X, Z, now);
    if (s.wall) wall(brush, s.wall, X, Z, now);
    for (const p of s.packs || []) pack(brush, p, X, Z, now);
    for (const t of s.thrown) {
      brush.tint([0.37, 0.89, 0.78], 1);
      brush.put(brush.mesh.orb, at(X(t.x), t.y + G, Z(t.z), 0.09));
    }
    brush.clear();
    for (const o of s.smokes) {
      const size = o.radius * ease((now - o.start) / 0.35) * (1 - ease(1 - (o.until - now) / 0.5) * 0.98);
      const spin = now * 0.12;
      brush.put(brush.mesh.smoke, frame([Math.cos(spin) * size, 0, Math.sin(spin) * size], [0, size, 0], [-Math.sin(spin) * size, 0, Math.cos(spin) * size], [X(o.x), o.y + G, Z(o.z)]));
    }
    glowing(brush, s, X, Z, now);
  }

  function spike({ mesh, put, tint, clear }, p, X, Z, now) {
    const x = X(p.x), z = Z(p.z), y = p.y + G;
    put(mesh.spikeBase, at(x, y, z));
    const beat = p.beepIn > 0 ? Math.max(0, 1 - (now * 1000 % 1000) / 1000) : 0;
    tint(p.defused > 0 ? [0.37, 0.89, 0.78] : [1, 0.62 + 0.3 * beat, 0.16], 1);
    put(mesh.glow, at(x, y + 0.52, z, 0.13, 0.2, 0.13));
    clear();
  }

  // Health and ammo: a turning green cross.
  function pack({ mesh, put, tint, clear }, p, X, Z, now) {
    if (p.until - now < 3 && Math.floor(now * 6) % 2) return; // blinks before it goes
    if (Math.hypot(X(p.x), Z(p.z)) < 1) return; // would fill the screen
    const x = X(p.x), z = Z(p.z), y = G + p.y + 0.5 + 0.06 * Math.sin(now * 3), c = Math.cos(now * 2), n = Math.sin(now * 2);
    tint([0.35, 0.95, 0.5], 1);
    for (const [wide, tall] of [[0.42, 0.14], [0.14, 0.42]]) put(mesh.glow, frame([c * wide, 0, n * wide], [0, tall, 0], [-n * 0.1, 0, c * 0.1], [x, y, z]));
    clear();
  }

  function wall({ mesh, put, tint, clear }, w, X, Z, now) {
    const { box: b } = w, up = ease((now - w.start) / 0.3);
    const x = X((b.x0 + b.x1) / 2), z = Z((b.z0 + b.z1) / 2), wide = b.x1 - b.x0, deep = b.z1 - b.z0, tall = (b.y1 - b.y0) * up;
    put(mesh.barricade, at(x, G + b.y0 + tall / 2, z, wide, tall, deep));
    put(mesh.trim, at(x, G + b.y0 + tall - 0.04, z, wide + 0.05, 0.08, deep + 0.05));
    const worn = 1 - w.hold / 4;
    tint([0.37 + 0.6 * worn, 0.89 - 0.6 * worn, 0.78 - 0.5 * worn], 1);
    put(mesh.glow, at(x, G + b.y0 + tall * 0.55, z, wide + 0.02, 0.05, deep + 0.02));
    clear();
  }

  // See-through things: flames and the scan ring.
  function glowing({ gl, mesh, put, tint, fade, clear }, s, X, Z, now) {
    if (!s.fires.length && !s.scans.length && !s.boom) return;
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    for (const f of s.fires) {
      const size = f.radius * ease((now - f.start) / 0.3), end = Math.min(1, (f.until - now) / 0.5);
      tint([1, 0.3, 0.05], 1);
      fade(0.5 * end);
      put(mesh.patch, at(X(f.x), f.y + G + 0.02, Z(f.z), size, 1, size));
      gl.disable(gl.CULL_FACE);
      fade(0.92 * end);
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4, r = Math.sqrt((i + 0.5) / 22) * size * 0.86, tall = 1.1 + 0.5 * Math.sin(i * 5.1), x = X(f.x) + Math.cos(a) * r, z = Z(f.z) + Math.sin(a) * r, turn = -Math.atan2(x, z);
        tint([now + i * 0.37, i, 0], 1);
        put(mesh.flame, frame([Math.cos(turn) * 1.1, 0, Math.sin(turn) * 1.1], [0, tall * size / f.radius, 0], [-Math.sin(turn) * 1.1, 0, Math.cos(turn) * 1.1], [x, f.y + G, z]));
      }
      gl.enable(gl.CULL_FACE);
    }
    for (const c of s.scans) {
      const t = 1 - (c.until - now) / 0.8;
      tint([0.37, 0.89, 0.78], 1);
      fade(0.3 * (1 - t));
      const r = c.radius * ease(t);
      put(mesh.bubble, at(X(c.x), c.y + G + 0.6, Z(c.z), r, r * 0.5, r));
    }
    if (s.boom && now - s.boom.at < 1.2) {
      gl.disable(gl.CULL_FACE); // it rolls over the player too
      const t = (now - s.boom.at) / 1.2;
      for (const [k, colour, alpha] of [[16, [1, 0.25, 0.06], 0.75], [10, [1, 0.5, 0.12], 0.85], [5, [1, 0.88, 0.55], 1]]) {
        tint(colour, 1);
        fade(alpha * (1 - t * t));
        const r = k * ease(t * 1.6);
        put(mesh.bubble, at(X(s.boom.x), G + 1, Z(s.boom.z), r, r * 0.8, r));
      }
      gl.enable(gl.CULL_FACE);
    }
    fade(1);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    clear();
  }

  // Shapes used above.
  const { Builder } = AT.mesh;
  function spikeBase() {
    const b = new Builder();
    b.paint("#1c2730", "metal").tower(0, 0, 0, 0.1, 0.26, 0.2, 8).tower(0, 0, 0.1, 0.42, 0.11, 0.15, 8);
    b.paint("#e9e2d2").tower(0, 0, 0.36, 0.42, 0.17, 0.17, 8).tower(0, 0, 0.62, 0.66, 0.12, 0.09, 8);
    b.paint("#d9822b", "metal");
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 2 * Math.PI + 0.4;
      b.limb([Math.cos(a) * 0.12, 0.3, Math.sin(a) * 0.12], [Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], 0.05, 0.05);
    }
    return b.data;
  }
  const smoke = () => new Builder().paint("#8ea3b4", "cloud").ball(0, 0, 0, 1, 1, 1).data;
  // One upright card that is turned to the player, the shader cuts the flame out of it.
  function flame() {
    const b = new Builder().paint("#ffffff", "flame"), up = [[0, 1, 0], [0, 1, 0], [0, 1, 0]];
    b.triangle([[-0.5, 0, 0], [0.5, 0, 0], [0.5, 1, 0]], up, [0, 0, 1]);
    b.triangle([[-0.5, 0, 0], [0.5, 1, 0], [-0.5, 1, 0]], up, [0, 0, 1]);
    return b.data;
  }
  function patch() {
    const b = new Builder().paint("#ffffff", "glow"), up = [[0, 1, 0], [0, 1, 0], [0, 1, 0]];
    for (let i = 0; i < 24; i++) {
      const p = (k) => [Math.cos((k / 24) * 2 * Math.PI), 0, Math.sin((k / 24) * 2 * Math.PI)];
      b.triangle([[0, 0, 0], p(i), p(i + 1)], up, [0, -1, 0]);
    }
    return b.data;
  }

  // A rounder ball than the small orb, for big waves.
  function bubble() {
    const b = new Builder().paint("#ffffff", "glow"), RINGS = 16, SIDES = 32;
    const p = (i, k) => {
      const a = (i / RINGS) * Math.PI, t = (k / SIDES) * 2 * Math.PI;
      return [Math.sin(a) * Math.cos(t), Math.cos(a), Math.sin(a) * Math.sin(t)];
    };
    const add = (...points) => b.triangle(points, points, [0, 0, 0]);
    for (let i = 0; i < RINGS; i++) for (let k = 0; k < SIDES; k++) {
      if (i) add(p(i, k), p(i, k + 1), p(i + 1, k));
      if (i < RINGS - 1) add(p(i, k + 1), p(i + 1, k + 1), p(i + 1, k));
    }
    return b.data;
  }

  Object.assign(AT.models, { spikeBase, bubble, smoke, flame, patch });
  AT.drawAbilities = drawAbilities;
})(globalThis);
