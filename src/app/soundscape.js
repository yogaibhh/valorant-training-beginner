// Listens to a running drill and plays what you would hear: your steps and landings, the
// bot's steps and shots, reloads, flashes, and who won the round.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD } = AT.math;
  const STRIDE = 1.9;       // metres per step
  const LOUD_SPEED = 3.6;   // walking with Shift stays silent, like in the game
  const JUMP = 1;           // further than this in one frame is a new round, not a step

  function createSoundscape() {
    let was = null;

    const panOf = (range, p) => Math.sin(Math.atan2(p.x, p.z) - range.viewYaw * RAD) * 0.85;

    // Adds up running distance and says when a foot comes down.
    function footfall(walk, x, z, dt) {
      const moved = Math.hypot(x - walk.x, z - walk.z);
      walk.x = x;
      walk.z = z;
      if (moved > JUMP || moved / Math.max(dt, 0.001) < LOUD_SPEED) {
        if (moved < 0.001) walk.far = STRIDE * 0.7; // the first step comes early
        return false;
      }
      walk.far += moved;
      if (walk.far < STRIDE) return false;
      walk.far -= STRIDE;
      return true;
    }

    function start(job) {
      was = { drill: job.drill, me: { x: job.range.eyeX, z: job.range.eyeZ, far: STRIDE * 0.7 }, inAir: false, died: job.drill.died, bot: null, reloading: false, scoped: false, orb: null, hp: job.drill.hp, wins: job.drill.wins, losses: job.drill.losses };
      AT.sound.start();
      if (job.drill.gun) AT.sound.equip();
    }

    function update(job, gun, dt) {
      const { range, drill } = job;
      if (!was || was.drill !== drill) start(job);

      const inAir = range.eyeY > 0;
      const stepped = footfall(was.me, range.eyeX, range.eyeZ, dt);
      if ((stepped && !inAir) || (was.inAir && !inAir)) AT.sound.step();
      was.inAir = inAir;
      const enemy = drill.mind && range.bots[0];
      if (enemy) {
        const x = enemy.x + range.eyeX, z = enemy.z + range.eyeZ;
        if (!was.bot || was.bot.of !== enemy) was.bot = { of: enemy, x, z, far: STRIDE * 0.7 };
        if (footfall(was.bot, x, z, dt)) AT.sound.step({ pan: panOf(range, enemy), far: true });
      }

      if (gun.reloading && !was.reloading) AT.sound.reload(gun.id, drill.gun.reloadAt - job.clock);
      if (gun.scoped !== was.scoped) AT.sound.scope();
      was.reloading = gun.reloading;
      was.scoped = gun.scoped;

      if (range.orb && !was.orb) AT.sound.flashThrow({ pan: panOf(range, range.orb), seconds: drill.windup });
      if (!range.orb && was.orb) AT.sound.flashPop({ pan: panOf(range, was.orb), blind: range.blind > 0.9 });
      was.orb = range.orb;

      if (drill.hp < was.hp || drill.died > was.died) AT.sound.hurt();
      was.hp = drill.hp;
      was.died = drill.died;
      if (drill.wins > was.wins) AT.sound.won();
      if (drill.losses > was.losses) AT.sound.lost();
      [was.wins, was.losses] = [drill.wins, drill.losses];
    }

    // The bot in a duel carries a Vandal.
    function enemyShot(range) {
      AT.sound.shot("vandal", { far: true, pan: range.bots[0] ? panOf(range, range.bots[0]) : 0 });
    }

    return { update, enemyShot };
  }

  AT.createSoundscape = createSoundscape;
})(globalThis);
