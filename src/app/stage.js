// Runs sets on the full-screen stage: countdown, game loop, pause.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const $ = (id) => document.getElementById(id);
  const COUNTDOWN = 3;

  const canvas = $("view");
  const renderer = AT.createRenderer(canvas, $("overlay"));
  const hud = AT.createHud();
  const heard = AT.createSoundscape();
  let job = null; // { sets, index, onEnd, range, drill, clock, countdown, paused }
  let last = 0;
  let flash = null;

  const pointer = AT.createPointer(canvas, {
    onRaw: (raw) => AT.store.save({ raw }),
    onLock(locked) {
      if (!job) return;
      job.paused = !locked;
      held.clear();
      if (job.drill && job.drill.release) job.drill.release();
      last = performance.now();
      showNotice();
    },
    onMove(dx, dy) {
      if (!job || job.paused) return;
      if (job.slide) job.slide.move(dx, dy);
      else job.range.look(dx, dy);
    },
    onShoot() {
      if (!job || job.paused || job.slide || job.countdown > 0) return;
      const now = job.clock + (performance.now() - last) / 1000;
      if (job.drill.press) {
        const before = job.range.bots.slice();
        const result = job.drill.press(now);
        if (!result && job.drill.gun.ammo === 0) AT.sound.empty();
        gunFeedback(result, before);
        return;
      }
      if (job.set.silent) {
        job.drill.shoot(now);
        return;
      }
      const before = job.range.bots.slice();
      const hit = job.drill.shoot(now);
      AT.sound.shot(gunInHand().id);
      renderer.shot(job.range, gunInHand(), hit);
      if (hit) landed(hit, before);
    },
    onRelease() {
      if (job && job.drill && job.drill.release) job.drill.release();
    },
    onScope() {
      if (job && !job.paused && job.drill && job.drill.scope) job.drill.scope();
    },
  });

  // The gun on screen: the drill's own, or your main gun in plain aim drills.
  const QUIET = ["ghost", "phantom", "spectre"];
  function gunInHand() {
    if (job.slide) return null;
    const id = job.set.gun || AT.store.data.mainGun;
    const g = job.drill && job.drill.gun;
    return { id, quiet: QUIET.includes(id), reloading: Boolean(g && g.reloadAt !== null), scoped: Boolean(g && g.scoped) };
  }

  function gunFeedback(result, before) {
    if (!result) return;
    AT.sound.shot(gunInHand().id);
    renderer.shot(job.range, gunInHand(), result !== "shot");
    if (result !== "shot") landed(result, before);
  }

  // A bullet hit. If a bot is gone because of it, that was a kill.
  function landed(kind, before) {
    flash = { kind, until: performance.now() + 100 };
    if (before.some((b) => !job.range.bots.includes(b))) {
      job.streak++;
      AT.sound.kill(job.streak, kind);
      if (kind === "head") AT.sound.hit(kind);
      hud.kill(kind, gunInHand().id, job.streak);
    } else AT.sound.hit(kind);
  }

  // A and D strafe, 1 to 3 answer the info drill.
  const held = new Set();
  let walking = false; // Shift
  const SIDE = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
  function onKey(event, down) {
    if (!job || job.slide) return;
    if (event.key === "Shift") walking = down;
    else if (event.code === "KeyR" && down && !job.paused && job.drill && job.drill.reload) job.drill.reload(job.clock);
    else if (SIDE[event.code]) {
      event.preventDefault();
      if (down) held.add(event.code);
      else held.delete(event.code);
    } else if (down && !event.repeat && !job.paused && job.drill && job.drill.answer && /^(Digit|Numpad)[1-3]$/.test(event.code)) {
      job.drill.answer(Number(event.code.slice(-1)));
    }
  }
  const side = () => Math.sign([...held].reduce((s, code) => s + SIDE[code], 0));
  document.addEventListener("keydown", (e) => onKey(e, true));
  document.addEventListener("keyup", (e) => onKey(e, false));
  window.addEventListener("blur", () => { held.clear(); walking = false; });

  // Each set: { title, text, sens, create(range) -> drill, onDone(drill) }
  function run(sets, onEnd) {
    if (!renderer) return;
    job = { sets, index: -1, onEnd, paused: true };
    openStage();
    renderer.resize();
    nextSet();
    resume();
    requestAnimationFrame(frame);
  }

  function openStage() {
    $("stage").hidden = false;
    document.body.dataset.stage = "on";
    hud.clear();
  }

  function nextSet() {
    job.index++;
    if (job.index >= job.sets.length) {
      const end = job.onEnd;
      close();
      end();
      return;
    }
    const set = (job.set = job.sets[job.index]);
    job.range = new AT.Range(set.sens);
    job.range.scopedSens = AT.store.data.scoped;
    job.drill = null;
    job.clock = 0;
    job.streak = 0;
    hud.clear();
    job.countdown = COUNTDOWN;
    job.beep = COUNTDOWN + 1;
    showNotice();
  }

  // Free slide used to measure DPI: collects raw counts until the mouse rests.
  function slide(onResult) {
    let x = 0, y = 0, lastMove = 0;
    job = { paused: true, range: new AT.Range(0.2), index: 0, countdown: 0, onEnd() {} };
    job.slide = {
      move(dx, dy) { x += dx; y += dy; lastMove = performance.now(); },
      finished: () => Math.hypot(x, y) > 150 && performance.now() - lastMove > 1500,
      done() { const counts = Math.hypot(x, y); close(); onResult(counts); },
    };
    openStage();
    renderer.resize();
    resume();
    showNotice();
    requestAnimationFrame(frame);
  }

  function resume() {
    pointer.lock().catch(() => showNotice("The mouse is not locked yet. Wait a moment, then click Resume."));
  }

  function close() {
    job = null;
    flash = null;
    $("stage").hidden = true;
    delete document.body.dataset.stage;
    if (pointer.locked()) pointer.unlock();
  }

  function showNotice(problem) {
    if (!job) return;
    const paused = job.paused;
    $("notice").hidden = !paused && !job.slide && job.countdown <= 0;
    $("notice-actions").hidden = !paused;
    $("notice-count").textContent = !paused && !job.slide && job.countdown > 0 ? Math.ceil(job.countdown) : "";
    if (paused) {
      $("notice-title").textContent = "Paused";
      $("notice-text").textContent = problem || "Click Resume to play. Esc pauses again.";
    } else if (job.slide) {
      $("notice-title").textContent = "Slide the mouse 10 cm";
      $("notice-text").textContent = "Straight to the side, along a ruler, in one go. Then hold still for two seconds.";
    } else if (job.countdown > 0) {
      $("notice-title").textContent = job.set.title;
      $("notice-text").textContent = job.set.text;
    }
  }

  function frame(now) {
    if (!job) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!job.paused) step(dt);
    if (!job) return;
    if (flash && now > flash.until) flash = null;
    const gun = gunInHand();
    renderer.draw(job.range, flash && flash.kind, gun);
    hud.show(job, gun);
    requestAnimationFrame(frame);
  }

  function step(dt) {
    if (job.slide) {
      if (job.slide.finished()) job.slide.done();
      return;
    }
    if (job.countdown > 0) {
      job.countdown -= dt;
      if (Math.ceil(job.countdown) < job.beep && job.countdown > 0) {
        job.beep = Math.ceil(job.countdown);
        AT.sound.tick();
      }
      showNotice();
      if (job.countdown <= 0) job.drill = job.set.create(job.range);
      return;
    }
    job.clock += dt;
    job.range.wish = side() * (walking ? 0.55 : 1);
    const before = job.range.bots.slice();
    const fired = job.drill.update(dt, job.clock);
    if (job.drill.press) gunFeedback(fired, before);
    if (job.drill.heard) {
      job.drill.heard = false;
      heard.enemyShot(job.range);
    }
    heard.update(job, gunInHand(), dt);
    if (job.drill.done) {
      job.set.onDone(job.drill);
      nextSet();
    }
  }

  $("resume").addEventListener("click", resume);
  $("quit").addEventListener("click", close);
  window.addEventListener("resize", () => job && renderer.resize());

  AT.stage = { run, slide, renderer, get job() { return job; } };
})(globalThis);
