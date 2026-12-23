// The shooting range: camera, bots, cover and hit tests. No drawing here.
// Units are metres, x right, y up, z forward. The player stays at x 0, z 0 and
// everything else moves; only the eye goes up and down, by eyeY.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, clamp } = AT.math;

  const FLOOR = -1.6;
  const HEAD_R = 0.13;
  const STAND = 1.6;
  const CROUCH = 1.15;
  const ARENA = 23.5; // metres from the middle of the yard to its wall

  class Range {
    constructor(sens) {
      this.degreesPerCount = AT.sensitivity.DEGREES_PER_COUNT * sens;
      this.yaw = 0;
      this.pitch = 0;
      this.bots = [];
      this.level = null; // a whole map to walk through, instead of the yard
      this.walls = []; // { x, z, half, top }: upright panels facing the player
      this.marks = []; // bullet holes: { x, y, z, hit }
      this.kickYaw = 0; // recoil, on top of where the player aims
      this.kickPitch = 0;
      this.zoom = 1;
      this.scopedSens = 1;
      this.eyeX = 0;   // how far the player has walked from the start
      this.eyeZ = 0;
      this.eyeY = 0;   // above or below standing height
      this.goal = null; // a marker on the ground: { x, z }
      this.smokes = []; // map metres: { x, y, z, radius }, they block sight but not bullets
      this.scene = null; // what abilities and the spike look like right now
      this.orb = null; // a flash in the air: { x, y, z }
      this.blind = 0;  // 1 when flashed, fades to 0
      this.hurt = 0;   // 1 right after being hit, fades to 0
      this.wish = 0;      // -1 while holding A, 1 while holding D
      this.wishAhead = 0; // -1 while holding S, 1 while holding W
      this.wantDuck = false;
      this.wantJump = false;
      this.wantUse = false; // planting
      this.airborne = false;
    }

    look(dx, dy) {
      const k = this.zoom > 1 ? (this.degreesPerCount * this.scopedSens) / this.zoom : this.degreesPerCount;
      this.yaw += dx * k;
      this.pitch = clamp(this.pitch - dy * k, -89, 89);
    }

    move(dx, dz) {
      this.eyeX += dx;
      this.eyeZ += dz;
      for (const things of [this.bots, this.walls, this.marks, this.goal ? [this.goal] : []]) {
        for (const t of things) {
          t.x -= dx;
          t.z -= dz;
        }
      }
    }

    // Is the bot's head visible from here, wherever the crosshair is?
    canSee(bot) {
      const d = { x: bot.x, y: headY(bot) - this.eyeY, z: bot.z };
      return !this._behindWall(d, bot) && !this.smokes.some((s) => this._throughSmoke(d, s));
    }

    get viewYaw() {
      return this.yaw + this.kickYaw;
    }

    get viewPitch() {
      return this.pitch + this.kickPitch;
    }

    // Follow one bullet that leaves this many degrees off the crosshair.
    trace(offYaw, offPitch) {
      const yaw = this.viewYaw + (offYaw || 0);
      const pitch = this.viewPitch + (offPitch || 0);
      const d = this.forward(yaw, pitch);
      let zone = null;
      let struck = null;
      let distance = this.level ? this._toLevel(d) : this._toArena(d);
      for (const w of this.walls) {
        const t = this._toWall(d, w);
        if (t !== null && t < distance) distance = t;
      }
      if (d.y < 0) distance = Math.min(distance, (FLOOR - this.eyeY) / d.y);
      for (const bot of this.bots) {
        const hit = this._zone(d, bot);
        const far = toBot(d, bot);
        if (!hit || far > distance) continue;
        zone = hit;
        struck = bot;
        distance = far;
      }
      return { zone, bot: struck, yaw, pitch, point: { x: d.x * distance, y: d.y * distance + this.eyeY, z: d.z * distance } };
    }

    forward(yaw, pitch) {
      const y = (yaw === undefined ? this.viewYaw : yaw) * RAD;
      const p = (pitch === undefined ? this.viewPitch : pitch) * RAD;
      return { x: Math.sin(y) * Math.cos(p), y: Math.sin(p), z: Math.cos(y) * Math.cos(p) };
    }

    // What the crosshair is on: "head", "body" or null.
    aimedAt(bot) {
      const d = this.forward();
      if (this._behindWall(d, bot)) return null;
      const zone = this._zone(d, bot);
      return zone === "leg" ? "body" : zone;
    }

    // "head", "body", "leg" or null for a ray, ignoring walls.
    _zone(d, bot) {
      if (this._angleTo(d, bot) < headRadius(bot, this.eyeY)) return "head";
      const h = Math.hypot(bot.x, bot.z);
      const ux = bot.x / h;
      const uz = bot.z / h;
      const facing = d.x * ux + d.z * uz;
      if (facing <= 0) return null;
      const t = h / facing;
      const side = d.x * t * uz - d.z * t * ux;
      const y = d.y * t + this.eyeY;
      if (Math.abs(side) > 0.22 || y < bot.feet || y > headY(bot)) return null;
      return y < bot.feet + bot.height * 0.48 ? "leg" : "body";
    }

    // Degrees between the crosshair and the middle of the head.
    headAngle(bot) {
      return this._angleTo(this.forward(), bot);
    }

    // Does the line from the eye along all of d pass through this ball?
    _throughSmoke(d, s) {
      const x = s.x - this.eyeX, y = s.y + FLOOR - this.eyeY, z = s.z - this.eyeZ;
      const t = clamp((x * d.x + y * d.y + z * d.z) / (d.x * d.x + d.y * d.y + d.z * d.z), 0, 1);
      return Math.hypot(d.x * t - x, d.y * t - y, d.z * t - z) < s.radius;
    }

    _behindWall(d, bot) {
      const far = toBot(d, bot);
      if (this.level && this._toLevel(d) < far) return true;
      return this.walls.some((w) => {
        const t = this._toWall(d, w);
        return t !== null && t < far;
      });
    }

    // Distance along a ray to a wall panel, or null if it goes past.
    _toWall(d, w) {
      const t = w.z / d.z;
      return t > 0 && Math.abs(d.x * t - w.x) < w.half && this.eyeY + d.y * t < w.top ? t : null;
    }

    // In lengths of d, like the other distances here.
    _toLevel(d) {
      return this.level.ray({ x: this.eyeX, y: this.eyeY - FLOOR, z: this.eyeZ }, d);
    }

    // Distance to the round outer wall, from wherever the player stands.
    _toArena(d) {
      const flat = d.x * d.x + d.z * d.z;
      const along = d.x * this.eyeX + d.z * this.eyeZ;
      const room = ARENA * ARENA - this.eyeX ** 2 - this.eyeZ ** 2;
      return (Math.sqrt(along * along + flat * room) - along) / flat;
    }

    _angleTo(d, bot) {
      const y = headY(bot) - this.eyeY;
      const cos = (d.x * bot.x + d.y * y + d.z * bot.z) / Math.hypot(bot.x, y, bot.z);
      return Math.acos(clamp(cos, -1, 1)) / RAD;
    }
  }

  const toBot = (d, bot) => Math.hypot(bot.x, bot.z) / Math.hypot(d.x, d.z);
  const headY = (bot) => bot.feet + bot.height;
  const headRadius = (bot, eyeY) => Math.asin(HEAD_R / Math.hypot(bot.x, headY(bot) - (eyeY || 0), bot.z)) / RAD;

  function makeBot(yaw, distance, options) {
    const o = options || {};
    return {
      x: Math.sin(yaw * RAD) * distance,
      z: Math.cos(yaw * RAD) * distance,
      feet: FLOOR + (o.crate || 0),
      crate: o.crate || 0,
      height: o.crouch ? CROUCH : STAND,
    };
  }

  // The yard with its panels, for code that expects a map to look through.
  // panels: like range.walls, but measured from the middle of the yard.
  const yardLevel = (panels) => ({
    panels,
    ray(o, d) {
      let best = Infinity;
      for (const w of panels) {
        const t = (w.z - o.z) / d.z;
        if (t > 0 && t < best && Math.abs(o.x + d.x * t - w.x) < w.half && o.y + d.y * t < w.top - FLOOR) best = t;
      }
      return best;
    },
  });

  AT.Range = Range;
  AT.yardLevel = yardLevel;
  AT.world = { FLOOR, STAND, HEAD_R, headY, headRadius, makeBot };
})(globalThis);
