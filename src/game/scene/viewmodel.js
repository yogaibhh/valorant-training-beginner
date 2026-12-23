// How the held gun moves: sway, walking bob, recoil, reload and aiming down.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { unit } = AT.mesh;
  const HIP = [0.17, -0.2, 0.42];
  const PISTOL_HIP = [0.12, -0.155, 0.5]; // held out in front

  class ViewModel {
    constructor() {
      Object.assign(this, { kick: 0, side: 0, down: 0, aim: 0, swayX: 0, swayY: 0, bob: 0, walk: 0, hop: 0, eyeY: 0, id: null, flashAge: 9 });
    }

    shot(strength) {
      this.kick = Math.min(1.6, this.kick + strength);
      this.side = (Math.random() - 0.5) * strength;
      this.flashAge = 0;
      this.flashTurn = Math.random() * 3;
    }

    update(range, gun, dt) {
      if (gun.id !== this.id) {
        this.id = gun.id;
        this.down = 1;
      }
      const ease = (rate) => 1 - Math.exp(-dt * rate);
      if (this.yaw === undefined) [this.yaw, this.pitch] = [range.yaw, range.pitch];
      const turn = (v) => Math.max(-6, Math.min(6, v));
      this.swayX += (turn(range.yaw - this.yaw) - this.swayX) * ease(18);
      this.swayY += (turn(range.pitch - this.pitch) - this.swayY) * ease(18);
      [this.yaw, this.pitch] = [range.yaw, range.pitch];
      this.kick *= Math.exp(-dt * 15);
      this.side *= Math.exp(-dt * 12);
      this.down += ((gun.reloading ? 1 : 0) - this.down) * ease(gun.reloading ? 9 : 11);
      this.aim += ((gun.scoped ? 1 : 0) - this.aim) * ease(22);
      const pace = range.airborne ? 0 : Math.min(1, Math.hypot(range.wish, range.wishAhead));
      this.walk += (pace - this.walk) * ease(10);
      const rise = Math.max(-5, Math.min(5, (range.eyeY - this.eyeY) / Math.max(dt, 0.001)));
      this.hop += (rise - this.hop) * ease(14);
      this.eyeY = range.eyeY;
      this.bob += dt * 9.5;
      this.flashAge += dt;
    }

    // Model matrix that puts the gun in front of a camera with these axes.
    matrix(gun, right, up, ahead) {
      const shape = AT.guns.SHAPES[gun.id];
      const hip = shape.hold <= 1 ? PISTOL_HIP : HIP;
      const free = 1 - this.aim;
      const sight = AT.guns.bounds(shape).y1 / 100;
      const mix = (a, b) => a * free + b * this.aim;
      const x = mix(hip[0], 0) + free * (Math.sin(this.bob) * 0.006 * this.walk - this.swayX * 0.004);
      const y = mix(hip[1], -sight - 0.012) + free * (-Math.abs(Math.cos(this.bob)) * 0.006 * this.walk - this.swayY * 0.004) - 0.07 * this.down + 0.006 * this.kick - 0.006 * this.hop * free;
      const z = mix(hip[2], 0.26) - 0.05 * this.kick;
      const lift = 0.07 * this.kick * (0.35 + 0.65 * free) - 0.4 * this.down;
      const turn = -0.055 * free + 0.03 * this.side - this.swayX * 0.006 * free;
      const roll = 0.35 * this.down + 0.05 * free;
      // Barrel, up and side axes in camera space.
      const f = unit([Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)]);
      const s0 = unit([f[2], 0, -f[0]]);
      const u0 = AT.mesh.cross(f, s0);
      const c = Math.cos(roll), n = Math.sin(roll);
      const s = s0.map((v, i) => v * c - u0[i] * n);
      const u = u0.map((v, i) => v * c + s0[i] * n);
      const world = (v) => [0, 1, 2].map((i) => right[i] * v[0] + up[i] * v[1] + ahead[i] * v[2]);
      return AT.mesh.frame(world(f), world(u), world(s), world([x, y, z]));
    }
  }

  AT.ViewModel = ViewModel;
})(globalThis);
