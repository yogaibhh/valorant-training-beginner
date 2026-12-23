// The shooting range: camera, bots, cover and hit tests. No drawing here.
// Units are metres, eye at the origin, x right, y up, z forward.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, clamp } = AT.math;

  const FLOOR = -1.6;
  const HEAD_R = 0.13;
  const STAND = 1.6;
  const CROUCH = 1.15;

  class Range {
    constructor(sens) {
      this.degreesPerCount = AT.sensitivity.DEGREES_PER_COUNT * sens;
      this.yaw = 0;
      this.pitch = 0;
      this.bots = [];
      this.walls = []; // { x, z, half, top }: upright panels facing the player
      this.marks = []; // bullet holes: { x, y, z, hit }
      this.kickYaw = 0; // recoil, on top of where the player aims
      this.kickPitch = 0;
      this.zoom = 1;
      this.scopedSens = 1;
      this.eyeX = 0;   // how far the player has strafed
      this.orb = null; // a flash in the air: { x, y, z }
      this.blind = 0;  // 1 when flashed, fades to 0
      this.hurt = 0;   // 1 right after being hit, fades to 0
      this.wish = 0;   // -1 while holding A, 1 while holding D
    }

    look(dx, dy) {
      const k = this.zoom > 1 ? (this.degreesPerCount * this.scopedSens) / this.zoom : this.degreesPerCount;
      this.yaw += dx * k;
      this.pitch = clamp(this.pitch - dy * k, -89, 89);
    }

    // The player stays at the origin, so walking moves everything else.
    strafe(dx) {
      this.eyeX += dx;
      this.bots.forEach((b) => (b.x -= dx));
      this.walls.forEach((w) => (w.x -= dx));
      this.marks.forEach((m) => (m.x -= dx));
    }

    // Is the bot's head visible from here, wherever the crosshair is?
    canSee(bot) {
      return !this._behindWall({ x: bot.x, y: headY(bot), z: bot.z }, bot);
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
      let distance = 23.5; // arena wall
      for (const w of this.walls) {
        if (d.z <= 0) continue;
        const t = w.z / d.z;
        if (t < distance && Math.abs(d.x * t - w.x) < w.half && d.y * t < w.top) distance = t;
      }
      if (d.y < 0) distance = Math.min(distance, FLOOR / d.y);
      for (const bot of this.bots) {
        const hit = this._zone(d, bot);
        const far = Math.hypot(bot.x, bot.z);
        if (!hit || far > distance) continue;
        zone = hit;
        struck = bot;
        distance = far / Math.hypot(d.x, d.z);
      }
      return { zone, bot: struck, yaw, pitch, point: { x: d.x * distance, y: d.y * distance, z: d.z * distance } };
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
      if (angleTo(d, bot) < headRadius(bot)) return "head";
      const h = Math.hypot(bot.x, bot.z);
      const ux = bot.x / h;
      const uz = bot.z / h;
      const facing = d.x * ux + d.z * uz;
      if (facing <= 0) return null;
      const t = h / facing;
      const side = d.x * t * uz - d.z * t * ux;
      const y = d.y * t;
      if (Math.abs(side) > 0.22 || y < bot.feet || y > headY(bot)) return null;
      return y < bot.feet + bot.height * 0.48 ? "leg" : "body";
    }

    // Degrees between the crosshair and the middle of the head.
    headAngle(bot) {
      return angleTo(this.forward(), bot);
    }

    _behindWall(d, bot) {
      return this.walls.some((w) => {
        if (d.z <= 0 || bot.z < w.z) return false;
        const t = w.z / d.z;
        return Math.abs(d.x * t - w.x) < w.half && d.y * t < w.top;
      });
    }
  }

  function angleTo(d, bot) {
    const y = headY(bot);
    const cos = (d.x * bot.x + d.y * y + d.z * bot.z) / Math.hypot(bot.x, y, bot.z);
    return Math.acos(clamp(cos, -1, 1)) / RAD;
  }

  const headY = (bot) => bot.feet + bot.height;
  const headRadius = (bot) => Math.asin(HEAD_R / Math.hypot(bot.x, headY(bot), bot.z)) / RAD;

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

  AT.Range = Range;
  AT.world = { FLOOR, HEAD_R, headY, headRadius, makeBot };
})(globalThis);
