// The player's abilities during a round: charges, and everything they leave in
// the world. World metres, heights from the ground.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, clamp } = AT.math;
  const { FLOOR, headY } = AT.world;
  const EYE = 1.6;
  const SMOKE = { radius: 3, seconds: 14, reach: 32, fly: 0.7 };
  const FIRE = { radius: 2.6, seconds: 6, reach: 22, fly: 0.6, perSecond: 50 };
  const SCAN = { radius: 12, seconds: 3, reach: 30, fly: 0.5 };
  const FLASH = { reach: 9, fly: 0.6, blind: 2, botBlind: 2.4, facing: 95, safe: 80 };
  const WALL = { width: 3.8, deep: 0.36, height: 2.3, seconds: 18, holds: 4, perSecond: 100 };
  const HEAL = { amount: 60, seconds: 3, top: 100 };
  const LOUD = { dash: AT.hearing.REACH.dash, heal: AT.hearing.REACH.heal, wall: AT.hearing.REACH.wall }; // the rest is only a throw
  const PAUSE = 0.45; // seconds between two abilities

  // host: { range, level, walker, enemies, hp, noise(name, place, options), say(text) }
  class Toolbelt {
    constructor(host, kit, endless) {
      Object.assign(this, { host, kit, endless });
      this.reset();
    }

    reset() {
      this.charges = this.kit.slots.map(([, n]) => n);
      this.waited = this.kit.slots.map(() => 0); // seconds towards the next charge
      Object.assign(this, { smokes: [], fires: [], scans: [], thrown: [], orbs: [], walls: [], boom: null, healing: 0, readyAt: 0 });
      this.host.level.setExtra([]);
      Object.assign(this.host.range, { smokes: this.smokes, orb: null, blind: 0 });
    }

    get left() {
      return this.charges.reduce((a, b) => a + b, 0);
    }

    get slots() {
      return this.kit.slots.map(([id, most, back], i) => ({ id, most, left: this.charges[i], ready: back && this.charges[i] < most ? this.waited[i] / back : 1 }));
    }

    // Some kits get their charges back over time.
    _recharge(dt) {
      this.kit.slots.forEach(([, most, back], i) => {
        if (!back || this.charges[i] >= most) return;
        this.waited[i] += dt;
        if (this.waited[i] < back) return;
        this.waited[i] = 0;
        this.charges[i]++;
      });
    }

    // Returns false when there is nothing to use. The footprint is told how loud it was.
    use(slot, now, footprint) {
      if (now < this.readyAt) return true;
      if (!this.charges[slot]) return false;
      const [id] = this.kit.slots[slot];
      if (!this[`_${id}`](now)) return false;
      this.host.range.act = { id }; // for the hands
      if (footprint) footprint.make(LOUD[id] || AT.hearing.REACH.throwing, now);
      if (!this.endless) this.charges[slot]--;
      this.readyAt = now + PAUSE;
      return true;
    }

    step(dt, now) {
      const { range } = this.host;
      this._recharge(dt);
      range.blind = Math.max(0, range.blind - dt / FLASH.blind);
      for (const t of this.thrown.filter((o) => now >= o.at)) t.land(now);
      this.thrown = this.thrown.filter((o) => now < o.at);
      for (const o of this.orbs.filter((p) => now >= p.at)) this._pop(o, now);
      this.orbs = this.orbs.filter((o) => now < o.at);
      this.smokes = range.smokes = this.smokes.filter((s) => now < s.until);
      this.fires = this.fires.filter((f) => now < f.until);
      this.scans = this.scans.filter((s) => now < s.until);
      for (const w of this.walls.filter((o) => now >= o.until)) this._dropWall(w);
      this._show(now);
      if (this.healing > 0) {
        const part = Math.min(this.healing, (HEAL.amount / HEAL.seconds) * dt);
        this.healing -= part;
        this.host.hp = Math.max(this.host.hp, Math.min(HEAL.top, this.host.hp + part));
      }
    }

    // The fire someone is standing in, if any.
    fireAt(x, z, y) {
      return this.fires.find((f) => Math.hypot(f.x - x, f.z - z) < f.radius && Math.abs(f.y - y) < 1);
    }

    // Health lost to fire this frame by someone standing here.
    burn(x, z, y, dt) {
      return this.fireAt(x, z, y) ? FIRE.perSecond * dt : 0;
    }

    // Someone at x, z pushes against the nearest barricade until it gives way.
    batter(dt, x, z) {
      const off = ({ box: b }) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
      const w = this.walls.slice().sort((a, b) => off(a) - off(b))[0];
      if (w) this._wear(w, dt);
    }

    // A bullet at this point, in map metres. Barricades give way to enough of them.
    chip({ x, y, z }, damage) {
      const near = 0.06;
      const w = this.walls.find(({ box: b }) => x > b.x0 - near && x < b.x1 + near && z > b.z0 - near && z < b.z1 + near && y > b.y0 && y < b.y1 + near);
      if (w) this._wear(w, damage / WALL.perSecond);
    }

    _wear(w, amount) {
      w.hold -= amount;
      if (w.hold <= 0) this._dropWall(w);
    }

    // Would someone standing here be inside a barricade?
    walledIn(x, z, room = 0.35) {
      return this.walls.some(({ box: b }) => x > b.x0 - room && x < b.x1 + room && z > b.z0 - room && z < b.z1 + room);
    }

    // Metres along the crosshair until a wall or the ground.
    _sight(d, reach) {
      const { range, level } = this.host, from = { x: range.eyeX, y: range.eyeY + EYE, z: range.eyeZ };
      return Math.min(reach, level.ray(from, d), d.y < 0 ? from.y / -d.y : reach);
    }

    // Where the crosshair points, moved onto the floor.
    _ground(reach) {
      const { range, level } = this.host, d = range.forward(), far = this._sight(d, reach);
      for (let t = far - 0.1; t > 0.6; t -= 0.25) {
        const x = range.eyeX + d.x * t, z = range.eyeZ + d.z * t, h = Math.max(0, range.eyeY + EYE + d.y * t);
        if (level.isFloor(x, z)) return { x, z, y: level.groundAt(x, z, h) };
      }
      return null;
    }

    _throw(reach, fly, now, land) {
      const { range } = this.host, to = this._ground(reach);
      if (!to) return false;
      const from = { x: range.eyeX, y: range.eyeY + EYE - 0.2, z: range.eyeZ };
      this.thrown.push({ from, to, start: now, at: now + fly, mine: true, land: (when) => land(to, when) });
      this.host.noise("throwing", to);
      return true;
    }

    _smoke(now) {
      return this._throw(SMOKE.reach, SMOKE.fly, now, (to, when) => this._spread("smoke", to, when));
    }

    _fire(now) {
      return this._throw(FIRE.reach, FIRE.fly, now, (to, when) => this._spread("fire", to, when));
    }

    _spread(id, to, when, by) {
      if (id === "smoke") this.smokes.push({ x: to.x, z: to.z, y: to.y + 1.2, radius: SMOKE.radius, start: when, until: when + SMOKE.seconds });
      else this.fires.push({ x: to.x, z: to.z, y: to.y, radius: FIRE.radius, start: when, until: when + FIRE.seconds, by });
      this.host.noise(id, to);
    }

    // A bot throws a smoke, a fire or a scan. Nothing happens if there is no floor there.
    lob(id, by, { x, z }, now) {
      const { level } = this.host;
      if (!level.isFloor(x, z)) return;
      const to = { x, z, y: level.groundAt(x, z, by.y) }, fly = 0.7;
      this.thrown.push({ from: { x: by.x, y: by.y + 1.5, z: by.z }, to, start: now, at: now + fly, land: (when) => (id === "scan" ? this._scanned(to, when, by) : this._spread(id, to, when, by)) });
    }

    _scan(now) {
      return this._throw(SCAN.reach, SCAN.fly, now, (to, when) => {
        this.scans.push({ x: to.x, z: to.z, y: to.y, radius: SCAN.radius, start: when, until: when + 0.8 });
        const found = this.host.enemies.filter((e) => Math.hypot(e.x - to.x, e.z - to.z) < SCAN.radius);
        found.forEach((e) => (e.shownUntil = when + SCAN.seconds));
        this.host.noise("scan", to);
        this.host.say(found.length ? `${found.length} found` : "Nobody there");
      });
    }

    // A bot's scan: it learns where the nearest one is, and you are told if that is you.
    _scanned(to, when, by) {
      const { range, enemies } = this.host, you = { x: range.eyeX, z: range.eyeZ, you: true };
      this.scans.push({ x: to.x, z: to.z, y: to.y, radius: SCAN.radius, start: when, until: when + 0.8 });
      this.host.noise("scan", to);
      const far = (e) => Math.hypot(e.x - to.x, e.z - to.z);
      const found = [you, ...enemies].filter((e) => e !== by && far(e) < SCAN.radius).sort((a, b) => far(a) - far(b));
      if (found.length && by.learn) by.learn(found[0], when);
      if (found.includes(you)) this.host.say("You were scanned");
    }

    _flash(now) {
      const { range } = this.host, d = range.forward();
      const from = { x: range.eyeX, y: range.eyeY + EYE, z: range.eyeZ };
      const far = this._sight(d, FLASH.reach + 0.4) - 0.4;
      if (far < 0.8) return false;
      this.throwFlash(from, { x: from.x + d.x * far, y: Math.max(0.5, from.y + d.y * far), z: from.z + d.z * far }, FLASH.fly, now, true);
      return true;
    }

    // Bots throw these too. With `by`, everyone but the thrower can be blinded, without it only you.
    throwFlash(from, to, fly, now, mine, by) {
      this.orbs.push({ from, to, start: now, at: now + fly, mine, by });
      this.host.noise("flashThrow", from, { seconds: fly });
    }

    _pop(o, now) {
      const { range, level, enemies } = this.host;
      const reaches = (p) => level.ray(o.to, { x: p.x - o.to.x, y: p.y - o.to.y, z: p.z - o.to.z }) >= 1;
      const eye = { x: range.eyeX, y: range.eyeY + EYE, z: range.eyeZ };
      const f = range.forward(), v = { x: o.to.x - eye.x, y: o.to.y - eye.y, z: o.to.z - eye.z };
      const off = Math.acos(clamp((f.x * v.x + f.y * v.y + f.z * v.z) / (Math.hypot(v.x, v.y, v.z) || 1), -1, 1)) / RAD;
      if (off < FLASH.safe && reaches(eye)) {
        range.blind = 1;
        this.host.say(o.mine ? "You flashed yourself" : "Flashed");
      }
      this.host.noise("flashPop", o.to, { blind: range.blind > 0.9 });
      if (!o.mine && !o.by) return;
      let hit = 0;
      for (const e of enemies) {
        if (e === o.by) continue;
        const turn = Math.abs(((Math.atan2(o.to.x - e.x, o.to.z - e.z) / RAD - e.heading() + 540) % 360) - 180);
        if (turn > FLASH.facing || !reaches({ x: e.x, y: headY(e.bot) - FLOOR, z: e.z })) continue;
        e.blindUntil = now + FLASH.botBlind;
        e.seen = 0;
        hit++;
      }
      if (hit && o.mine) this.host.say(`${hit} blinded`);
    }

    _dash() {
      const { walker, range } = this.host;
      const a = range.yaw * RAD, side = range.wish, ahead = range.wish || range.wishAhead ? range.wishAhead : 1;
      walker.startDash(Math.cos(a) * side + Math.sin(a) * ahead, Math.cos(a) * ahead - Math.sin(a) * side);
      this.host.noise("dash");
      return true;
    }

    _heal() {
      if (this.host.hp >= HEAL.top) {
        this.host.say("You are not hurt");
        return false;
      }
      this.healing = HEAL.amount;
      this.host.noise("heal");
      return true;
    }

    _wall(now) {
      const { range } = this.host;
      if (this.barricade(null, { x: range.eyeX, y: range.eyeY, z: range.eyeZ }, range.yaw, now)) return true;
      this.host.say("No room here");
      return false;
    }

    // Set across the way someone looks, square to the map. Everyone has one at a time.
    // Bots pass themselves as `by` and never wall anybody in.
    barricade(by, from, yaw, now) {
      const { range, level, enemies } = this.host, a = yaw * RAD;
      const alongZ = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a));
      const s = Math.sign(alongZ ? Math.cos(a) : Math.sin(a)) * 1.9;
      const x = from.x + (alongZ ? 0 : s), z = from.z + (alongZ ? s : 0);
      if (!level.isFloor(x, z)) return false;
      const y = level.groundAt(x, z, from.y + 0.4), w = alongZ ? WALL.width : WALL.deep, d = alongZ ? WALL.deep : WALL.width;
      const box = { kind: "barricade", x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + WALL.height, z0: z - d / 2, z1: z + d / 2 };
      const inside = (p) => p.x > box.x0 - 0.4 && p.x < box.x1 + 0.4 && p.z > box.z0 - 0.4 && p.z < box.z1 + 0.4;
      if (by && (inside({ x: range.eyeX, z: range.eyeZ }) || enemies.some(inside))) return false;
      this.walls = this.walls.filter((o) => o.by !== by).concat({ box, by, start: now, until: now + WALL.seconds, hold: WALL.holds });
      this._solid();
      this.host.noise("wall", { x, z });
      return true;
    }

    _solid() {
      this.host.level.setExtra(this.walls.map((w) => w.box));
    }

    _dropWall(w) {
      const { box } = w;
      this.walls = this.walls.filter((o) => o !== w);
      this._solid();
      this.host.noise("wallDown", { x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2 });
    }

    // Hands the renderer what is in the air and on the ground.
    _show(now) {
      const { range } = this.host;
      const fly = (o) => {
        const t = clamp((now - o.start) / (o.at - o.start), 0, 1), arc = 1.4 * t * (1 - t);
        return { x: o.from.x + (o.to.x - o.from.x) * t, y: o.from.y + (o.to.y - o.from.y) * t + arc, z: o.from.z + (o.to.z - o.from.z) * t };
      };
      range.scene = { now, smokes: this.smokes, fires: this.fires, scans: this.scans, walls: this.walls, packs: this.host.packs || [], thrown: this.thrown.filter((o) => !o.mine || now - o.start > 0.1).map(fly), spike: this.boom ? null : this.host.spike || null, boom: this.boom };
      const seen = this.orbs.filter((o) => !o.mine || now - o.start > 0.1).map(fly).map((o) => ({ x: o.x - range.eyeX, y: o.y + FLOOR, z: o.z - range.eyeZ }));
      range.orb = seen[0] || null;
      range.moreOrbs = seen.slice(1);
    }
  }

  // Does the line from o along all of d pass through this smoke?
  Toolbelt.smokeBlocks = (o, d, s) => {
    const x = s.x - o.x, y = s.y - o.y, z = s.z - o.z;
    const t = clamp((x * d.x + y * d.y + z * d.z) / (d.x * d.x + d.y * d.y + d.z * d.z || 1), 0, 1);
    return Math.hypot(d.x * t - x, d.y * t - y, d.z * t - z) < s.radius;
  };

  AT.Toolbelt = Toolbelt;
})(globalThis);
