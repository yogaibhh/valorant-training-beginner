// Your hands and the gun in them: running, turning, landing, recoil, reloads,
// working the action and throwing. Camera space: x right, y up, z ahead, metres.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { unit, cross } = AT.mesh;
  const { clamp } = AT.math;
  const { add, sub, mix, soft, chase, Spring, track, joint, aimed, between, within } = AT.pose;
  const HIP = [0.17, -0.2, 0.42];
  const PISTOL_HIP = [0.12, -0.155, 0.5]; // held out in front
  const RUN = 5.4;
  const SHOULDER = { right: [0.27, -0.44, -0.06], left: [-0.17, -0.46, 0.2] };
  const ARM = { upper: 0.34, lower: 0.31 };
  const EQUIP = 0.42;
  const DRAWN = 0.1;   // seconds a throw is held back before it leaves the hand

  // Kick per shot: back, up, sideways, roll. Heavy guns swing longer.
  const KICK = {
    Sidearm: [0.9, 6.2, 1.2, 2], SMG: [0.7, 1.5, 0.8, 1.6], Rifle: [1.05, 2, 0.9, 2], Heavy: [0.95, 1.4, 0.9, 1.8],
    Shotgun: [2.1, 7, 1.4, 4], Sniper: [2.6, 7.4, 1.5, 4.4],
  };
  const GLOW = { smoke: [0.37, 0.89, 0.78], scan: [0.3, 0.75, 1], flash: [0.8, 0.9, 1], fire: [1, 0.45, 0.12], heal: [0.3, 1, 0.5], wall: [0.37, 0.89, 0.78] };

  // Left hand while using an ability: [seconds, place], and which way it points.
  const THROW = {
    seconds: 0.62, turn: [[0, 0.5], [0.09, 1.5], [0.2, 0.05], [0.34, -0.75], [0.62, -0.4]], away: [[0, 0], [0.06, 1], [0.36, 1], [0.6, 0]],
    path: [[0, [-0.12, -0.22, 0.4]], [0.08, [-0.23, -0.02, 0.36]], [0.12, [-0.24, 0, 0.35]], [0.2, [-0.05, 0.03, 0.66]], [0.34, [0.02, -0.18, 0.58]], [0.62, [0, -0.3, 0.5]]],
  };
  const ACTS = {
    smoke: THROW, fire: THROW, scan: THROW, flash: THROW,
    dash: { seconds: 0.42, turn: [[0, 0], [0.42, -0.6]], away: [[0, 0], [0.07, 1], [0.22, 1], [0.42, 0]], path: [[0, [-0.1, -0.2, 0.5]], [0.1, [-0.27, -0.2, 0.34]], [0.42, [-0.22, -0.3, 0.4]]] },
    heal: { seconds: 0.95, palm: true, turn: [[0, 0.3], [0.95, 0.3]], away: [[0, 0], [0.16, 1], [0.7, 1], [0.95, 0]], path: [[0, [-0.16, -0.32, 0.4]], [0.2, [-0.11, -0.15, 0.48]], [0.6, [-0.11, -0.13, 0.48]], [0.95, [-0.14, -0.34, 0.4]]] },
    wall: { seconds: 0.62, palm: true, turn: [[0, 0.1], [0.24, 1.15], [0.62, 0.4]], away: [[0, 0], [0.1, 1], [0.38, 1], [0.62, 0]], path: [[0, [-0.14, -0.34, 0.5]], [0.12, [-0.14, -0.28, 0.56]], [0.28, [-0.11, -0.03, 0.62]], [0.62, [-0.14, -0.34, 0.5]]] },
  };

  class ViewModel {
    constructor() {
      Object.assign(this, { id: null, clock: 0, time: { shot: 9, equip: 9, act: 9, air: 0 }, aim: 0, steps: 0, pace: 0, side: 0, low: 0, tuck: 0, flashAge: 9, flashTurn: 0, act: null, jolts: 0, casings: [], loading: 0 });
      this.back = new Spring(420, 0.62);  // towards the shoulder
      this.lift = new Spring(300, 0.42);  // muzzle up
      this.turn = new Spring(260, 0.5);   // muzzle sideways
      this.roll = new Spring(230, 0.45);
      this.swayX = new Spring(150, 0.6);  // lags behind the mouse
      this.swayY = new Spring(150, 0.6);
      this.drop = new Spring(190, 0.42);  // weight: jumps, landings, stairs
      this.lean = new Spring(120, 0.55);  // into a sidestep
    }

    shot(category) {
      const [back, lift, turn, roll] = KICK[category] || KICK.Rifle;
      const way = Math.random() < 0.5 ? -1 : 1, some = () => 0.6 + 0.6 * Math.random();
      this.back.push(back * some());
      this.lift.push(lift * some());
      this.turn.push(turn * way * some());
      this.roll.push(roll * way * some());
      this.time.shot = this.flashAge = 0;
      this.flashTurn = Math.random() * 3;
      this.spent = true;
    }

    update(range, gun, dt) {
      const { time } = this;
      for (const k of ["shot", "equip", "act"]) time[k] += dt;
      this.clock += dt;
      this.flashAge += dt;
      if (gun.id !== this.id) {
        this.id = gun.id;
        this.shape = AT.guns.SHAPES[gun.id];
        this.weapon = AT.recoil.find(gun.id);
        time.equip = 0;
        this.spent = false;
      }
      if (range.act && range.act !== this.act) time.act = 0;
      this.act = range.act || null;
      this._follow(range, dt);
      this.aim += ((gun.scoped ? 1 : 0) - this.aim) * chase(22, dt);
      this.tuck += ((range.busy ? 1 : 0) - this.tuck) * chase(9, dt);
      // Reload progress comes from the drill, or is counted here.
      if (!gun.reloading) this.loading = 0;
      else this.loading = gun.reload === undefined ? Math.min(1, this.loading + dt / this.weapon.reload) : gun.reload;
      this._jolt();
      this._casings(dt);
    }

    // Turning, walking and falling, read from how the camera moves.
    _follow(range, dt) {
      const p = this.last || range, h = Math.max(dt, 0.001), cap = (v, most) => clamp(v, -most, most);
      const dx = range.eyeX - p.eyeX, dz = range.eyeZ - p.eyeZ, jumped = Math.hypot(dx, dz) > 1.5;
      const a = (range.yaw * Math.PI) / 180, still = jumped || dt <= 0;
      const right = still ? 0 : (dx * Math.cos(a) - dz * Math.sin(a)) / h, ahead = still ? 0 : (dx * Math.sin(a) + dz * Math.cos(a)) / h;
      const rise = still ? 0 : cap((range.eyeY - p.eyeY) / h, 6);
      const speed = Math.min(8, Math.hypot(right, ahead));
      this.pace += ((range.airborne ? 0 : Math.min(1.15, speed / RUN)) - this.pace) * chase(11, dt);
      this.steps += speed * dt * 1.72;
      // Between fights a run carries the gun lower and across the body.
      const free = this.time.shot > 0.6 && !range.airborne && ahead > RUN * 0.6;
      this.low += ((free ? 1 : 0) - this.low) * chase(free ? 4 : 14, dt);
      this.swayX.step(still ? 0 : cap((range.yaw - p.yaw) / h, 420) * 0.0055, dt);
      this.swayY.step(still ? 0 : cap((range.pitch - p.pitch) / h, 420) * 0.0055, dt);
      this.lean.step(cap(right / RUN, 1.2), dt);
      this.drop.step(rise * 0.09, dt);
      if (range.airborne) this.time.air += dt;
      else {
        if (this.time.air > 0.12) this.drop.push(Math.min(1, this.time.air * 2) * 13); // feet down
        this.time.air = 0;
      }
      this.last = { eyeX: range.eyeX, eyeY: range.eyeY, eyeZ: range.eyeZ, yaw: range.yaw, pitch: range.pitch };
    }

    // Small knocks when a magazine or the action hits home.
    _jolt() {
      const { shape, loading, time } = this;
      const beats = !loading ? [] : shape.load === "shells" ? [0.2, 0.42, 0.64, 0.9] : shape.load === "cylinder" ? [0.2, 0.56, 0.76] : [0.17, 0.57, 0.81];
      const done = beats.filter((b) => loading >= b).length;
      if (done > this.jolts) {
        this.lift.push(1.7);
        this.back.push(0.25);
        this.roll.push(-1.1);
      }
      this.jolts = done;
      // Empty shells fly at once, or when the hands work the action.
      const wait = { pump: 0.24, bolt: 0.4, lever: 0.2 }[shape.cycle] || 0;
      if (this.spent && time.shot >= wait) {
        this.spent = false;
        if (shape.load !== "cylinder" && this.aim < 0.5) this._eject();
      }
    }

    _eject() {
      const g = this.gun, r = () => Math.random() - 0.5;
      if (!g) return;
      this.casings.push({ age: 0, at: within(g, [0.05, 0.075, 0.02]), v: [0.75 + r() * 0.4, 0.95 + r() * 0.4, -0.1 + r() * 0.3], spin: r() * 30, tilt: r() * 3, long: this.weapon.category === "Shotgun" ? 0.026 : this.weapon.category === "Sidearm" || this.weapon.category === "SMG" ? 0.01 : 0.017 });
      this.casings = this.casings.slice(-10);
    }

    _casings(dt) {
      for (const c of this.casings) {
        c.age += dt;
        c.v[1] -= 6.5 * dt;
        c.at = add(c.at, c.v, dt);
        c.tilt += c.spin * dt;
      }
      this.casings = this.casings.filter((c) => c.age < 0.55);
    }

    // Everything to draw this frame: { gun, slide, mag, pump, right, left, glow }.
    pose() {
      const gun = (this.gun = this._gun());
      const left = this._left(gun), right = this._right(gun);
      const offset = (v) => ({ ...gun, at: within(gun, v) });
      const { shot } = this.time, kickback = shot < 0.09 ? Math.sin((shot / 0.09) * Math.PI) : 0;
      return {
        gun, slide: offset([-0.036 * kickback, 0, 0]), pump: offset(this.worked), mag: left.mag, right, left, casings: this.casings,
        arms: [this._arm(SHOULDER.right, right, [-0.075, -0.045, 0.012], [0.55, -1, -0.2]), this._arm(SHOULDER.left, left, left.mesh === "openHand" ? [-0.045, 0, 0] : left.mesh === "wrapHand" ? [-0.07, -0.05, -0.045] : [-0.045, -0.028, -0.012], [-0.7, -1, -0.1])],
      };
    }

    // Place and direction of the gun itself.
    _gun() {
      const { shape, pace, steps, clock, time, loading } = this, aim = soft(this.aim), free = 1 - aim, pistol = shape.hold <= 1;
      const still = 1 - Math.min(1, pace), hip = pistol ? PISTOL_HIP : HIP, sight = AT.guns.bounds(shape).y1 / 100;
      const low = this.low * free * (loading ? 0 : 1), breath = Math.sin(clock * 1.7) * still;
      const equip = 1 - soft(time.equip / EQUIP), swing = Math.sin(clamp(time.equip / EQUIP, 0, 1) * Math.PI);
      const busy = soft(this.tuck), fly = this._away() * free;
      const load = loading ? track([[0, 0], [0.1, 1], [0.86, 1], [1, 0]], loading) : 0;
      const wheel = shape.load === "cylinder" ? -1 : 1, work = this._work();
      const x = mix(hip[0], 0, aim) + free * (Math.sin(steps) * 0.0135 * pace - this.swayX.x * 0.012 - this.lean.x * 0.012 - 0.012 * low - 0.075 * load + 0.03 * fly + 0.05 * busy);
      const y = mix(hip[1], -sight - 0.012, aim) + free * (-Math.abs(Math.cos(steps)) * 0.0125 * pace + 0.006 * pace + breath * 0.0016 - this.swayY.x * 0.011 - 0.014 * low + (pistol ? 0.075 : 0.1) * load - 0.03 * fly - 0.09 * busy - 0.036 * this.drop.x) - 0.2 * equip;
      const z = mix(hip[2], 0.26, aim) - this.back.x * (0.9 - 0.35 * aim) + free * (Math.sin(steps * 2) * 0.004 * pace - 0.012 * low + 0.1 * load - 0.05 * fly - 0.04 * busy);
      const lift = this.lift.x * mix(1, 0.4, aim) - 0.75 * equip + free * (breath * 0.004 + Math.sin(steps * 2 + 0.6) * 0.012 * pace - this.swayY.x * 0.03 - 0.075 * low + (pistol ? 0.36 : 0.3) * load + 0.1 * fly - 0.42 * busy - 0.03 * this.drop.x + 0.07 * work);
      const turn = this.turn.x * mix(1, 0.4, aim) + free * (-0.055 - this.swayX.x * 0.035 - Math.sin(steps + 0.5) * 0.017 * pace - 0.12 * low + 0.12 * fly + 0.2 * load * wheel);
      const roll = this.roll.x * mix(1, 0.4, aim) + 0.35 * equip + 0.25 * swing * free + free * (0.05 + Math.sin(steps) * 0.03 * pace + this.lean.x * 0.075 + this.swayX.x * 0.05 + 0.1 * low + 0.62 * load * wheel + 0.2 * fly + 0.2 * busy + 0.06 * work);
      const dir = [Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)];
      return { ...aimed(dir, [0, 1, 0], roll), at: [x, y, z] };
    }

    // How far the left hand has left the gun for an ability, 0 to 1.
    _away() {
      const act = this.act && ACTS[this.act.id];
      return act && this.time.act < act.seconds ? track(act.away, this.time.act) : 0;
    }

    // Pump, bolt or lever after a shot: 0 closed, 1 fully open.
    _work() {
      const c = this.time.shot, { cycle } = this.shape;
      this.worked = [0, 0, 0];
      if (!cycle || c > 0.8) return 0;
      const open = cycle === "pump" ? track([[0.13, 0], [0.24, 1], [0.27, 1], [0.38, 0]], c) : cycle === "lever" ? track([[0.1, 0], [0.2, 1], [0.24, 1], [0.35, 0]], c) : track([[0.3, 0], [0.42, 1], [0.46, 1], [0.58, 0]], c);
      if (cycle === "pump") this.worked = [-0.085 * open, 0, 0];
      if (cycle === "lever") this.worked = [0.035 * open, -0.055 * open, 0];
      return open;
    }

    _right(gun) {
      const { shape } = this, c = this.time.shot;
      let at = [(shape.grip || 0) / 100, 0, 0];
      if (shape.cycle === "lever") at = add(at, this.worked);
      if (shape.cycle === "bolt" && c < 0.8 && this.aim < 0.5) {
        const bolt = [0.03, 0.115, 0.045], back = [-0.05, 0.12, 0.045];
        at = track([[0.1, at], [0.24, bolt], [0.3, add(bolt, [0, 0.015, 0])], [0.42, back], [0.46, back], [0.58, bolt], [0.76, at]], c);
      }
      return { ...gun, at: within(gun, at), mesh: "gripHand" };
    }

    // Left hand: on the gun, busy with a reload, or away for an ability.
    _left(gun) {
      const { shape, loading, clock } = this, pistol = shape.hold <= 4;
      const home = pistol ? [0, 0, 0] : [shape.hold / 100, AT.guns.underside(shape, shape.hold) / 100 - 0.002, 0];
      let at = add(home, shape.cycle === "pump" ? this.worked : [0, 0, 0]), mag = gun;
      if (loading) [at, mag] = this._reload(gun, home);
      const wraps = pistol && (loading < 0.07 || loading > 0.93);
      let hand = { ...gun, at: within(gun, at) };
      let open = 0, glow = null;
      const act = this.act && ACTS[this.act.id], t = this.time.act;
      if (act && t < act.seconds) {
        const pitch = track(act.turn, t), dir = [0.12, Math.sin(pitch), Math.cos(pitch)];
        open = track(act.away, t);
        const wrist = aimed(dir, pitch > 1.2 ? [0, 0, -1] : [0, 1, 0], act.palm ? Math.PI * 0.82 : 0.25);
        hand = between(hand, { ...wrist, at: track(act.path, t) }, open);
        if (GLOW[this.act.id] && (act.palm ? t < act.seconds * 0.7 : t < DRAWN + 0.04)) {
          const size = act.palm ? 0.03 + 0.012 * Math.sin(clock * 14) : 0.034;
          glow = { at: add(within(hand, [0.05, act.palm ? 0 : -0.035, 0]), [0, act.palm ? 0.055 : 0, 0]), size: size * soft(t / 0.07), colour: GLOW[this.act.id] };
        }
      }
      if (this.tuck > 0.02) { // planting or defusing: tapping on the spike
        const tap = Math.max(0, Math.sin(clock * 13)) * 0.02 + Math.sin(clock * 3.1) * 0.012;
        const work = aimed([0.1, -0.72, 0.75], [0, 1, 0], 0.15);
        const k = soft(this.tuck);
        open = Math.max(open, k);
        hand = between(hand, { ...work, at: [-0.03 + Math.sin(clock * 2.3) * 0.02, -0.17 + tap, 0.52] }, k);
      }
      return { ...hand, mesh: open > 0.35 ? "openHand" : wraps ? "wrapHand" : "cupHand", open, glow, mag };
    }

    // Returns where the hand is on the gun, and where the magazine is.
    _reload(gun, home) {
      const { shape, loading: u } = this, moved = (v) => ({ ...gun, at: within(gun, v) });
      const rack = [-0.045, 0.1, -0.03], pulled = [-0.115, 0.1, -0.03];
      if (shape.load === "shells") {
        const port = [0.06, 0.005, -0.01], pocket = [-0.05, -0.24, -0.1], keys = [[0, home], [0.1, pocket]];
        for (let i = 0; i < 3; i++) keys.push([0.2 + i * 0.22, port], [0.24 + i * 0.22, port], [0.33 + i * 0.22, pocket]);
        return [track([...keys, [0.84, home], [1, home]], u), gun];
      }
      const parts = shape.mag ? shape.mag.map((i) => shape.parts[i].slice(2)) : [[-4.4, 2, 0, 2, -2.8, -9.4, -7.4, -9]];
      const xs = parts.flatMap((p) => p.filter((_, i) => i % 2 === 0)), ys = parts.flatMap((p) => p.filter((_, i) => i % 2));
      const low = Math.min(...ys), at = parts.flatMap((p) => p.map((v, i) => [v, p[i + 1]]).filter((_, i) => i % 2 === 0)).filter(([, y]) => y < low + 1.6).map(([x]) => x);
      const grab = [(Math.min(...at) + Math.max(...at)) / 200, low / 100 + 0.012, 0], gone = add(grab, [-0.07, -0.36, -0.1]);
      if (shape.load === "cylinder") {
        const out = track([[0.1, 0], [0.2, 1], [0.66, 1], [0.76, 0]], u), side = [(Math.min(...xs) + Math.max(...xs)) / 200, 0.03, -0.06];
        return [track([[0, home], [0.14, side], [0.24, add(side, [-0.06, -0.2, -0.06])], [0.46, add(side, [-0.04, 0, 0])], [0.58, add(side, [-0.01, 0, 0])], [0.66, side], [0.78, add(side, [0, 0, 0.03])], [1, home]], u), moved([0, -0.006 * out, -0.05 * out])];
      }
      const hand = track([[0, home], [0.13, grab], [0.17, grab], [0.33, gone], [0.4, gone], [0.55, grab], [0.6, add(grab, [0, 0.008, 0])], [0.7, rack], [0.77, pulled], [0.82, rack], [1, home]], u);
      return [hand, u > 0.16 && u < 0.57 ? moved(sub(hand, grab)) : gun];
    }

    // Shoulder to wrist. Out of reach, the shoulder comes along.
    _arm(shoulder, hand, wrist, pole) {
      const end = within(hand, wrist), gap = sub(end, shoulder), far = Math.hypot(...gap), reach = (ARM.upper + ARM.lower) * 0.97;
      const from = far > reach ? add(end, unit(gap), -reach) : shoulder;
      return { from, ...joint(from, end, ARM.upper, ARM.lower, pole) };
    }
  }

  // Matrix for a limb mesh that runs from a to b.
  ViewModel.limb = (a, b) => {
    const y = sub(a, b), z0 = Math.abs(unit(y)[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], x = unit(cross(z0, unit(y)));
    return AT.mesh.frame(x, y, unit(cross(x, y)), a);
  };
  ViewModel.DRAWN = DRAWN;

  AT.ViewModel = ViewModel;
})(globalThis);
