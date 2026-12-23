// Listens to a running drill and plays what you would hear: your steps and landings, the
// bot's steps and shots, reloads, flashes, and who won the round.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD } = AT.math;
  const STRIDE = 1.9;       // metres per step
  const LOUD_SPEED = 3.6;   // walking with Shift stays silent, like in the game
  const BOT_LOUD = 2.5;     // bots never sneak
  const EARSHOT = 24;       // metres
  const JUMP = 1;           // further than this in one frame is a new round, not a step

  function createSoundscape() {
    let was = null;

    // Degrees from where you look, clockwise.
    const bearingOf = (range, p) => Math.atan2(p.x, p.z) / RAD - range.viewYaw;

    // Adds up running distance and says when a foot comes down.
    function footfall(walk, x, z, dt, loud = LOUD_SPEED) {
      const moved = Math.hypot(x - walk.x, z - walk.z);
      walk.x = x;
      walk.z = z;
      if (moved > JUMP || moved / Math.max(dt, 0.001) < loud) {
        if (moved < 0.001) walk.far = STRIDE * 0.7; // the first step comes early
        return false;
      }
      walk.far += moved;
      if (walk.far < STRIDE) return false;
      walk.far -= STRIDE;
      return true;
    }

    function start(job, gunId) {
      was = { drill: job.drill, me: { x: job.range.eyeX, z: job.range.eyeZ, far: STRIDE * 0.7 }, inAir: false, died: job.drill.died, bots: new Map(), reloading: false, scoped: false, gun: gunId, orb: null, hp: job.drill.hp, wins: job.drill.wins, losses: job.drill.losses };
      AT.sound.start();
      if (job.drill.gun) AT.sound.equip();
    }

    function update(job, gun, dt) {
      const { range, drill } = job;
      if (!was || was.drill !== drill) start(job, gun.id);

      const inAir = range.airborne;
      const stepped = footfall(was.me, range.eyeX, range.eyeZ, dt);
      if ((stepped && !inAir) || (was.inAir && !inAir)) AT.sound.step();
      was.inAir = inAir;
      if (drill.hp !== undefined) for (const enemy of range.bots) {
        const x = enemy.x + range.eyeX, z = enemy.z + range.eyeZ;
        if (!was.bots.has(enemy)) was.bots.set(enemy, { x, z, far: STRIDE * 0.7 });
        const heard = footfall(was.bots.get(enemy), x, z, dt, BOT_LOUD);
        const far = Math.hypot(enemy.x, enemy.z);
        if (heard && far < EARSHOT) AT.sound.step({ bearing: bearingOf(range, enemy), far });
      }

      if (gun.reloading && !was.reloading) AT.sound.reload(gun.id, drill.gun.reloadAt - job.clock);
      if (gun.scoped !== was.scoped) AT.sound.scope();
      if (gun.id !== was.gun) AT.sound.equip();
      was.gun = gun.id;
      was.reloading = gun.reloading;
      was.scoped = gun.scoped;

      for (const { name, place, extra } of drill.noises ? drill.noises.splice(0) : []) {
        const p = place && { x: place.x - range.eyeX, z: place.z - range.eyeZ };
        AT.sound[name](p && { bearing: bearingOf(range, p), far: Math.hypot(p.x, p.z), ...extra });
      }

      // Flashes from abilities report themselves, only the flash drill needs this.
      if (!drill.belt && range.orb && !was.orb) AT.sound.flashThrow({ bearing: bearingOf(range, range.orb), seconds: drill.windup });
      if (!drill.belt && !range.orb && was.orb) AT.sound.flashPop({ bearing: bearingOf(range, was.orb), blind: range.blind > 0.9 });
      was.orb = range.orb;

      if (drill.hp < was.hp || drill.died > was.died) AT.sound.hurt();
      was.hp = drill.hp;
      was.died = drill.died;
      if (drill.wins > was.wins) AT.sound.won();
      if (drill.losses > was.losses) AT.sound.lost();
      [was.wins, was.losses] = [drill.wins, drill.losses];
    }

    // Bots carry a Vandal, unless they say otherwise.
    function enemyShot(range, bot) {
      AT.sound.shot(bot.gun || "vandal", { far: true, bearing: bearingOf(range, bot), gain: bot.away ? 1.25 / (1 + bot.away / 18) : 1 });
    }

    return { update, enemyShot };
  }

  AT.createSoundscape = createSoundscape;
})(globalThis);
