// Rounds on a real map. Attack: clear a site angle by angle, then plant.
// Defend: hold the site while attackers come in from two sides.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, shuffle, RAD } = AT.math;
  const { FLOOR } = AT.world;
  const { FightDrill, HEALTH, value, format } = AT.fight;

  const ROUNDS = 6;
  const PLANT = 4;         // seconds, the same as in the game
  const TIME = { attack: 60, defend: 45 };
  const BOT_SPEED = 3.4;
  const SEEN_FOR = 1.2;    // seconds a spotted bot stays on the minimap
  const HOLD = 0.9;        // seconds an attacker waits after losing sight of you
  const enemies = (level) => (level <= 3 ? 2 : level <= 7 ? 3 : 4);
  const heading = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]) / RAD;

  class SiteDrill extends FightDrill {
    constructor(range, rand, weapon, level, mode, mapId) {
      super(range, rand, weapon, level, ROUNDS);
      this.mode = mode;
      this.map = range.level = AT.level(mapId);
      this.order = shuffle(["A", "B", "A", "B", "A", "B"], rand);
      Object.assign(this, { kills: 0, deaths: [], enemies: [], crossfires: 0 });
      this.startRound(0);
    }

    startRound(now) {
      const { rand, range } = this;
      this.freshRound(now);
      this.siteName = this.order[this.round - 1];
      this.site = this.map.data.sites[this.siteName];
      this.planted = 0;
      this.clear = false;
      range.goal = null;
      range.pitch = 0;
      const count = enemies(this.level);
      if (this.mode === "attack") {
        const route = this.site.routes[Math.floor(rand() * 2)];
        this._stand(route[0], heading(route[0], route[1]));
        this.enemies = shuffle(this.site.spots, rand).slice(0, count).map(([x, z, y]) => this._enemy(x, z, y));
      } else {
        const { guard, routes, plant } = this.site;
        this._stand([guard.x, guard.z], heading([guard.x, guard.z], [(plant.x0 + plant.x1) / 2, plant.z0]));
        const first = Math.floor(rand() * 2);
        this.enemies = Array.from({ length: count }, (_, i) => {
          const route = routes[(i + first) % 2];
          return Object.assign(this._enemy(route[0][0], route[0][1], 0), { route, leg: 1, wait: 1 + i * between(rand, 1.2, 3.2), planting: 0 });
        });
      }
      this._sync();
      this.say(this.mode === "attack" ? `Attack ${this.siteName}, from ${this.map.callout(range.eyeX, range.eyeZ)}` : `Defend ${this.siteName}`, 2.2);
    }

    say(text, seconds = 1.4) {
      this.hint = { text, until: this.time + seconds };
    }

    _stand([x, z], yaw) {
      this.walker.placeAt(x, z, 0);
      this.range.yaw = yaw;
    }

    _enemy(x, z, y) {
      const bot = { x: 0, z: 0, feet: FLOOR + y, crate: 0, height: 1.6 };
      return { bot, x, z, hp: HEALTH, seen: 0, nextShot: 0, burst: 0, lastSeen: -9, lostAt: -9 };
    }

    // Bots live in map metres; the range wants them relative to the player.
    _sync() {
      const { range } = this;
      for (const e of this.enemies) {
        e.bot.x = e.x - range.eyeX;
        e.bot.z = e.z - range.eyeZ;
      }
      range.bots = this.enemies.map((e) => e.bot);
    }

    wound(bot, damage) {
      const e = this.enemies.find((o) => o.bot === bot);
      if (!e) return;
      e.hp -= damage;
      e.seen = Math.max(e.seen, this.reaction * 0.6); // being hit wakes them up
    }

    afterShot(now) {
      const left = this.enemies.filter((e) => e.hp > 0);
      if (left.length === this.enemies.length) return;
      this.kills += this.enemies.length - left.length;
      this.enemies = left;
      this.range.bots = left.map((e) => e.bot);
      if (left.length) return;
      this.clear = true;
      if (this.mode === "defend") this.endRound(true, `${this.siteName} held`, now, 1.8);
      else {
        const { plant } = this.site;
        this.range.goal = { x: (plant.x0 + plant.x1) / 2 - this.range.eyeX, z: (plant.z0 + plant.z1) / 2 - this.range.eyeZ };
        this.say("Site clear. Hold F in the marked zone to plant", 3);
      }
    }

    fight(dt, now) {
      this._sync();
      let watching = 0;
      for (const e of this.enemies) {
        const seen = this.range.canSee(e.bot);
        if (seen) {
          watching++;
          e.lastSeen = now;
        }
        const moving = this.mode === "defend" && this._advance(e, seen, dt, now);
        if (this.pauseUntil !== null) return;
        e.bot.looking = seen ? undefined : e.facing !== undefined ? e.facing : this._watch(e);
        if (this.botFires(e.bot, e, seen, moving, dt, now)) return this._fall(e, watching, now);
      }
      if (this.mode === "attack") this._plant(dt, now);
      if (this.pauseUntil === null && this.mode === "attack" && this.timeLeft <= 0) this.endRound(false, "Time ran out", now, 1.8);
    }

    // Defenders that have not seen you look at the way in from main.
    _watch(e) {
      const route = this.site.routes[0];
      return heading([e.x, e.z], route[route.length - 2]);
    }

    // Attackers walk their route, stop to fight, and plant at the end.
    _advance(e, seen, dt, now) {
      e.wait -= dt;
      if (e.wait > 0) return false;
      if (seen) {
        e.lostAt = now;
        return false;
      }
      if (now - e.lostAt < HOLD) return false;
      if (e.leg >= e.route.length) {
        if (e.planting === 0) this.say("They are planting", 2);
        e.planting += dt;
        if (e.planting >= PLANT) {
          this.deaths.push({ planted: true });
          this.endRound(false, "They planted", now, 1.8);
        }
        return false;
      }
      const [x, z] = e.route[e.leg];
      const far = Math.hypot(x - e.x, z - e.z), step = Math.min(far, BOT_SPEED * dt);
      e.facing = heading([e.x, e.z], [x, z]);
      if (far > 0) {
        e.x += ((x - e.x) / far) * step;
        e.z += ((z - e.z) / far) * step;
      }
      if (far - step < 0.05) e.leg++;
      return true;
    }

    _fall(e, watching, now) {
      const { range, map } = this;
      // Who else could have shot at that moment? More than one is a crossfire.
      const angles = Math.max(watching, this.enemies.filter((o) => range.canSee(o.bot)).length);
      if (angles > 1) this.crossfires++;
      const place = map.callout(e.x, e.z);
      this.deaths.push({ x: range.eyeX, z: range.eyeZ, from: { x: e.x, z: e.z }, place, angles });
      this.endRound(false, this.firedMoving ? `Shot from ${place}. You fired while moving` : `Shot from ${place}`, now, 2);
    }

    _plant(dt, now) {
      const { plant } = this.site, r = this.range;
      const inZone = r.eyeX > plant.x0 && r.eyeX < plant.x1 && r.eyeZ > plant.z0 && r.eyeZ < plant.z1;
      if (!r.wantUse || !inZone || !this.walker.steady || !this.clear) {
        if (r.wantUse && !this.clear) this.say(`Clear the site first, ${this.enemies.length} left`);
        else if (r.wantUse && !inZone) this.say("Stand inside the marked zone");
        this.planted = 0;
        return;
      }
      this.planted += dt;
      if (this.planted >= PLANT) this.endRound(true, `Spike planted on ${this.siteName}`, now, 1.8);
    }

    get timeLeft() {
      return Math.max(0, TIME[this.mode] - (this.time - this.startedAt));
    }

    get progress() {
      return `Round ${Math.min(ROUNDS, this.round)} of ${ROUNDS}`;
    }

    // Shown under the minimap.
    get objective() {
      const n = this.enemies.length;
      if (this.mode === "defend") return `${n} coming to ${this.siteName}`;
      return this.clear ? `Plant on ${this.siteName}` : `${n} on ${this.siteName}`;
    }

    get useShare() {
      return this.planted / PLANT;
    }

    // Enemies you can see now, or saw a moment ago.
    get spotted() {
      return this.enemies.filter((e) => this.time - e.lastSeen < SEEN_FOR);
    }

    summary() {
      const counts = {};
      for (const d of this.deaths) if (d.place) counts[d.place] = (counts[d.place] || 0) + 1;
      const worst = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      return Object.assign(this.shares(), { kind: "site", mode: this.mode, map: this.map.data.id, kills: this.kills, deaths: this.deaths, crossfires: this.crossfires, worst: worst ? { place: worst[0], times: worst[1] } : null });
    }
  }

  // Look around without enemies.
  class WalkDrill {
    constructor(range, mapId) {
      Object.assign(this, { range, done: false, hint: null, remaining: null });
      this.map = range.level = AT.level(mapId);
      this.walker = new AT.Walker(range);
      const { x, z, yaw } = this.map.data.attackers;
      this.walker.placeAt(x, z, 0);
      range.yaw = yaw;
    }

    update(dt) {
      this.walker.step(dt);
    }

    shoot() {
      return null;
    }
  }

  // The view over the map while the countdown runs.
  function overlook(range, mapId) {
    const level = AT.level(mapId), { x, z, y, yaw, pitch } = level.data.overlook;
    Object.assign(range, { level, eyeX: x, eyeZ: z, eyeY: y, yaw, pitch });
  }

  const nextLevel = (level, wins) => AT.fight.nextLevel(level, wins, 5, 2);

  function advice(s) {
    if (s.deaths.filter((d) => d.planted).length > 1) return "They planted while you waited. When the footsteps stop, swing out and stop the plant.";
    if (s.crossfires > 1) return `${s.crossfires} times, two or more bots could see you at once. Lean out a little at a time, so each step opens one new angle.`;
    if (s.worst && s.worst.times > 1) return `${s.worst.place} got you ${s.worst.times} times. Aim there before you step out.`;
    if (s.onMove > 0.3) return "Many shots went off while you were moving. Stop first, then click.";
    if (s.headshots < 0.25) return "Most hits were body shots. Keep the crosshair on the dark line on the walls, that is head height.";
    if (s.wins >= 5) return s.mode === "attack" ? "Clean entries. Keep checking the same corners in the same order." : "Good hold. Now try it from a new spot each round.";
    return s.mode === "attack" ? "Clear the closest corner first, then the far ones, and only then walk onto the site." : "Shoot, then change position. A bot that lost you has to find you again.";
  }

  AT.site = { SiteDrill, WalkDrill, overlook, ROUNDS, PLANT, nextLevel, value, format, advice };
})(globalThis);
