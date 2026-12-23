// Runs sets on the full-screen stage: countdown, game loop, pause.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const $ = (id) => document.getElementById(id);
  const COUNTDOWN = 3;

  const canvas = $("view");
  const renderer = AT.createRenderer(canvas, $("overlay"));
  if (renderer) renderer.setQuality(AT.store.data.graphics);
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
      if (locked) closeArmory();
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
      if (job.drill.replay) return job.drill.skip(now);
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
    onWheel() {
      if (job && !job.paused && job.drill && job.drill.swap) job.drill.swap();
    },
    onScope() {
      if (job && !job.paused && job.drill && job.drill.scope) job.drill.scope();
    },
  });

  // The gun on screen: the drill's own, or your main gun in plain aim drills.
  const QUIET = ["ghost", "phantom", "spectre"];
  function gunInHand() {
    if (job.slide) return null;
    const id = (job.drill && job.drill.weapon && job.drill.weapon.id) || job.set.gun || AT.store.data.mainGun;
    const g = job.drill && job.drill.gun;
    return { id, quiet: QUIET.includes(id), reloading: Boolean(g && g.reloadAt !== null), scoped: Boolean(g && g.scoped),
      reload: g && g.reloadAt !== null ? AT.math.clamp(1 - (g.reloadAt - job.clock) / g.weapon.reload, 0.001, 1) : undefined };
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
    if (job.drill.feed) return AT.sound.hit(kind); // kills arrive through the feed
    if (before.some((b) => !job.range.bots.includes(b))) {
      job.streak++;
      AT.sound.kill(job.streak, kind);
      if (kind === "head") AT.sound.hit(kind);
      hud.kill(kind, gunInHand().id, job.streak);
    } else AT.sound.hit(kind);
  }

  // Everyone's kills in a deathmatch, yours with a badge and a sound.
  function news() {
    for (const f of job.drill.feed.splice(0)) {
      hud.feed(f.by, f.who, f.gun ? AT.guns.icon(f.gun) : AT.abilityIcon(f.ability), f.head, f.mine ? "mine" : f.me ? "me" : "other");
      if (f.me) job.streak = 0;
      if (!f.mine) continue;
      job.streak++;
      AT.sound.kill(job.streak, f.head ? "head" : "body");
      hud.badge(f.head ? "head" : "body", job.streak);
    }
  }

  // The gun menu frees the mouse, so the match waits until you are back.
  function openArmory() {
    $("armory").hidden = false;
    AT.fillArmory($("armory"), job.drill.arms, (id) => {
      job.drill.take(id);
      AT.deathmatchPage.keepGun(id);
      resume();
    }, resume);
    pointer.unlock();
  }

  function closeArmory() {
    $("armory").hidden = true;
  }

  // W, A, S and D move, Space jumps, C or Ctrl crouches, Q and E use
  // abilities, F plants and defuses, 1 to 3 answer.
  const held = new Set();
  const MOVES = {
    KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  };
  // Which ability a key belongs to, or -1.
  const abilityOf = (code) => (job.drill.belt ? (job.drill.belt.kit.keys || AT.kits.KEYS).indexOf(code.replace("Key", "")) : -1);
  const DUCK = ["KeyC", "ControlLeft", "ControlRight"];
  const WALK = ["ShiftLeft", "ShiftRight"];
  const WALK_SPEED = 0.55;

  function onKey(event, down) {
    if (!job || job.slide) return;
    const { code } = event;
    if (job.paused && !$("armory").hidden && down && (code === "KeyB" || code === "Escape")) {
      event.preventDefault();
      return resume();
    }
    if (code === "Tab" && !job.paused) {
      event.preventDefault();
      hud.board(down);
      return;
    }
    if (!job.paused && (event.ctrlKey || code === "Space" || MOVES[code])) event.preventDefault();
    if (MOVES[code] || DUCK.includes(code) || WALK.includes(code)) {
      if (down) held.add(code);
      else held.delete(code);
      return;
    }
    if (code === "KeyF") {
      if (down) held.add(code);
      else held.delete(code);
      return;
    }
    if (!down || event.repeat || job.paused || !job.drill) return;
    if (code === "Space") job.range.wantJump = true;
    else if (code === "KeyB" && job.drill.take) openArmory();
    else if (job.drill.swap && /^(Digit|Numpad)[12]$/.test(code)) job.drill.swap(Number(code.slice(-1)) - 1);
    else if (abilityOf(code) >= 0 && job.drill.ability) {
      if (!job.drill.ability(abilityOf(code), job.clock)) AT.sound.empty();
    } else if (code === "KeyR" && job.drill.reload) job.drill.reload(job.clock);
    else if (job.drill.answer && /^(Digit|Numpad)[1-3]$/.test(code)) job.drill.answer(Number(code.slice(-1)));
  }

  function steer(range) {
    const sum = (axis) => Math.sign([...held].reduce((s, code) => s + (MOVES[code] ? MOVES[code][axis] : 0), 0));
    const side = sum(0), ahead = sum(1);
    const pace = (WALK.some((code) => held.has(code)) ? WALK_SPEED : 1) / Math.max(1, Math.hypot(side, ahead));
    range.wish = side * pace;
    range.wishAhead = ahead * pace;
    range.wantUse = held.has("KeyF");
    range.wantDuck = DUCK.some((code) => held.has(code));
  }

  document.addEventListener("keydown", (e) => onKey(e, true));
  document.addEventListener("keyup", (e) => onKey(e, false));
  window.addEventListener("blur", () => held.clear());
  // Ctrl+W closes a tab and pages cannot stop that, so make the browser ask first.
  window.addEventListener("beforeunload", (e) => job && !job.paused && e.preventDefault());

  // Each set: { title, text, sens, prepare(range)?, create(range) -> drill, onDone(drill) }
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
    document.activeElement.blur(); // or Space would press the button behind the game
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
    if (set.prepare) set.prepare(job.range);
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
    pointer.lock().catch(() => {
      if (!job) return;
      closeArmory();
      showNotice("The mouse is not locked yet. Wait a moment, then click Resume.");
    });
  }

  function close() {
    job = null;
    flash = null;
    closeArmory();
    hud.board(false);
    AT.recapView.showRecap(null);
    $("stage").hidden = true;
    delete document.body.dataset.stage;
    if (pointer.locked()) pointer.unlock();
  }

  function showNotice(problem) {
    if (!job) return;
    const paused = job.paused;
    $("notice").hidden = !$("armory").hidden || (!paused && !job.slide && job.countdown <= 0);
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
    drawView(gun, now);
    hud.show(job, gun);
    requestAnimationFrame(frame);
  }

  // Your own view, or while you are down the last seconds as your killer saw them.
  function drawView(gun, now) {
    const film = job.drill && job.drill.replay;
    AT.recapView.showRecap(film || null);
    if (!film || !film.playing(job.clock)) return renderer.draw(job.range, flash && flash.kind, gun, now);
    if (film.seek(job.clock) && !job.paused) {
      AT.sound.shot(film.gun.id, { far: true });
      renderer.shot(film.range, film.gun, false);
    }
    renderer.draw(film.range, null, film.gun, now);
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
    steer(job.range);
    const before = job.range.bots.slice();
    const fired = job.drill.update(dt, job.clock);
    if (job.drill.press) gunFeedback(fired, before);
    if (job.drill.feed) news();
    if (job.drill.takedown) {
      job.streak++;
      AT.sound.kill(job.streak, "body");
      hud.kill("body", null, job.streak, job.drill.takedown);
      job.drill.takedown = null;
    }
    if (job.drill.heard) {
      heard.enemyShot(job.range, job.drill.heard);
      job.drill.heard = null;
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
