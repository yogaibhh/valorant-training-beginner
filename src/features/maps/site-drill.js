// Rounds on a map. Attack: clear a site, plant, then guard the spike.
// Defend: stop the plant, or defuse. Retake: the spike is down, get it back.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, shuffle, RAD } = AT.math;
  const { FightDrill, HEALTH, value, format } = AT.fight;
  const { Spike, MapBot, Toolbelt } = AT;
  const { PLANT, DEFUSE } = Spike;
  const { heading } = MapBot;

  const ROUNDS = 6;
  const TIME = { attack: 75, defend: 60, retake: 0 };
  const RETAKE_TIMER = 40;
  const SEEN_FOR = 1.2;      // seconds a spotted bot stays on the minimap
  const REACH = 1.7;         // metres from the spike to defuse it
  const STRAFE_LEVEL = 2;    // bots sidestep in a fight from this level on
  const HUNT_LEVEL = 3;      // one of them comes looking for you from this level on
  const HUNT_PAUSE = 4;      // seconds between hunts
  const SURPRISED = 1.3;     // a waiting bot that never heard you needs this much longer
  const HEARD_FOR = 5;       // seconds it stays ready after hearing you
  const FLASH_LEVEL = 3;     // bots throw a flash from this level on
  const enemies = (level) => (level <= 3 ? 2 : level <= 7 ? 3 : 4);
  const rotators = (level) => (level <= 5 ? 1 : 2);
  const middle = (p) => ({ x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2 });

  // `mode` is one mode for six rounds, or a list with a mode for each round.
  class SiteDrill extends FightDrill {
    constructor(range, rand, weapon, level, mode, mapId, kit) {
      const modes = Array.isArray(mode) ? mode : Array(ROUNDS).fill(mode);
      super(range, rand, weapon, level, modes.length);
      this.modes = modes;
      this.map = range.level = AT.level(mapId);
      this.box = new AT.BlackBox(this.map);
      this.order = shuffle(["A", "B", "A", "B", "A", "B"], rand);
      Object.assign(this, { kills: 0, deaths: [], enemies: [], crossfires: 0, spent: 0, given: 0, noises: [], spike: null });
      this.belt = new Toolbelt(this._host(), kit || AT.kits.KITS[0]);
      this.footprint = new AT.hearing.Footprint(range, this.walker, (reach, now) => this._overheard(reach, now));
      this.startRound(0);
    }

    // What the abilities may touch.
    _host() {
      const d = this;
      return {
        range: d.range, level: d.map, walker: d.walker,
        get enemies() { return d.enemies; }, get spike() { return d.spike; },
        get hp() { return d.hp; }, set hp(v) { d.hp = v; },
        noise: (name, place, extra) => d.noise(name, place, extra), say: (text) => d.say(text),
      };
    }

    noise(name, place, extra) {
      this.noises.push({ name, place, extra });
    }

    say(text, seconds = 1.4) {
      this.hint = { text, until: this.time + seconds };
    }

    startRound(now) {
      const { rand, range } = this;
      this.freshRound(now);
      this.mode = this.modes[this.round - 1];
      this.siteName = this.order[this.round - 1];
      this.site = this.map.data.sites[this.siteName];
      Object.assign(this, { spike: null, using: 0, usingUntil: 0, flashed: false, enemies: [] });
      range.goal = null;
      range.pitch = 0;
      this.huntAt = 0;
      this.belt.reset();
      this.given += this.belt.left;
      this[`_${this.mode}`](enemies(this.level), rand);
      this._sync();
      const from = this.map.callout(range.eyeX, range.eyeZ);
      this.say({ attack: `Attack ${this.siteName}, from ${from}`, defend: `Defend ${this.siteName}`, retake: `Spike is down on ${this.siteName}. Go in and defuse` }[this.mode], 2.4);
    }

    endRound(won, text, now, pause = 1.8) {
      this.range.busy = false;
      this.spent += this.belt.kit.slots.reduce((n, [, most]) => n + most, 0) - this.belt.left;
      super.endRound(won, text, now, pause);
      this.enemies = [];
      this.range.goal = null;
    }

    // ---- setting the scene ----
    _attack(count, rand) {
      const route = this.site.routes[Math.floor(rand() * 2)];
      this._stand(route[0], heading(route[0], route[1]));
      this.enemies = this._holders(count, rand);
    }

    _defend(count, rand) {
      const { guard, routes, plant } = this.site;
      this._stand([guard.x, guard.z], heading([guard.x, guard.z], [middle(plant).x, plant.z0]));
      const first = Math.floor(rand() * 2);
      this.enemies = Array.from({ length: count }, (_, i) => {
        const route = routes[(i + first) % 2], e = this._bot(route[0][0], route[0][1], 0);
        e.follow(route.slice(1), "plant", 1 + i * between(rand, 1.2, 3.2));
        return e;
      });
    }

    _retake(count, rand) {
      const start = this.site.retake[Math.floor(rand() * 2)], route = this.site.routes[Math.floor(rand() * 2)];
      const [x, z] = route[route.length - 1];
      this.spike = new Spike(x, z, 0, RETAKE_TIMER);
      const path = this.map.nav.route(start[0], start[1], x, z);
      this._stand(start, heading(start, path[0] || [x, z]));
      this.enemies = this._holders(count, rand);
      this.enemies.forEach((e) => (e.job = "guard"));
    }

    _holders(count, rand) {
      return shuffle(this.site.spots, rand).slice(0, count).map(([x, z, y]) => this._bot(x, z, y));
    }

    _stand([x, z], yaw) {
      this.walker.placeAt(x, z, 0);
      this.range.yaw = yaw;
    }

    _bot(x, z, y) {
      const e = new MapBot(this.map, x, z, y, HEALTH);
      e.speed = AT.fight.ramp(this.level, 3.6, 5);
      const route = this.site.routes[0];
      e.watch = this.mode === "retake" ? [this.site.guard.x, this.site.guard.z] : route[route.length - 2];
      e.facing = heading([x, z], e.watch);
      return e;
    }

    _sync() {
      this.enemies.forEach((e) => e.sync(this.range));
      this.range.bots = this.enemies.map((e) => e.bot);
    }

    // ---- hits ----
    wound(bot, damage) {
      const e = this.enemies.find((o) => o.bot === bot);
      if (!e) return;
      e.hp -= damage;
      e.seen = Math.max(e.seen, this.reaction * 0.6); // being hit wakes them up
    }

    afterShot(now) {
      this.footprint.make(AT.hearing.ofGun(this.weapon.id), now);
      this.usingUntil = now + 0.4; // no planting or defusing while you shoot
      this._clearFallen(now);
      this._hunt(now);
    }

    // Shooting gives your position away, and one bot comes to look.
    _hunt(now) {
      if (this.level < HUNT_LEVEL || now < this.huntAt || this.pauseUntil !== null) return;
      const ready = this.enemies.filter((e) => e.arrived && (e.job === "hold" || e.job === "guard") && now - e.lastSeen > 1);
      if (!ready.length || (ready.length === 1 && this.spike)) return; // the last one stays with the spike
      this.huntAt = now + HUNT_PAUSE;
      ready[Math.floor(this.rand() * ready.length)].send(this.range.eyeX, this.range.eyeZ, "hold", between(this.rand, 0.2, 0.8));
    }

    _clearFallen(now) {
      const left = this.enemies.filter((e) => e.hp > 0), down = this.enemies.length - left.length;
      if (!down) return 0;
      this.kills += down;
      this.enemies = left;
      this.range.bots = left.map((e) => e.bot);
      if (left.length) return down;
      if (this.mode === "attack" && this.spike) this.endRound(true, "Spike defended", now);
      else if (this.mode === "defend" && !this.spike) this.endRound(true, `${this.siteName} held`, now);
      else if (this.mode === "attack") {
        const p = middle(this.site.plant);
        this.range.goal = { x: p.x - this.range.eyeX, z: p.z - this.range.eyeZ };
        this.say("Site clear. Hold F in the marked zone to plant", 3);
      } else this.say("All down. Hold F at the spike to defuse", 3);
      return down;
    }

    // ---- one frame ----
    fight(dt, now) {
      const { range, belt } = this;
      this._sync();
      range.busy = this.using > 0;
      belt.step(dt, now);
      this.footprint.update(dt, now, this.gun);
      this.box.frame(now, range, this.walker, this.enemies);
      let watching = 0;
      for (const e of this.enemies) {
        const visible = range.canSee(e.bot), seen = visible && now >= e.blindUntil;
        if (!visible) e.slow = e.arrived && !e.busy && now - e.lastSeen > HEARD_FOR && now - (e.heardAt || -9) > HEARD_FOR ? SURPRISED : 1;
        if (visible) e.lastSeen = now;
        if (seen) watching++;
        e.bot.revealed = !visible && now < e.shownUntil;
        e.bot.alert = seen || e.arrived || now - e.lastSeen < 1.5;
        e.bot.blind = now < e.blindUntil;
        e.bot.busy = e.arrived && e.busy > 0 && !seen;
        const walking = e.advance(seen, dt, now, (t) => belt.batter(t, e.x, e.z));
        const moving = walking || (seen && this.level >= STRAFE_LEVEL && e.sidestep(dt, this.rand));
        this._work(e, seen, moving, dt, now);
        if (this.pauseUntil !== null) return;
        if (this.botFires(e.bot, e, seen, moving, dt, now)) return this._fall(e, watching, now);
      }
      this._burn(dt, now);
      if (this.pauseUntil === null) this._use(dt, now);
      if (this.pauseUntil === null) this._clock(dt, now);
    }

    // Bots within reach of a noise you make get ready and turn to it.
    _overheard(reach, now) {
      const { eyeX: x, eyeZ: z } = this.range;
      for (const e of this.enemies) {
        if (Math.hypot(e.x - x, e.z - z) > reach) continue;
        e.heardAt = now;
        if (e.arrived && e.job !== "plant" && e.job !== "defuse") e.watch = [x, z];
      }
    }

    // What a bot does once it is where it wants to be.
    _work(e, seen, moving, dt, now) {
      if (this.level >= FLASH_LEVEL && !this.flashed && moving && (e.job === "plant" || e.job === "defuse")) this._botFlash(e, now);
      if (e.job === "guard" && this.using > 1 && e.arrived && !seen) e.send(this.spike.x, this.spike.z, "guard");
      if (!e.arrived || seen || moving || now < e.blindUntil || e.wait > 0) return;
      if (e.job === "plant" && !this.spike) {
        const other = this.enemies.some((o) => o !== e && o.busy > 0);
        if (other) return;
        if (e.busy === 0) this.say("They are planting", 2);
        e.busy += dt;
        if (e.busy >= PLANT) this._spikeDown(e.x, e.z, now);
      } else if (e.job === "defuse" && this.spike) {
        if (Math.hypot(e.x - this.spike.x, e.z - this.spike.z) > REACH) return e.send(this.spike.x, this.spike.z, "defuse");
        if (e.busy === 0) {
          this.say("They are defusing", 2);
          this.noise("defuse", this.spike);
        }
        e.busy += dt;
        if (e.busy >= DEFUSE) this._lose("defused", "They defused the spike", now);
      }
    }

    // One flash per round, thrown over the last corner.
    _botFlash(e, now) {
      const p = this.spike || middle(this.site.plant), far = Math.hypot(p.x - e.x, p.z - e.z);
      if (far > 13 || Math.hypot(this.range.eyeX - p.x, this.range.eyeZ - p.z) > 11) return;
      this.flashed = true;
      e.bot.throws = (e.bot.throws || 0) + 1;
      this.belt.throwFlash({ x: e.x, y: e.y + 1.7, z: e.z }, { x: p.x, y: 2.4, z: p.z }, 0.95, now, false);
    }

    _burn(dt, now) {
      const { belt, range } = this;
      for (const e of this.enemies) {
        const lost = belt.burn(e.x, e.z, e.y, dt);
        if (!lost) continue;
        e.hp -= lost;
        e.busy = 0;
        const f = belt.fires[0], a = Math.atan2(e.x - f.x, e.z - f.z);
        if (e.arrived) {
          const back = [e.job, this.spike && e.job !== "hold" ? 2.5 : 0];
          e.send(f.x + Math.sin(a) * (f.radius + 1.2), f.z + Math.cos(a) * (f.radius + 1.2), ...back);
          e.wait = 0;
        }
      }
      if (this._clearFallen(now)) this.takedown = "fire";
      this.hp -= belt.burn(range.eyeX, range.eyeZ, this.walker.feet, dt);
      if (this.hp <= 0 && this.pauseUntil === null) this._lose("burned", "You burned", now);
    }

    // Holding F: plant or defuse.
    _use(dt, now) {
      const r = this.range, { plant } = this.site, { spike } = this;
      const still = r.wantUse && this.walker.steady && now >= this.usingUntil;
      if (this.mode === "attack") {
        if (spike) return;
        const inZone = r.eyeX > plant.x0 && r.eyeX < plant.x1 && r.eyeZ > plant.z0 && r.eyeZ < plant.z1;
        if (r.wantUse && !inZone) this.say("Stand inside the marked zone");
        this.using = still && inZone ? this.using + dt : 0;
        if (this.using >= PLANT) this._spikeDown(r.eyeX, r.eyeZ, now);
        return;
      }
      if (!spike) return;
      const near = Math.hypot(r.eyeX - spike.x, r.eyeZ - spike.z) < REACH;
      if (r.wantUse && !near) this.say("Get closer to the spike");
      if (!still || !near) {
        if (this.using) spike.letGo();
        this.using = 0;
        return;
      }
      if (!this.using) this.noise("defuse", spike);
      this.using += dt;
      if (spike.defuse(dt)) this.endRound(true, "Spike defused", now);
    }

    _spikeDown(x, z, now) {
      this.spike = new Spike(x, z, this.map.groundAt(x, z, 1));
      this.using = 0;
      this.range.goal = null;
      this.noise("planted", this.spike);
      if (this.mode === "attack") {
        this.say("Planted. Hide where you can see the spike", 3);
        for (const e of this.enemies) e.send(x, z, "defuse", between(this.rand, 1, 4));
        for (let i = 0; i < rotators(this.level); i++) {
          const [sx, sz] = this._farStart(), e = this._bot(sx, sz, 0);
          e.send(x, z, "defuse", 2 + i * between(this.rand, 1.5, 4));
          this.enemies.push(e);
        }
      } else {
        this.say("Planted. Hold F at the spike to defuse", 3);
        const posts = shuffle(this.site.spots.filter((s) => !s[2]), this.rand);
        this.enemies.forEach((e, i) => {
          e.send(posts[i][0], posts[i][1], "guard", 0.4);
          e.watch = [x, z];
        });
      }
      this._sync();
    }

    // Reinforcements never appear in front of you.
    _farStart() {
      const { range, map } = this, eye = { x: range.eyeX, y: range.eyeY + 1.6, z: range.eyeZ };
      const hidden = map.data.reinforcements.filter(([x, z]) => Math.hypot(x - eye.x, z - eye.z) > 12 && map.ray(eye, { x: x - eye.x, y: 1.6 - eye.y, z: z - eye.z }) < 1);
      return hidden[Math.floor(this.rand() * hidden.length)] || map.data.reinforcements[0];
    }

    _clock(dt, now) {
      if (!this.spike) {
        if (this.mode === "attack" && this.timeLeft <= 0) this._lose("time", "Time ran out", now);
        return;
      }
      const event = this.spike.tick(dt);
      if (event === "beep") this.noise("beep", this.spike);
      if (event !== "boom") return;
      this.noise("boom", this.spike);
      this.belt.boom = { x: this.spike.x, z: this.spike.z, at: now };
      if (this.mode === "attack") this.endRound(true, "The spike went off", now);
      else this._lose("exploded", "The spike went off", now);
    }

    _lose(reason, text, now) {
      this.deaths.push({ reason });
      this.endRound(false, text, now);
    }

    _fall(e, watching, now) {
      const { range, map } = this;
      // Who else could have shot at that moment? More than one is a crossfire.
      const angles = Math.max(watching, this.enemies.filter((o) => range.canSee(o.bot)).length);
      if (angles > 1) this.crossfires++;
      const place = map.callout(e.x, e.z);
      const why = this.goDown({ bot: e.bot, name: `A bot at ${place}`, gun: "vandal" }, { blind: range.blind > 0.4, watchers: angles }, now);
      this.deaths.push({ x: range.eyeX, z: range.eyeZ, from: { x: e.x, z: e.z }, place, angles, why });
    }

    ability(slot, now) {
      return this.pauseUntil !== null || this.belt.use(slot, now, this.footprint);
    }

    tick(now, dt) {
      if (this.pauseUntil !== null) this.belt.step(dt, now); // smoke keeps fading between rounds
      super.tick(now, dt);
      if (this.done) this.map.setExtra([]);
    }

    // ---- for the HUD ----
    get timeLeft() {
      return this.spike ? Math.max(0, this.spike.left) : Math.max(0, TIME[this.mode] - (this.time - this.startedAt));
    }

    get progress() {
      return `Round ${Math.min(this.rounds, this.round)} of ${this.rounds}`;
    }

    // Shown under the minimap.
    get objective() {
      const n = this.enemies.length, s = this.siteName;
      if (this.spike) return this.mode === "attack" ? `Guard the spike, ${n} left` : `Defuse on ${s}, ${n} left`;
      if (this.mode === "defend") return `${n} coming to ${s}`;
      return n ? `${n} on ${s}` : `Plant on ${s}`;
    }

    get action() {
      if (!this.using) return null;
      return this.mode === "attack" ? { label: "Planting", share: this.using / PLANT } : { label: "Defusing", share: this.spike.defused / DEFUSE };
    }

    // Enemies you can see now, saw a moment ago, or have scanned.
    get spotted() {
      return this.enemies.filter((e) => this.time - e.lastSeen < SEEN_FOR || this.time < e.shownUntil);
    }

    summary() {
      const counts = {}, lost = {};
      for (const d of this.deaths) {
        if (d.place) counts[d.place] = (counts[d.place] || 0) + 1;
        if (d.reason) lost[d.reason] = (lost[d.reason] || 0) + 1;
      }
      const worst = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      return Object.assign(this.shares(), {
        kind: "site", mode: this.modes.every((m) => m === this.mode) ? this.mode : "mixed", map: this.map.data.id, kit: this.belt.kit.id, kills: this.kills, deaths: this.deaths, crossfires: this.crossfires, lost,
        abilities: this.given ? this.spent / this.given : 0, worst: worst ? { place: worst[0], times: worst[1] } : null,
      });
    }
  }

  // Look around without enemies, with abilities that never run out.
  class WalkDrill {
    constructor(range, mapId, kit) {
      Object.assign(this, { range, done: false, hint: null, remaining: null, enemies: [], noises: [], time: 0, health: 100 });
      const map = range.level = AT.level(mapId);
      this.walker = new AT.Walker(range);
      const { x, z, yaw } = map.data.attackers;
      this.walker.placeAt(x, z, 0);
      range.yaw = yaw;
      this.belt = new Toolbelt({
        range, level: map, walker: this.walker, enemies: this.enemies, hp: 40, spike: null,
        noise: (name, place, extra) => this.noises.push({ name, place, extra }), say: (text) => (this.hint = { text, until: this.time + 1.2 }),
      }, kit || AT.kits.KITS[0], true);
      this.footprint = new AT.hearing.Footprint(range, this.walker);
    }

    update(dt, now) {
      this.time = now;
      this.walker.step(dt);
      this.belt.step(dt, now);
      this.footprint.update(dt, now);
    }

    ability(slot, now) {
      return this.belt.use(slot, now, this.footprint);
    }

    shoot() {
      return null;
    }
  }

  // The view over the map while the countdown runs.
  function overlook(range, mapId) {
    const level = AT.level(mapId), { x, z, y, yaw, pitch } = level.data.overlook;
    level.setExtra([]);
    Object.assign(range, { level, eyeX: x, eyeZ: z, eyeY: y, yaw, pitch });
    return level.nav; // worked out once, before the first round needs it
  }

  const nextLevel = (level, wins) => AT.fight.nextLevel(level, wins, 5, 2, ROUNDS);

  const MODE_TIP = {
    attack: ["Clean entries. Keep checking the same corners in the same order.", "Clear the closest corner first, then the far ones, and only then plant."],
    defend: ["Good hold. Now try it from a new spot each round.", "Shoot, then change position. A bot that lost you has to find you again."],
    mixed: ["Both rounds won. Do the same with your team.", "Use an ability first, then step out, and keep an eye on the clock."],
    retake: ["Strong retakes. Try the other role and see how it changes the way in.", "Take the site back first. Start the defuse only when nobody can see the spike."],
  };

  function advice(s) {
    const late = (s.lost.exploded || 0) + (s.lost.time || 0);
    const often = s.rounds > 2 ? 2 : 1; // in a short set, once already says something
    const good = s.wins / s.rounds >= 0.8;
    if (late >= often) return "The clock beat you. A defuse takes 7 seconds, so go in while at least 15 are left.";
    if ((s.lost.defused || 0) >= often) return "They defused while you were away. After planting, stay where you can see the spike and listen for the defuse.";
    if (s.crossfires >= often) return `${s.crossfires > 1 ? `${s.crossfires} times` : "Once"}, two or more bots could see you at once. Lean out a little at a time so each step opens one new angle${s.kit === "controller" ? ", or smoke one side" : ""}.`;
    if (s.abilities < 0.3 && !good) return "You kept most of your abilities. Use one before you step out, not after you are hit.";
    if (s.worst && s.worst.times > 1) return `${s.worst.place} got you ${s.worst.times} times. Aim there before you step out.`;
    if (s.onMove > 0.3) return "Many shots went off while you were moving. Stop first, then click.";
    if (s.landed > 0 && s.headshots < 0.25) return "Most hits were body shots. Keep the crosshair on the dark line on the walls, that is head height.";
    return MODE_TIP[s.mode][good ? 0 : 1];
  }

  AT.site = { SiteDrill, WalkDrill, overlook, ROUNDS, nextLevel, value, format, advice };
})(globalThis);
