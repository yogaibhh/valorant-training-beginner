// Moves a bot's body. The head stays exactly on its hitbox; hips, legs, arms
// and gun follow from how it walks, stops, fires, reloads, throws and falls.
// Drills only set a few fields on the bot: alert, blind, busy, and the
// counters shots, hits, throws and reloads.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { frame, unit, cross } = AT.mesh;
  const { FLOOR, headY } = AT.world;
  const { RAD, clamp } = AT.math;
  const { add, sub, mix, mix3, soft, chase, Spring, track, joint } = AT.pose;
  const THIGH = 0.44, SHIN = 0.42, UPPER = 0.27, LOWER = 0.25, ANKLE = 0.07;
  const NECK = 0.16, HIPS = 0.76;    // below the middle of the head
  const THROW = 0.55, FLASH = 0.05;
  const FALL = 0.62, GONE = 1.05;    // seconds on the way down, and until the body has faded
  const UP = [0, 1, 0];
  const near = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

  // Axes for a piece that faces `front` with its top at `up`.
  // x is mirrored on purpose: outlines count on it.
  function axes(up, front) {
    const y = unit(up), k = front[0] * y[0] + front[1] * y[1] + front[2] * y[2], z = unit(add(front, y, -k));
    return { x: cross(z, y), y, z };
  }

  function limb(name, a, b, front) {
    const along = sub(a, b), f = axes(along, front);
    return [name, frame(f.x, along, f.z, a)];
  }

  class Rig {
    constructor(bot) {
      Object.assign(this, { bot, clock: Math.random() * 9, vx: 0, vz: 0, stride: Math.random(), pace: 0, aim: 1, blind: 0, busy: 0, yaw: null, hipYaw: 0, thrown: 9, loading: 9, loadFor: 2, flash: 9, flashTurn: 0, feet: null, pieces: [] });
      this.count = { shots: bot.shots || 0, hits: bot.hits || 0, throws: bot.throws || 0, reloads: bot.reloads || 0 };
      this.kick = new Spring(380, 0.5);
      this.jerkBack = new Spring(170, 0.4);
      this.jerkTurn = new Spring(150, 0.4);
      this.leanX = new Spring(90, 0.6);
      this.leanZ = new Spring(90, 0.6);
    }

    // Has this happened since the last frame?
    _new(what) {
      const n = this.bot[what] || 0, fresh = n > this.count[what];
      this.count[what] = n;
      return fresh;
    }

    update(range, dt) {
      const { bot } = this;
      const x = bot.x + range.eyeX, z = bot.z + range.eyeZ, moved = this.at ? Math.hypot(x - this.at[0], z - this.at[1]) : 9;
      this.clock += dt;
      this._speed(x, z, moved, dt);
      const toYou = Math.atan2(-bot.x, -bot.z) / RAD, want = bot.looking === undefined ? toYou : bot.looking;
      this.yaw = this.yaw === null || moved > 1.5 ? want : this.yaw + near(this.yaw, want) * chase(15, dt);
      for (const k of ["thrown", "loading", "flash"]) this[k] += dt;
      if (this._new("shots")) {
        this.kick.push(1.5);
        this.flash = 0;
        this.flashTurn = Math.random() * 3;
      }
      if (this._new("hits")) {
        this.jerkBack.push(2.4);
        this.jerkTurn.push(Math.random() < 0.5 ? -5 : 5);
      }
      if (this._new("throws")) this.thrown = 0;
      if (this._new("reloads")) {
        this.loading = 0;
        this.loadFor = bot.reloadTime || 2;
      }
      this.kick.step(0, dt);
      this.jerkBack.step(0, dt);
      this.jerkTurn.step(0, dt);
      const ready = bot.alert !== false || this.flash < 0.5;
      this.aim += ((ready ? 1 : 0) - this.aim) * chase(ready ? 13 : 5, dt);
      this.blind += ((bot.blind ? 1 : 0) - this.blind) * chase(12, dt);
      this.busy += ((bot.busy ? 1 : 0) - this.busy) * chase(7, dt);
      // Look up or down at you, when it looks your way at all.
      const facing = Math.abs(near(this.yaw, toYou)) < 25;
      const pitch = facing ? clamp(Math.atan2(range.eyeY - headY(bot), Math.hypot(bot.x, bot.z)), -0.5, 0.5) : 0;
      this.pitch = this.pitch === undefined ? pitch : this.pitch + (pitch - this.pitch) * chase(10, dt);
      this._stand(dt);
      return this;
    }

    _speed(x, z, moved, dt) {
      const still = moved > 1.5 || dt <= 0, k = chase(16, dt);
      const vx = still ? 0 : (x - this.at[0]) / dt, vz = still ? 0 : (z - this.at[1]) / dt, ox = this.vx, oz = this.vz;
      if (moved > 1.5) this.feet = null;
      this.vx += (vx - this.vx) * k;
      this.vz += (vz - this.vz) * k;
      const h = Math.max(dt, 0.001), speed = Math.hypot(this.vx, this.vz);
      // Leans into the run, and back against it when it stops.
      const tilt = (v, a) => clamp(v * 0.017 + a * 0.0028, -0.13, 0.13);
      this.leanX.step(dt > 0 ? tilt(this.vx, (this.vx - ox) / h) : 0, dt);
      this.leanZ.step(dt > 0 ? tilt(this.vz, (this.vz - oz) / h) : 0, dt);
      this.pace += (Math.min(1, speed / 1.2) - this.pace) * chase(14, dt);
      this.half = clamp(0.15 + 0.045 * speed, 0.15, 0.36);     // half a step
      this.ground = clamp(0.62 - 0.055 * speed, 0.36, 0.62);   // share of a stride with the foot down
      if (!still) this.stride = (this.stride + (moved * this.ground) / (2 * this.half)) % 1;
      this.at = [x, z];
    }

    // Positions of all joints, measured from the middle of the head.
    _stand(dt) {
      const { bot, clock, pace } = this;
      const speed = Math.hypot(this.vx, this.vz), go = speed > 0.3 ? Math.atan2(this.vx, this.vz) / RAD : this.yaw;
      // Hips turn towards the way it runs. Running backwards they turn the other way.
      const off = near(this.yaw, go), back = Math.abs(off) > 100, turn = clamp(back ? near(180, off) : off, -55, 55) * pace;
      this.hipYaw += near(this.hipYaw, this.yaw + turn) * chase(12, dt);
      const dir = (deg) => [Math.sin(deg * RAD), 0, Math.cos(deg * RAD)];
      const front = dir(this.yaw), hipFront = dir(this.hipYaw), left = cross(hipFront, UP), way = dir(go);
      const breath = Math.sin(clock * 1.9) * 0.006 * (1 - pace), hunch = this.blind * 0.07 + this.busy * 0.09;
      const beat = this.stride * 2 * Math.PI;
      const jerk = this.jerkBack.x;
      const neck = add([this.leanX.x * 0.25, -NECK - 0.01 * this.blind, this.leanZ.x * 0.25], front, 0.012 - jerk * 0.35);
      const dip = 0.022 * pace * Math.cos(beat * 2) - 0.035 * pace * Math.min(1, speed / 4);
      const hips = add(add([-this.leanX.x, -HIPS + dip + breath, -this.leanZ.x], front, -0.02 - hunch), left, Math.sin(beat) * 0.018 * pace + Math.sin(clock * 0.8) * 0.008 * (1 - pace));

      // Feet
      const tall = bot.height, feet = [];
      for (const [i, side] of [[0, 1], [1, -1]]) {
        const u = (this.stride + (i ? 0.5 : 0)) % 1, down = u < this.ground;
        const k = down ? 1 - (2 * u) / this.ground : -1 + 2 * soft((u - this.ground) / (1 - this.ground));
        const rise = down ? 0 : Math.sin(((u - this.ground) / (1 - this.ground)) * Math.PI);
        const step = add([hips[0], 0, hips[2]].map((v, j) => v + left[j] * 0.075 * side), way, k * this.half);
        const rest = add(add([-this.leanX.x * 0.3, 0, -this.leanZ.x * 0.3], left, 0.125 * side), hipFront, side * 0.1 - 0.02);
        const at = mix3(rest, step, pace);
        at[1] = -tall + ANKLE + rise * pace * mix(0.07, 0.2, Math.min(1, speed / 5));
        const tip = pace * (down ? Math.max(0, -k) * 0.45 : 0.75 * Math.sin(Math.min(1, (u - this.ground) / (1 - this.ground) * 1.6) * Math.PI) - 0.2);
        const last = this.feet && this.feet[i];
        // Settles into its stance instead of snapping to it.
        const ease = dt ? mix(chase(16, dt), 1, pace) : 1;
        feet.push({ at: last ? mix3(last.at, at, ease) : at, tip: last ? mix(last.tip, tip, ease) : tip });
      }
      this.feet = feet;
      this._arms({ front, left: cross(front, UP), hipFront, neck, hips, breath, beat, speed });
    }

    _arms({ front, left, hipFront, neck, hips, breath, beat, speed }) {
      const { pace, aim, blind, busy } = this, kick = Math.max(-0.02, this.kick.x), low = (1 - aim) * (1 - busy);
      const spine = unit(sub(neck, hips)), twist = this.jerkTurn.x * 0.16 + Math.sin(beat) * 0.1 * pace * low - 0.3 * aim * (1 - blind);
      const c = Math.cos(twist), s = Math.sin(twist), chestFront = add(front.map((v) => v * c), left, s);
      const chest = axes(spine, chestFront);
      const body = (a, b, d) => add(add(add(neck, chest.x, a), chest.y, b), chest.z, d);
      const place = (a, b, d) => add(add(add(neck, left, a), UP, b), front, d);
      const shoulders = { left: body(0.185, -0.075, 0), right: body(-0.185, -0.075, 0) };

      // Gun: at the shoulder when it expects you, low across the body otherwise.
      const swing = Math.sin(beat) * pace;
      const t = this.loading < this.loadFor ? this.loading / this.loadFor : 1, load = t < 1 ? track([[0, 0], [0.1, 1], [0.85, 1], [1, 0]], t) : 0;
      const lowered = Math.min(1, low + busy + blind * 0.8), hold = mix3([-0.085, -0.155 + breath, 0.24], [-0.09 + swing * 0.03, -0.27 + Math.abs(swing) * 0.02, 0.2], lowered);
      const at = add(add(place(...hold), front, -kick * 0.9 - 0.03 * load), UP, kick * 0.12);
      const pitch = (this.pitch || 0) * aim + kick * 1.5 + 0.3 * load - 0.5 * lowered, yaw = 0.75 * low + 0.2 * lowered + swing * 0.1 * lowered + this.jerkTurn.x * 0.1;
      const dir = add(add(front.map((v) => v * Math.cos(yaw) * Math.cos(pitch)), left, Math.sin(yaw) * Math.cos(pitch)), UP, Math.sin(pitch));
      const up = unit(add(UP, left, 0.4 * load));
      const gz = unit(cross(up, dir)), gy = cross(dir, gz), gun = { x: dir, y: gy, z: gz, at };
      const onGun = (p) => AT.pose.within(gun, p);

      const id = this.bot.gun || "vandal", shape = AT.guns.SHAPES[id];
      const rightHand = onGun([-0.045 + (shape.grip || 0) / 100, -0.05, 0.01]);
      let reach = Math.max(shape.hold, 3) / 100;
      const under = AT.guns.underside(shape, Math.max(shape.hold, 3)) / 100;
      while (reach > 0.05 && Math.hypot(...sub(onGun([reach, under, 0]), shoulders.left)) > (UPPER + LOWER) * 0.97) reach -= 0.02;
      let leftHand = onGun([reach, under - 0.015, 0]);
      const guard = leftHand;
      if (load) leftHand = add(leftHand, sub(track([[0, guard], [0.15, onGun([0.12, -0.12, 0])], [0.35, place(0.14, -0.52, 0.12)], [0.42, place(0.14, -0.52, 0.12)], [0.6, onGun([0.12, -0.12, 0])], [0.72, onGun([-0.04, 0.1, 0])], [0.8, onGun([-0.12, 0.1, 0])], [1, guard]], t), guard));
      if (this.thrown < THROW) leftHand = track([[0, guard], [0.09, place(0.3, 0.16, -0.12)], [0.14, place(0.3, 0.2, -0.1)], [0.24, place(0.08, 0.1, 0.46)], [0.36, place(-0.02, -0.25, 0.4)], [THROW, guard]], this.thrown);
      leftHand = mix3(leftHand, place(0.05, 0.13, 0.19), soft(blind));
      leftHand = mix3(leftHand, place(0.1 + 0.03 * Math.sin(this.clock * 9), -0.42 + 0.025 * Math.sin(this.clock * 14), 0.36), soft(busy));

      this.parts = { neck, hips, chest, hipFront, front, left, shoulders, hands: { left: leftHand, right: rightHand }, gun, id, nod: this.jerkBack.x * -1.2 + 0.12 * busy + 0.25 * blind + 0.05 * Math.min(1, speed / 5), pitch: (this.pitch || 0) * 0.7 };
    }

    // [piece, matrix] for everything, with the middle of the head at x, y, z.
    // Kept for the frame, because the scene draws every bot several times.
    settle(x, y, z) {
      const origin = [x, y, z];
      this.pieces = build(this.parts, this.feet, origin);
      this.flashAt = this.flash < FLASH ? tip(this.parts, origin) : null;
      return this.pieces;
    }

    // The body it leaves behind. push: which way it goes down, flat.
    corpse(push) {
      return new Corpse(this.parts, this.feet, this.bot.height, push, [this.vx, 0, this.vz]);
    }
  }

  function tip({ gun, id }, origin) {
    const m = AT.guns.muzzle(AT.guns.SHAPES[id]);
    return { ...gun, at: add(origin, AT.pose.within(gun, [m.x / 100, m.y / 100, 0])) };
  }

  function build(p, feet, origin) {
    const put = (v) => add(origin, v), out = [];
    const { chest, hips, neck, hipFront, front, left, shoulders, hands, gun } = p;
    const nod = p.pitch - p.nod, look = add(front.map((v) => v * Math.cos(nod)), p.crown || UP, Math.sin(nod));
    // The head turns around its own middle, so the hitbox stays right.
    const z = unit(look), y = unit(cross(cross(z, p.crown || UP), z));
    out.push(["head", frame(cross(z, y), y, z, put(p.skull || [0, 0, 0]))]);
    out.push(["chest", frame(chest.x, chest.y, chest.z, put(neck))]);
    const pelvis = axes(add(sub(neck, hips), UP, p.crown ? 0 : 0.5), hipFront);
    out.push(["hips", frame(pelvis.x, pelvis.y, pelvis.z, put(hips))]);
    [1, -1].forEach((side, i) => {
      const socket = add(add(hips, pelvis.x, 0.08 * side), pelvis.y, -0.03), foot = feet[i];
      const knee = joint(socket, foot.at, THIGH, SHIN, add(add(hipFront, left, 0.16 * side), UP, 0.05));
      out.push(limb("thigh", put(socket), put(knee.mid), hipFront), limb("shin", put(knee.mid), put(knee.end), hipFront));
      const c = Math.cos(foot.tip), s = Math.sin(foot.tip), toe = add(hipFront.map((v) => v * c), UP, -s), f = axes(add(UP.map((v) => v * c), hipFront, s), toe);
      out.push(["foot", frame(f.x, f.y, f.z, put(knee.end))]);
      const name = i ? "right" : "left";
      const elbow = joint(shoulders[name], hands[name], UPPER, LOWER, add(add(UP.map((v) => -v), left, 0.55 * side), front, -0.25));
      out.push(limb("upperArm", put(shoulders[name]), put(elbow.mid), front), limb("foreArm", put(elbow.mid), put(elbow.end), front));
    });
    out.push(["gun", frame(gun.x, gun.y, gun.z, put(gun.at)), p.id]);
    return out;
  }

  // Knees give way, the body tips over along `push`, the gun drops on its own.
  class Corpse {
    constructor(parts, feet, height, push, speed) {
      Object.assign(this, { parts, feet, height, push: unit(push), drift: speed.map((v) => v * 0.12), spin: Math.random() < 0.5 ? -1 : 1 });
    }

    // Seconds since it went down. Returns null once it has faded.
    at(age, origin) {
      if (age >= GONE) return null;
      const { parts: p, push, height, spin } = this, k = clamp(age / FALL, 0, 1), sink = k * k * (1.6 - 0.6 * k), over = soft(clamp((age - 0.05) / (FALL - 0.05), 0, 1));
      const ground = -height, slide = add(push.map((v) => v * 0.42 * over), this.drift, soft(k));
      const hips = add(p.hips, slide);
      hips[1] = mix(p.hips[1], ground + 0.13, sink);
      const tilt = over * 1.45, spine = add(push.map((v) => v * Math.sin(tilt)), UP, Math.cos(tilt)), was = unit(sub(p.neck, p.hips));
      const lean = unit(mix3(was, spine, soft(age / 0.2))), neck = add(hips, lean, HIPS - NECK);
      neck[1] = Math.max(neck[1], ground + 0.12);
      const side = cross(push, UP), roll = add(p.front, side, spin * 0.5 * over);
      const skull = add(neck, unit(add(lean, push, 0.35 * Math.sin(k * Math.PI))), NECK);
      skull[1] = Math.max(skull[1], ground + 0.13);
      const upright = unit(sub(neck, hips)), chest = axes(upright, Math.abs(upright[0] * roll[0] + upright[2] * roll[2]) > 0.96 ? add(roll, UP, 0.6 * -Math.sign(push[0] * p.front[0] + push[2] * p.front[2] || 1)) : roll);
      const body = (a, b, d) => add(add(add(neck, chest.x, a), chest.y, b), chest.z, d);
      const shoulders = { left: body(0.185, -0.075, 0), right: body(-0.185, -0.075, 0) };
      const flop = (i, s) => {
        const loose = add(add(shoulders[i], side, -s * 0.34), push, 0.12);
        loose[1] = Math.max(ground + 0.05, shoulders[i][1] - 0.32 * (1 - over) - 0.1);
        return mix3(add(p.hands[i], slide), loose, soft(age / 0.3));
      };
      const feet = this.feet.map((f, i) => {
        const at = add(add(f.at, push, -0.1 * over), side, (i ? 1 : -1) * 0.05 * over);
        at[1] = mix(f.at[1], ground + ANKLE, soft(age / 0.2));
        return { at, tip: mix(f.tip, 0.5, over) };
      });
      const drop = Math.min(1, age / 0.42), gunAt = add(add(p.gun.at, push, 0.3 * drop), side, spin * 0.25 * drop);
      gunAt[1] = mix(p.gun.at[1], ground + 0.05, drop * drop);
      const flat = unit([p.gun.x[0], p.gun.x[1] * (1 - drop) - 0.02, p.gun.x[2]]), gz = unit(cross(mix3(p.gun.y, unit(add(side.map((v) => v * spin), UP, 0.12)), drop), flat));
      const pieces = build({ ...p, neck, hips, chest, shoulders, skull, crown: unit(sub(skull, neck)), nod: 0, pitch: 0, front: chest.z, hands: { left: flop("left", -1), right: flop("right", 1) }, gun: { x: flat, y: cross(flat, gz), z: gz, at: gunAt } }, feet, origin);
      return { pieces, fade: 1 - soft((age - FALL - 0.12) / (GONE - FALL - 0.12)), flash: 1 - soft(age / 0.16) };
    }
  }

  // Every bot has one rig for as long as it exists.
  const rigs = new WeakMap();
  function rigOf(bot) {
    if (!rigs.has(bot)) rigs.set(bot, new Rig(bot));
    return rigs.get(bot);
  }

  AT.rig = { Rig, Corpse, rigOf, GONE, FLOOR };
})(globalThis);
