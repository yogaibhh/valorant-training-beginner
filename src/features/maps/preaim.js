// Pre-aim: walk a real route through the map with your crosshair where the next
// head will show up. What counts is how far off it was the moment a bot appeared.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, median } = AT.math;
  const { FLOOR, headY } = AT.world;
  const SECONDS = 75;
  const GAP = 0.5;                  // metres between two points on the route
  const EYE = 1.6;
  const SOON = 4, LATE = 18;        // points until a bot should come into view
  const NEAR = 7, FAR = 18;         // metres to a bot when it does
  const AHEAD = 70;                 // degrees from your way forward
  const TRIES = 260;                // spots looked at for each new bot
  const PASSED = 8;                 // points past that moment, then it is dropped
  const PATIENCE = 1.8;             // seconds in view before it hits you
  const GIVE_UP = 2.5;              // seconds out of view again, then the next one comes
  const PLACED = 5;                 // degrees that count as well placed
  const PAUSE = 0.5;

  const turn = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
  const heading = (a, b) => Math.atan2(b.x - a.x, b.z - a.z) / RAD;

  // Can someone standing at a see the head of someone standing at b?
  const sees = (level, a, b) => level.ray({ x: a.x, y: a.y + EYE, z: a.z }, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }) >= 1;

  // A route as points half a metre apart, each with its ground height.
  function walkway(level, corners) {
    const points = [];
    let y = 0;
    corners.forEach(([x, z], i) => {
      const [fx, fz] = corners[Math.max(0, i - 1)];
      const steps = Math.max(1, Math.ceil(Math.hypot(x - fx, z - fz) / GAP));
      for (let k = i ? 1 : steps; k <= steps; k++) {
        const p = { x: fx + ((x - fx) * k) / steps, z: fz + ((z - fz) * k) / steps, corner: i };
        p.y = y = level.groundAt(p.x, p.z, y);
        points.push(p);
      }
    });
    return points;
  }

  const byWall = (level, s) => [[0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].some(([dx, dz]) => !level.canMove(s.x, s.z, s.x + dx, s.z + dz, s.y, 0.35));

  // A spot out of sight now, that comes into view a few steps further on.
  function ambush(level, points, at, you, rand) {
    const nodes = level.nav.list || (level.nav.list = [...level.nav.nodes.values()]);
    let open = null;
    for (let n = 0; n < TRIES; n++) {
      const node = nodes[Math.floor(rand() * nodes.length)];
      const s = { x: node.i * level.nav.cell, z: node.j * level.nav.cell, y: node.y };
      const away = Math.hypot(s.x - you.x, s.z - you.z);
      if (away < NEAR || away > FAR + LATE * GAP) continue;
      if (sees(level, you, s) || sees(level, points[at], s)) continue;
      const last = Math.min(points.length - 1, at + LATE);
      let first = at + 1;
      while (first <= last && !sees(level, points[first], s)) first++;
      if (first < at + SOON || first > last) continue;
      const p = points[first], far = Math.hypot(s.x - p.x, s.z - p.z);
      if (far < NEAR || far > FAR || Math.abs(turn(heading(p, s) - heading(points[first - 1], p))) > AHEAD) continue;
      if (byWall(level, s)) return Object.assign(s, { first });
      open = open || Object.assign(s, { first });
    }
    return open;
  }

  class PreaimDrill extends AT.movement.MovingDrill {
    constructor(range, rand) {
      super(range, rand, SECONDS);
      Object.assign(this, { level: range.level, seen: [], times: [], died: 0, hidden: null, wait: 0 });
      const { sites } = this.level.data;
      this.routes = AT.math.shuffle(Object.entries(sites).flatMap(([site, s]) => s.routes.map((corners) => ({ site, points: walkway(this.level, corners) }))), rand);
      this.turnNo = -1;
      this._nextRoute();
    }

    _nextRoute() {
      this.turnNo++;
      Object.assign(this, { route: this.routes[this.turnNo % this.routes.length], at: 0, hidden: null, wait: PAUSE });
      this.range.bots = [];
      const [a, b] = this.route.points;
      this.walker.placeAt(a.x, a.z, a.y);
      this.range.yaw = heading(a, b);
      this.range.pitch = 0;
      this._guide();
    }

    get objective() {
      return `Follow the marker to ${this.route.site}`;
    }

    // How far along the route you are, and the next corner to walk to.
    _guide() {
      const { range } = this, { points } = this.route;
      const gap = (p) => Math.hypot(p.x - range.eyeX, p.z - range.eyeZ);
      let best = this.at;
      for (let i = this.at; i < Math.min(points.length, this.at + 24); i++) if (gap(points[i]) < gap(points[best])) best = i;
      this.at = best;
      // Stay on a corner until you are really there, or walls get in the way.
      const goal = points.find((p, i) => i === points.length - 1 || (points[i + 1].corner > p.corner && (i > best || (i === best && gap(p) > 0.4))));
      range.goal = { x: goal.x - range.eyeX, z: goal.z - range.eyeZ, y: goal.y, high: true };
    }

    tick(dt, now) {
      const { range } = this;
      this._guide();
      const bot = range.bots[0];
      if (!bot) {
        this.wait -= dt;
        if (this.at >= this.route.points.length - 2) this._nextRoute();
        else if (this.wait <= 0) this._hide();
        return;
      }
      const visible = range.canSee(bot);
      if (!this.sight) {
        if (visible) this._appeared(bot, now);
        else if (this.at > this.hidden.first + PASSED) this._rest(0);
        return;
      }
      if (visible) this.exposed += dt;
      this.lost = visible ? 0 : this.lost + dt;
      if (this.lost > GIVE_UP) {
        this._rest(0);
        return;
      }
      if (this.exposed > PATIENCE) {
        this.shotDown(`Shot. ${this._note(this.sight)}`);
        this._rest(PAUSE);
      }
    }

    _hide() {
      const { range, walker } = this;
      const spot = ambush(this.level, this.route.points, this.at, { x: range.eyeX, y: walker.feet, z: range.eyeZ }, this.rand);
      this.wait = spot ? 0 : 0.2;
      if (!spot) return;
      Object.assign(this, { hidden: spot, sight: null, exposed: 0, lost: 0 });
      range.bots = [{ x: spot.x - range.eyeX, z: spot.z - range.eyeZ, feet: FLOOR + spot.y, crate: 0, height: AT.world.STAND }];
    }

    _rest(pause) {
      Object.assign(this, { hidden: null, sight: null, exposed: 0, wait: pause });
      this.range.bots = [];
    }

    // The moment that counts: where was the crosshair?
    _appeared(bot, now) {
      const { range } = this;
      const head = Math.atan2(headY(bot) - range.eyeY, Math.hypot(bot.x, bot.z)) / RAD;
      this.sight = { at: now, off: range.headAngle(bot), height: range.viewPitch - head,
        x: range.eyeX, z: range.eyeZ, from: { x: this.hidden.x, z: this.hidden.z } };
      this.seen.push(this.sight);
    }

    _note({ off, height }) {
      const way = Math.abs(height) > 3 && Math.abs(height) > off / 2 ? (height < 0 ? ", too low" : ", too high") : "";
      return `${Math.round(off)}° off${way}`;
    }

    shoot(now) {
      if (this.done) return null;
      const hit = this.fire(now);
      if (hit !== "head") return hit;
      const sight = this.sight;
      this.heads++;
      if (sight) {
        this.times.push(now - sight.at);
        this.say(this._note(sight));
      }
      this._rest(PAUSE);
      return hit;
    }

    summary() {
      const of = (f) => (this.seen.length ? median(this.seen.map(f)) : null);
      return Object.assign(super.summary(), {
        map: this.level.data.id, seen: this.seen.length, off: of((s) => s.off), height: of((s) => s.height),
        placed: this.seen.length ? this.seen.filter((s) => s.off <= PLACED).length / this.seen.length : 0,
        worst: this.seen.filter((s) => s.off > PLACED * 2).sort((a, b) => b.off - a.off).slice(0, 4),
      });
    }
  }

  const { percent } = AT.drills;
  AT.drills.CATALOG.preaim = {
    name: "Pre-aim", about: "Walk a route on the map and keep your crosshair where the next head will show. Scored the moment a bot appears.",
    onMap: true, create: (range, rand) => new PreaimDrill(range, rand), better: -1,
    value: (s) => (s.seen < 3 ? null : Math.round(s.off * 10) / 10), format: (v) => `${v}° off`,
    facts: (s) => [["Within 5 degrees", percent(s.placed)], ["Kills", `${s.hits} of ${s.seen}`], ["Times shot", String(s.died)],
      ["From sight to kill", s.pace === null ? "-" : `${s.pace.toFixed(1)} s`]],
    advice: (s) => (s.seen < 3 ? "Too few bots to score. Follow the green marker, the bots wait along the way."
      : s.onMove > 0.25 ? "Let go of the movement keys as soon as a bot appears, then click."
        : s.height < -2.5 ? "Your crosshair is too low. Keep it on the line where heads are, even while you walk."
          : s.height > 2.5 ? "Your crosshair is too high. Bring it down to head height while you walk."
            : s.off > 12 ? "Good height. Now look at the edge you are about to pass, not at the ground ahead of you."
              : s.off > PLACED ? "Close. Move the crosshair to the next corner before you reach it."
                : "Well placed. In a match, do this on every corner."),
  };

  AT.preaim = { PreaimDrill, walkway, ambush, sees, PLACED, SECONDS };
})(globalThis);
