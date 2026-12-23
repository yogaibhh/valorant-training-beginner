// Deathmatch: everyone against everyone, quick respawns, any gun, one role each.
// First to the kill goal wins, or whoever leads when the clock runs out.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { clamp, shuffle, RAD } = AT.math;
  const { FightDrill, HEALTH, TOP_LEVEL, nextLevel } = AT.fight;
  const { Gun, find, damageAt } = AT.recoil;
  const { FLOOR } = AT.world;
  const EYE = 1.6;
  const LENGTHS = { quick: { goal: 20, seconds: 300, name: "Quick" }, full: { goal: 40, seconds: 540, name: "Full" } };
  const CROWDS = [6, 9, 13];
  const RESPAWN = 3;         // long enough for the recap
  const SKIP_AFTER = 0.8;    // seconds before a click brings you back early
  const SAFE = 1.5;          // seconds nobody can hurt you after a respawn, or until you fire
  const SWAP = 0.55;         // seconds before a gun you just drew can fire
  const PACK = { seconds: 12, reach: 1.1, height: 1.2 };
  const NAMES = ["Kite", "Moss", "Pike", "Fern", "Dune", "Reed", "Birch", "Flint", "Cove", "Wren", "Slate", "Maple", "Quill"];

  class DeathmatchDrill extends FightDrill {
    constructor(range, rand, arms, level, mapId, { bots = 9, length = "full", kit = "controller" } = {}) {
      super(range, rand, find(arms.primary), level, 1);
      this.map = range.level = AT.level(mapId);
      Object.assign(this, LENGTHS[length], { guns: {}, arms: [arms.primary, arms.sidearm], feed: [], packs: [], noises: [], falls: [], byGun: {}, used: 0, streak: 0, best: 0, plans: 0, hp: HEALTH, over: null });
      this.box = new AT.BlackBox(this.map);
      this.replay = null;
      this._collectSpots();
      this.kit = AT.kits.refilling(kit);
      this.me = this._me();
      const roles = shuffle(AT.kits.KITS, rand); // as many of each as possible
      this.rivals = shuffle(NAMES, rand).slice(0, bots).map((name, i) => new AT.Rival(this, name, clamp(level + (i % 3) - 1, 1, TOP_LEVEL), roles[i % roles.length]));
      this.fighters = [this.me, ...this.rivals];
      this.belt = new AT.Toolbelt(this._host(), this.kit);
      this.footprint = new AT.hearing.Footprint(range, this.walker, (reach) => this._spread(this.me, reach));
      this.fighters.forEach((f) => this._enter(f, 0));
      this.slot = 0;
      this._hold(this.arms[0], 0);
      this._sync();
      this.say(`First to ${this.goal} kills. B changes guns, Tab shows the score`, 3);
    }

    // You, in the same shape as the bots.
    _me() {
      const d = this, r = this.range;
      return {
        name: "You", you: true, kit: d.kit, kills: 0, deaths: 0, alive: false, safeUntil: 0, respawnAt: 0,
        get x() { return r.eyeX; }, get z() { return r.eyeZ; }, get y() { return r.eyeY; },
        get hp() { return d.hp; }, set hp(v) { d.hp = v; },
        get moving() { return d.walker.share > 0.4; },
      };
    }

    _host() {
      const d = this;
      return {
        range: d.range, level: d.map, walker: d.walker, packs: d.packs,
        get enemies() { return d.rivals.filter((r) => r.alive); },
        get hp() { return d.hp; }, set hp(v) { d.hp = v; },
        noise: (name, place, extra) => d.noise(name, place, extra), say: (text) => d.say(text),
      };
    }

    noise(name, place, extra) {
      this.noises.push({ name, place: place && { x: place.x, z: place.z }, extra });
    }

    say(text, seconds = 1.4) {
      this.hint = { text, until: this.time + seconds };
    }

    // ---- places ----
    _collectSpots() {
      const { sites, reinforcements, attackers } = this.map.data;
      const all = [[attackers.x, attackers.z], ...reinforcements];
      for (const s of Object.values(sites)) all.push([s.guard.x, s.guard.z], ...s.retake, ...s.routes.flat(), ...s.spots.filter((p) => !p[2]));
      // With the height of the ground there: parts of a map can be raised.
      this.spots = all.map(([x, z]) => [x, z, this.map.groundAt(x, z, this.map.nav.nearest(x, z).y)]);
    }

    // Far from everyone, and out of their sight if possible.
    _spawnPoint(who) {
      const others = this.fighters.filter((f) => f !== who && f.alive);
      let best = null, most = -1;
      for (const [x, z, y] of shuffle(this.spots, this.rand).slice(0, 12)) {
        if (this.belt && this.belt.walledIn(x, z)) continue;
        const near = others.reduce((m, f) => Math.min(m, Math.hypot(f.x - x, f.z - z)), 40);
        const seen = others.some((f) => Math.hypot(f.x - x, f.z - z) < 30 && this.sees(f, { x, z, y }));
        const score = near - (seen ? 25 : 0) + 30;
        if (score > most) [best, most] = [[x, z, y], score];
      }
      return best || this.spots[0];
    }

    _enter(f, now) {
      const [x, z, y] = this._spawnPoint(f);
      f.alive = true;
      f.safeUntil = now + SAFE;
      if (!f.you) return f.enter(x, z, y, now);
      this.walker.placeAt(x, z, y);
      this.hp = HEALTH;
      this.pauseUntil = null;
      this.replay = null;
      this.box.clear();
      for (const g of Object.values(this.guns)) this._fill(g);
      const middle = this.map.nav.route(x, z, -2, 28)[0] || [-2, 28];
      Object.assign(this.range, { yaw: Math.atan2(middle[0] - x, middle[1] - z) / RAD, pitch: 0, hurt: 0 });
    }

    // One new route per frame keeps the game smooth.
    mayPlan() {
      return this.plans++ < 1;
    }

    nearestTo(f) {
      const d = (o) => Math.hypot(o.x - f.x, o.z - f.z);
      return this.fighters.filter((o) => o !== f && o.alive).sort((a, b) => d(a) - d(b))[0] || null;
    }

    // Can a see b's head? Walls and smoke count.
    sees(a, b) {
      const o = { x: a.x, y: a.y + EYE, z: a.z }, d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
      return !this.range.smokes.some((s) => AT.Toolbelt.smokeBlocks(o, d, s)) && this.map.ray(o, d) >= 1;
    }

    // ---- guns ----
    _fill(gun) {
      gun.ammo = gun.weapon.mag;
      gun.reloadAt = null;
    }

    _hold(id, now) {
      if (this.gun) {
        this.gun.scoped = false;
        this.gun.burst = 0;
        this.gun.reloadAt = null;
      }
      this.weapon = find(id);
      this.gun = this.guns[id] = this.guns[id] || new Gun(this.weapon, this.rand);
      this.gun.next = Math.max(this.gun.next, now + SWAP);
      this.walker.top = this.weapon.kick.speed;
      this.walker.steadyBelow = this.weapon.kick.steadyBelow;
    }

    // 1 is the main gun, 2 the sidearm.
    swap(slot) {
      const next = slot === undefined ? 1 - this.slot : slot;
      if (next === this.slot || !this.me.alive) return;
      this.slot = next;
      this._hold(this.arms[next], this.time);
    }

    // From the gun menu. The new gun comes with a full magazine.
    take(id) {
      const slot = find(id).category === "Sidearm" ? 1 : 0;
      this.arms[slot] = id;
      this.slot = slot;
      this._hold(id, this.time);
      this._fill(this.gun);
    }

    ability(slot, now) {
      if (!this.me.alive) return true;
      const before = this.belt.left, ok = this.belt.use(slot, now, this.footprint);
      if (this.belt.left < before) this.used++;
      return ok;
    }

    // ---- damage ----
    wound(bot, damage, now, zone) {
      const r = this.rivals.find((o) => o.bot === bot);
      if (r) this.hurt(r, damage, this.me, { gun: this.weapon.id, head: zone === "head" }, now);
    }

    // Bullets that end in a barricade wear it down.
    land(traces, now) {
      for (const { zone, point } of traces) if (!zone && this.belt.walls.length) {
        this.belt.chip({ x: point.x + this.range.eyeX, y: point.y - FLOOR, z: point.z + this.range.eyeZ }, damageAt(this.weapon, Math.hypot(point.x, point.z), "body"));
      }
      return super.land(traces, now);
    }

    afterShot() {
      this.me.safeUntil = 0;
      this._sync();
    }

    // how: { gun, head } or { ability }.
    hurt(victim, damage, by, how, now) {
      if (this.over || !victim.alive || now < victim.safeUntil) return;
      victim.hp -= damage;
      if (victim.you) this.range.hurt = 1;
      else victim.alarm(by, now);
      if (!victim.you && by !== this.me) victim.bot.hits = (victim.bot.hits || 0) + 1;
      if (victim.hp <= 0) this._down(victim, by, how, now);
    }

    _down(victim, by, how, now) {
      const scored = by && by !== victim;
      victim.alive = false;
      victim.deaths++;
      victim.respawnAt = now + RESPAWN;
      this.packs.push({ x: victim.x, z: victim.z, y: victim.y, until: now + PACK.seconds });
      if (scored) by.kills++;
      this.feed.push({ by: by ? by.name : victim.name, who: victim.name, mine: Boolean(scored && by.you), me: Boolean(victim.you), ...how });
      if (scored && by.you) {
        this.best = Math.max(this.best, ++this.streak);
        const key = how.gun || how.ability;
        this.byGun[key] = (this.byGun[key] || 0) + 1;
      }
      if (victim.you) this._iFell(by, how, now);
      else victim.bot.down = true;
      if (scored && by.kills >= this.goal) this._finish(now);
    }

    _iFell(by, how, now) {
      const { range } = this, reloading = this.gun.reloading;
      this.streak = 0;
      this.pauseUntil = Infinity; // no shooting until you are back
      this.held = false;
      this.gun.scoped = false;
      this.belt.healing = 0;
      if (!by || by === this.me) {
        this.falls.push({ x: range.eyeX, z: range.eyeZ });
        return this.say("You burned yourself", RESPAWN);
      }
      const turn = Math.abs(((AT.MapBot.heading([range.eyeX, range.eyeZ], [by.x, by.z]) - range.yaw + 540) % 360) - 180);
      const fall = { x: range.eyeX, z: range.eyeZ, from: { x: by.x, z: by.z }, behind: turn > 80 };
      this.falls.push(fall);
      if (how.gun) {
        const watchers = this.rivals.filter((r) => r.alive && r.target === this.me).length;
        this.replay = this.box.clip({ bot: by.bot, name: by.name, gun: how.gun }, now, { blind: range.blind > 0.4, reloading, watchers });
        fall.why = this.replay.reason.id;
        return;
      }
      this.say(`${by.name} got you with ${how.gun ? `the ${find(how.gun).name}` : AT.kits.ABILITIES[how.ability].name.toLowerCase()}`, RESPAWN);
    }

    // A click ends the recap and brings you back.
    skip(now) {
      if (this.replay && this.over === null && now > this.replay.diedAt + SKIP_AFTER) this.me.respawnAt = now;
    }

    // Everyone within reach hears a shot. You hear the closest one.
    fired(rival, now) {
      this.box.enemyShot(rival.bot, now);
      const far = Math.hypot(rival.x - this.me.x, rival.z - this.me.z), reach = AT.hearing.ofGun(rival.weapon.id);
      if (far < reach && (!this.heard || far < this.heard.away)) this.heard = Object.assign(rival.bot, { away: far });
      if (now < (this.quietUntil || 0)) return;
      this.quietUntil = now + 0.3;
      this._spread(rival, reach);
    }

    _spread(by, reach) {
      for (const r of this.rivals) if (r !== by && r.alive) r.hear(by, reach, this.time);
    }

    pull(now) {
      const result = super.pull(now);
      if (result) this.footprint.make(AT.hearing.ofGun(this.weapon.id), now);
      return result;
    }

    // ---- one frame ----
    tick(now, dt) {
      const { range, belt } = this;
      this.plans = 0;
      range.hurt = Math.max(0, (range.hurt || 0) - dt * 2.5);
      belt.step(dt, now);
      if (this.over !== null) {
        if (now >= this.over) {
          this.done = true;
          this.map.setExtra([]);
        }
        return;
      }
      if (this.me.alive) {
        this.walker.step(dt);
        this.gun.crouched = this.walker.crouched;
        this.footprint.update(dt, now, this.gun);
        if (this.gun.ammo === 0) this.gun.reload(now);
      } else range.eyeY = Math.max(this.walker.feet - 1.1, range.eyeY - 3 * dt);
      if (this.me.alive) this.box.frame(now, range, this.walker, this.rivals.filter((r) => r.alive));
      for (const r of this.rivals) if (r.alive) r.update(dt, now);
      this._burn(dt, now);
      this._collect(now);
      for (const f of this.fighters) if (!f.alive && now >= f.respawnAt) this._enter(f, now);
      this._sync(now);
      if (now >= this.seconds) this._finish(now);
    }

    _burn(dt, now) {
      for (const f of this.fighters) {
        const fire = f.alive && this.belt.fireAt(f.x, f.z, f.you ? this.walker.feet : f.y);
        if (fire) this.hurt(f, this.belt.burn(f.x, f.z, f.you ? this.walker.feet : f.y, dt), fire.by || this.me, { ability: "fire" }, now);
      }
    }

    // Health dropped by whoever went down. Refills your magazine too.
    _collect(now) {
      const near = (p, f) => Math.hypot(p.x - f.x, p.z - f.z) < PACK.reach && Math.abs(p.y - f.y) < PACK.height;
      for (const p of this.packs) {
        const f = this.fighters.find((o) => o.alive && near(p, o) && (o.hp < HEALTH || (o.you && this.gun.ammo < this.weapon.mag)));
        if (!f) continue;
        p.until = 0;
        f.hp = HEALTH;
        if (!f.you) continue;
        for (const g of Object.values(this.guns)) this._fill(g);
        this.noise("pickup");
        this.say("Health and ammo");
      }
      for (let i = this.packs.length - 1; i >= 0; i--) if (now >= this.packs[i].until) this.packs.splice(i, 1);
    }

    _sync(now = this.time) {
      const { range } = this;
      range.bots = [];
      for (const r of this.rivals) {
        r.sync(range);
        if (!r.alive) continue;
        range.bots.push(r.bot);
        r.bot.revealed = now < r.shownUntil;
        if (range.canSee(r.bot)) r.lastSeen = now;
      }
    }

    _finish(now) {
      const first = this.board[0];
      this.over = now + 2.4;
      this.held = false;
      this.pauseUntil = Infinity;
      this.say(first.you ? "You win the match" : `${first.name} wins the match`, 3);
      if (first.you) this.noise("won");
      else this.noise("lost");
    }

    // ---- for the HUD ----
    get board() {
      return this.fighters.slice().sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    }

    get place() {
      return this.board.indexOf(this.me) + 1;
    }

    get timeLeft() {
      return Math.max(0, this.seconds - this.time);
    }

    get objective() {
      return `Place ${this.place} of ${this.fighters.length}`;
    }

    get spotted() {
      return this.rivals.filter((r) => r.alive && (this.time - r.lastSeen < 1.2 || this.time < r.shownUntil));
    }

    summary() {
      const share = (n, of) => (of ? n / of : 0);
      return {
        kind: "deathmatch", kit: this.kit.id, map: this.range.level.data.id, level: this.level, place: this.place, players: this.fighters.length, kills: this.me.kills, deaths: this.me.deaths,
        shots: this.triggers, landed: share(this.landed, this.triggers), headshots: share(this.heads, this.landed), onMove: share(this.running, this.triggers),
        used: this.used, best: this.best, minutes: this.time / 60, falls: this.falls, behind: share(this.falls.filter((f) => f.behind).length, this.falls.length), why: this.falls.filter((f) => f.why).map((f) => f.why),
        guns: Object.entries(this.byGun).sort((a, b) => b[1] - a[1]), board: this.board.map(({ name, kit, kills, deaths, you }) => ({ name, kit, kills, deaths, you: Boolean(you) })),
      };
    }
  }

  // Top third: better bots next time. Bottom third: easier ones.
  // Winning with twice as many kills as deaths skips a level.
  function levelAfter(s) {
    const third = s.players / 3;
    const result = s.place === 1 && s.kills >= 2 * s.deaths ? 2 : s.place <= third ? 1 : s.place > 2 * third ? -1 : 0;
    return nextLevel(s.level, result, 1, -1, 2);
  }

  function advice(s) {
    if (!s.landed) return "No hits yet. Stop, put the crosshair on the head, then click.";
    if (s.onMove > 0.35) return "Many shots went off while you were running. Let go of the keys first, then click.";
    if (s.behind > 0.45) return "You were often shot from behind. Keep a wall at your back and do not cross open ground in the middle.";
    if (s.headshots < 0.25) return "Most hits were body shots. Keep the crosshair on the dark line on the walls while you walk.";
    if (s.used < s.minutes * 2) return "You rarely used an ability. They come back on their own here, so use one before every fight.";
    if (s.deaths > s.kills * 1.3) return "You went down more than you scored. After each kill, step back behind cover and reload there.";
    return "Strong match. Pick one gun and stay with it for a week.";
  }

  AT.deathmatch = { DeathmatchDrill, LENGTHS, CROWDS, NAMES, levelAfter, advice };
})(globalThis);
