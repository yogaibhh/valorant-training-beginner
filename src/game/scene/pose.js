// Small tools for moving bodies: springs, easing, joints and turning frames.
// A frame is { x, y, z, at }: three axes and a place.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { unit, cross } = AT.mesh;
  const { clamp } = AT.math;
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => add(a, b, -1);
  const mix = (a, b, k) => a + (b - a) * k;
  const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const chase = (rate, dt) => 1 - Math.exp(-rate * dt);

  // Pulls a value to its target. Under 1 damping it swings past and settles.
  class Spring {
    constructor(stiff, damping) {
      Object.assign(this, { x: 0, v: 0, stiff, drag: 2 * damping * Math.sqrt(stiff) });
    }

    step(target, dt) {
      const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
      for (let i = 0; i < n; i++) {
        this.v += ((target - this.x) * this.stiff - this.v * this.drag) * h;
        this.x += this.v * h;
      }
      return this.x;
    }

    push(v) {
      this.v += v;
    }
  }

  // Values along a timeline: [[time, value], ...], eased between the points.
  // A value is a number or a list of three.
  function track(keys, t) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t > keys[i][0]) continue;
      const [t0, a] = keys[i - 1], [t1, b] = keys[i], k = soft((t - t0) / (t1 - t0));
      return Array.isArray(a) ? mix3(a, b, k) : mix(a, b, k);
    }
    return keys[keys.length - 1][1];
  }

  // Where the elbow or knee goes between two ends, bent towards `pole`.
  // An end out of reach is pulled in, so bones never stretch.
  function joint(a, b, upper, lower, pole) {
    const gap = sub(b, a), far = Math.hypot(...gap) || 0.001, d = unit(gap);
    const reach = clamp(far, Math.abs(upper - lower) + 0.01, (upper + lower) * 0.999);
    const end = add(a, d, reach);
    const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
    const out = Math.sqrt(Math.max(0, upper * upper - along * along));
    const side = unit(add(pole, d, -dot(pole, d)));
    return { mid: add(add(a, d, along), side, out), end };
  }

  // Axes from an aim direction and a rough up, turned by `roll` around the aim.
  function aimed(dir, up, roll = 0) {
    const x = unit(dir), z0 = unit(cross(up, x)), y0 = cross(x, z0), c = Math.cos(roll), s = Math.sin(roll);
    return { x, y: add(y0.map((v) => v * c), z0, s), z: add(z0.map((v) => v * c), y0, -s) };
  }

  // Halfway between two frames.
  function between(a, b, k) {
    if (k <= 0) return a;
    if (k >= 1) return b;
    const x = unit(mix3(a.x, b.x, k)), y1 = mix3(a.y, b.y, k), y = unit(add(y1, x, -dot(y1, x)));
    return { x, y, z: cross(x, y), at: mix3(a.at, b.at, k) };
  }

  const within = (f, p) => add(add(add(f.at, f.x, p[0]), f.y, p[1]), f.z, p[2]);

  AT.pose = { add, sub, mix, mix3, dot, soft, chase, Spring, track, joint, aimed, between, within };
})(globalThis);
