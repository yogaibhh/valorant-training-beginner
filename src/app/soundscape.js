// Listens to a running drill and plays what you would hear: your steps and landings, the
// bot's steps and shots, reloads, flashes, and who won the round.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD } = AT.math;
  const { Feet, REACH, ofGun, loudness } = AT.hearing;
  const BOT_LOUD = 2.5;     // bots never sneak

  function createSoundscape() {
    let was = null;

    // Degrees from where you look, clockwise.
    const bearingOf = (range, p) => Math.atan2(p.x, p.z) / RAD - range.viewYaw;

    // How much of a sound gets through. Only maps are big enough for sounds to fade out.
    const fadeOf = (range, reach, far) => (range.level ? loudness(reach, far) : 1);

    function start(job, gunId) {
      was = { drill: job.drill, me: new Feet(job.range.eyeX, job.range.eyeZ), inAir: false, died: job.drill.died, bots: new Map(), reloading: false, scoped: false, gun: gunId, orb: null, hp: job.drill.hp, wins: job.drill.wins, losses: job.drill.losses };
      AT.sound.start();
      if (job.drill.gun) AT.sound.equip();
    }

    function update(job, gun, dt) {
      const { range, drill } = job;
      if (!was || was.drill !== drill) start(job, gun.id);

      const inAir = range.airborne;
      const stepped = was.me.step(range.eyeX, range.eyeZ, dt);
      if ((stepped && !inAir) || (was.inAir && !inAir)) AT.sound.step();
      was.inAir = inAir;
      if (drill.hp !== undefined) for (const enemy of range.bots) {
        const x = enemy.x + range.eyeX, z = enemy.z + range.eyeZ;
        if (!was.bots.has(enemy)) was.bots.set(enemy, new Feet(x, z, BOT_LOUD));
        const heard = was.bots.get(enemy).step(x, z, dt);
        const far = Math.hypot(enemy.x, enemy.z), fade = fadeOf(range, REACH.step, far);
        if (heard && fade) AT.sound.step({ bearing: bearingOf(range, enemy), far, fade });
      }

      if (gun.reloading && !was.reloading) AT.sound.reload(gun.id, drill.gun.reloadAt - job.clock);
      if (gun.scoped !== was.scoped) AT.sound.scope();
      if (gun.id !== was.gun) AT.sound.equip();
      was.gun = gun.id;
      was.reloading = gun.reloading;
      was.scoped = gun.scoped;

      for (const { name, place, extra } of drill.noises ? drill.noises.splice(0) : []) {
        const p = place && { x: place.x - range.eyeX, z: place.z - range.eyeZ };
        if (!p) {
          AT.sound[name]();
          continue;
        }
        const far = Math.hypot(p.x, p.z), fade = fadeOf(range, REACH[name], far);
        if (fade) AT.sound[name]({ bearing: bearingOf(range, p), far, fade, ...extra });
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
      const gun = bot.gun || "vandal", fade = fadeOf(range, ofGun(gun), Math.hypot(bot.x, bot.z));
      if (fade) AT.sound.shot(gun, { far: true, bearing: bearingOf(range, bot), gain: fade * (bot.away ? 1.25 / (1 + bot.away / 18) : 1) });
    }

    return { update, enemyShot };
  }

  AT.createSoundscape = createSoundscape;
})(globalThis);
