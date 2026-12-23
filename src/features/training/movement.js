// Movement drills: move, stop, then shoot or answer.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, median, shuffle } = AT.math;
  const { makeBot, FLOOR } = AT.world;
  const COVER = { z: 4, half: 1, top: 1.2 };
  const COVER_AREA = { side: 5, back: 2.5, ahead: 1.2 };
  const DEPTH = 11;        // distance of the bots behind the cover

  class MovingDrill {
    constructor(range, rand, seconds) {
      Object.assign(this, { range, rand, seconds, time: 0, done: false, heads: 0, shots: 0, moving: 0, hint: null });
      this.walker = new AT.Walker(range);
    }

    say(text) {
      this.hint = { text, until: this.time + 0.8 };
    }

    update(dt, now) {
      if (this.done) return;
      this.time = now;
      this.range.hurt = Math.max(0, this.range.hurt - dt * 2.5);
      if (now >= this.seconds) {
        this.done = true;
        return;
      }
      this.walker.step(dt);
      this.tick(dt, now);
    }

    tick() {}

    get steady() {
      return this.walker.steady;
    }

    // Shared shooting rule: a shot fired on the move never counts.
    fire(now) {
      this.shots++;
      if (!this.steady) {
        this.moving++;
        this.say(this.walker.airborne ? "In the air" : "Still moving");
        return null;
      }
      const bot = this.range.bots[0];
      return bot ? this.range.aimedAt(bot) : null;
    }

    // The player stood in the open for too long.
    shotDown(text) {
      this.died++;
      this.exposed = 0;
      this.range.hurt = 1;
      this.say(text);
    }

    get remaining() {
      return Math.max(0, this.seconds - this.time);
    }

    summary() {
      return {
        hits: this.heads,
        onMove: this.shots ? this.moving / this.shots : 0,
        pace: this.times && this.times.length ? median(this.times) : null,
        died: this.died || 0,
        right: this.right || 0,
        wrong: this.wrong || 0,
      };
    }
  }

  // Open ground: change position before every kill.
  class StrafeDrill extends MovingDrill {
    constructor(...args) {
      super(...args);
      this.times = [];
      this._spawn(0);
      this.from = null; // the first shot is free
    }

    _spawn(now) {
      this.born = now;
      this.from = { x: this.range.eyeX, z: this.range.eyeZ };
      this.range.bots = [makeBot(between(this.rand, -26, 26), between(this.rand, 9, 13), { crouch: this.rand() < 0.15 })];
    }

    get shifted() {
      return this.from === null || Math.hypot(this.range.eyeX - this.from.x, this.range.eyeZ - this.from.z) >= StrafeDrill.STEP;
    }

    shoot(now) {
      if (this.done) return null;
      const hit = this.fire(now);
      if (hit !== "head") return hit;
      if (!this.shifted) {
        this.say("Move first");
        return null;
      }
      this.heads++;
      this.times.push(now - this.born);
      this._spawn(now);
      return hit;
    }
  }
  StrafeDrill.STEP = 1;

  // How many bots are in view, for the drills that ask.
  const seenBots = (range) => range.bots.filter((b) => range.canSee(b)).length;

  // Offsets are where a bot sits behind the cover as seen from here: 0 is the
  // middle, 1 is the edge.
  function hideBehindCover(range, offsets) {
    const wall = range.walls[0];
    const depth = DEPTH - range.eyeZ;
    range.bots = offsets.map((u) =>
      Object.assign(makeBot(0, depth), { x: ((wall.x + u * wall.half) * depth) / wall.z, feet: FLOOR }));
  }

  // Step out, stop, shoot. Standing in the open too long gets you shot.
  class PeekDrill extends MovingDrill {
    constructor(...args) {
      super(...args);
      this.times = [];
      this.died = 0;
      this.walker.area = COVER_AREA;
      this.range.walls = [Object.assign({ x: 0 }, COVER)];
      this._spawn();
    }

    _spawn() {
      this.exposed = 0;
      hideBehindCover(this.range, [between(this.rand, -0.6, 0.6)]);
    }

    tick(dt) {
      if (!this.range.canSee(this.range.bots[0])) return;
      this.exposed += dt;
      if (this.exposed > PeekDrill.PATIENCE) {
        this.shotDown("Shot, too long in the open");
        this._spawn();
      }
    }

    shoot(now) {
      if (this.done) return null;
      const hit = this.fire(now);
      if (hit === "head") {
        this.heads++;
        this.times.push(this.exposed);
        this._spawn();
      }
      return hit;
    }
  }
  PeekDrill.PATIENCE = 1.6;

  // Look, get out of sight, then answer how many you saw.
  class CountDrill extends MovingDrill {
    constructor(...args) {
      super(...args);
      Object.assign(this, { right: 0, wrong: 0, died: 0 });
      this.setUp();
      this._spawn();
    }

    _spawn() {
      this.exposed = 0;
      this.looked = false;
      this.place(1 + Math.floor(this.rand() * 3));
    }

    tick(dt) {
      if (!seenBots(this.range)) {
        if (this.forgives) this.exposed = 0;
        return;
      }
      this.looked = true;
      this.exposed += dt;
      if (this.exposed > this.patience) {
        this.shotDown(this.words.shot);
        this._spawn();
      }
    }

    answer(n) {
      if (this.done) return;
      if (!this.looked) return this.say(this.words.look);
      if (seenBots(this.range)) return this.say(this.words.hide);
      const ok = n === this.range.bots.length;
      this.say(ok ? "Correct" : `Wrong, there were ${this.range.bots.length}`);
      if (ok) this.right++;
      else this.wrong++;
      this.heads = this.right;
      this._spawn();
    }

    shoot() {
      this.say("Do not shoot, answer with 1 to 3");
      return null;
    }
  }

  // Jiggle peek around the side of a wall.
  class InfoDrill extends CountDrill {
    setUp() {
      this.patience = 0.9;
      this.forgives = true; // hiding resets the clock
      this.words = { look: "Peek first", hide: "Hide first, then answer", shot: "Shot, get back faster" };
      this.walker.area = COVER_AREA;
      this.range.walls = [Object.assign({ x: 0 }, COVER)];
    }

    place(count) {
      hideBehindCover(this.range, shuffle([-0.5, 0, 0.5], this.rand).slice(0, count));
    }
  }

  // Jump to look over a wall that is too wide to walk around.
  class JumpDrill extends CountDrill {
    setUp() {
      this.patience = 1.5; // about three jumps
      this.words = { look: "Jump first", hide: "Land first, then answer", shot: "Shot, too many jumps" };
      this.walker.area = { side: 2.5, back: 2, ahead: 1.6 };
      this.range.walls = [{ x: 0, z: 2.6, half: 7, top: 0.35 }];
    }

    place(count) {
      const { rand, range } = this;
      range.bots = shuffle([-2.4, 0, 2.4], rand).slice(0, count).map((x) =>
        Object.assign(makeBot(0, 13 - range.eyeZ), { x: x + between(rand, -0.5, 0.5) - range.eyeX }));
    }
  }

  const percent = AT.drills.percent;
  const seconds = (x) => (x === null ? "-" : `${x.toFixed(1)} s`);
  const stopTip = "Let go of the movement keys, let the crosshair settle, then click.";

  Object.assign(AT.drills.CATALOG, {
    strafe: {
      name: "Strafe and shoot", about: "Move in any direction, stop, shoot the head, move again.",
      create: (range, rand) => new StrafeDrill(range, rand, 60), better: 1,
      value: (s) => s.hits, format: (v) => `${v} kills`,
      facts: (s) => [["Shots while moving", percent(s.onMove)], ["Time per target", seconds(s.pace)]],
      advice: (s) => (s.onMove > 0.25 ? stopTip : !s.hits
        ? "Nothing landed yet. Take one step, let go of the keys, then aim at the head slowly."
        : "Clean stops. Try to shorten the gap between stopping and shooting."),
    },
    peek: {
      name: "Wall peek", about: "Swing out with A or D, stop, shoot. Stay out too long and you get shot.",
      create: (range, rand) => new PeekDrill(range, rand, 60), better: 1,
      value: (s) => s.hits, format: (v) => `${v} kills`,
      facts: (s) => [["Times shot", String(s.died)], ["Shots while moving", percent(s.onMove)], ["Exposed before the kill", seconds(s.pace)]],
      advice: (s) => (s.onMove > 0.25 ? stopTip : s.died >= s.hits
        ? "Before you swing, put the crosshair at head height on the edge of the wall."
        : "Good. Swing out only a little, just enough to see the head."),
    },
    info: {
      name: "Info peek", about: "Peek briefly, hide again, then press 1, 2 or 3 for the number of enemies.",
      create: (range, rand) => new InfoDrill(range, rand, 60), better: 1, silent: true,
      value: (s) => Math.max(0, s.right - s.wrong), format: (v) => `${v} points`,
      facts: (s) => [["Correct", String(s.right)], ["Wrong", String(s.wrong)], ["Times shot", String(s.died)]],
      advice: (s) => (!s.right
        ? "None correct yet. Move out until you see the enemies, get back behind the wall, then press the number."
        : s.died > s.right / 3
        ? "Tap A or D, then press the opposite key right away."
        : "Safe peeks. In a match, use this to get info without taking a duel."),
    },
    jump: {
      name: "Jump peek", about: "Jump with Space to look over the wall, land, then press 1, 2 or 3 for the number of enemies.",
      create: (range, rand) => new JumpDrill(range, rand, 45), better: 1, silent: true,
      value: (s) => Math.max(0, s.right - s.wrong), format: (v) => `${v} points`,
      facts: (s) => [["Correct", String(s.right)], ["Wrong", String(s.wrong)], ["Times shot", String(s.died)]],
      advice: (s) => (!s.right
        ? "None correct yet. Jump, look across the whole width, land, then press the number."
        : s.wrong > s.right / 3
        ? "Pick one point to look at before you jump, and count from left to right."
        : "Good reads. In a match, use this to check a choke without giving anyone an easy shot."),
    },
  });

  AT.movement = { MovingDrill, StrafeDrill, PeekDrill, InfoDrill, JumpDrill };
})(globalThis);
