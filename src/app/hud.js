// What you see over the game: score, clock, health, ammo, kill feed.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { h, svg } = AT.dom;
  const $ = (id) => document.getElementById(id);
  const HEALTH = 100; // the rest of a duel's 150 points is shield
  const FEED_TIME = 4000;

  const clock = (s) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, "0")}`;
  function put(id, text) {
    const e = $(id);
    if (e.textContent !== String(text)) e.textContent = text;
  }

  // Splits "Round 2 of 8" into a label and a short "2/8".
  function rounds(text) {
    const m = /^(\D+?) (\d+) of (\d+)/.exec(text || "");
    return m ? { label: m[1], value: `${m[2]}/${m[3]}` } : null;
  }

  // Middle: time or round. Left: your score. Right: the bot, or which drill.
  function score(job) {
    const d = job.drill;
    const set = job.sets && job.sets.length > 1 ? { label: "Drill", value: `${job.index + 1}/${job.sets.length}` } : null;
    if (!d) return { mid: { label: "", value: "" }, right: set };
    if (d.board) {
      const lead = d.board.find((f) => !f.you);
      return { mid: { label: `First to ${d.goal}`, value: clock(d.timeLeft) }, left: { label: "You", value: d.me.kills }, right: { label: lead.name, value: lead.kills } };
    }
    if (d.wins !== undefined) {
      const mid = d.timeLeft !== undefined ? { label: rounds(d.progress).value, value: clock(d.timeLeft) } : rounds(d.progress);
      if (d.spike) mid.label = "Spike";
      return { mid, left: { label: "You", value: d.wins }, right: { label: d.enemies ? "Bots" : "Bot", value: d.losses } };
    }
    const mid = d.remaining !== null && d.remaining !== undefined ? { label: "", value: clock(d.remaining) } : rounds(d.progress);
    const n = d.kills !== undefined ? d.kills : d.heads;
    const spray = d.log && d.mags;
    const left = spray ? { label: "On target", value: `${d.bullets ? Math.round((d.hits / d.bullets) * 100) : 0}%` }
      : n !== undefined ? { label: d.tally || (d.answer ? "Correct" : "Kills"), value: n } : null;
    return { mid, left, right: set };
  }

  function side(name, data) {
    $(`hud-${name}`).hidden = !data;
    if (!data) return;
    put(`hud-${name}-label`, data.label);
    put(`hud-${name}-value`, data.value);
  }

  // A skull drawn from a few shapes, with a burst for headshots.
  function badge(kind, streak) {
    const spikes = Array.from({ length: Math.min(streak, 5) }, (_, i) => {
      const turn = (i - (Math.min(streak, 5) - 1) / 2) * 34;
      return svg("path", { d: "M50 2 56 17 44 17Z", transform: `rotate(${turn} 50 50)`, class: "spike-mark" });
    });
    return svg("svg", { viewBox: "0 0 100 100", class: `badge ${kind}` },
      svg("circle", { cx: 50, cy: 50, r: 29, class: "ring" }), ...spikes,
      svg("path", { d: "M50 33c-10 0-16 7-16 15 0 5 2 8 5 10v7h22v-7c3-2 5-5 5-10 0-8-6-15-16-15Z", class: "skull" }),
      svg("path", { d: "M40 47h7v7h-7ZM53 47h7v7h-7ZM46 60h2v5h-2ZM52 60h2v5h-2Z", class: "holes" }));
  }

  function createHud() {
    let gunShown = null;

    function kill(kind, gunId, streak, ability) {
      feed("You", "Bot", ability ? AT.abilityIcon(ability) : AT.guns.icon(gunId), kind === "head", "mine");
      showBadge(kind, streak);
    }

    // side: "mine", "me" when you went down, or "other".
    function feed(by, who, icon, head, side) {
      const row = h("li", { class: side }, h("b", null, by), icon, head ? h("i", { title: "Headshot" }) : null, h("span", null, who));
      $("feed").prepend(row);
      while ($("feed").children.length > 4) $("feed").lastChild.remove();
      setTimeout(() => row.remove(), FEED_TIME);
    }

    function showBadge(kind, streak) {
      $("kill-badge").replaceChildren(badge(kind, streak));
    }

    // The score table while Tab is held, or while you are down.
    let boardHeld = false, boardShown = "";
    function showBoard(d) {
      const show = Boolean(d && d.board && (boardHeld || (!d.me.alive && !d.replay) || d.over));
      $("hud-board").hidden = !show;
      if (!show) return;
      const text = d.board.map((f) => `${f.name}${f.kills}/${f.deaths}`).join();
      if (text === boardShown && $("hud-board").firstChild) return;
      boardShown = text;
      $("hud-board").replaceChildren(AT.deathmatchPage.boardTable(d.board));
    }

    // Two ability slots: key, icon, and how many uses are left.
    let kitShown = null;
    function showKit(d) {
      const belt = d && d.belt;
      $("hud-kit").hidden = !belt;
      if (!belt) return;
      if (kitShown !== belt.kit) {
        kitShown = belt.kit;
        $("hud-kit").classList.toggle("many", belt.slots.length > 2);
        $("hud-kit").replaceChildren(...belt.slots.map((s, i) => h("div", { class: "slot" }, h("b", null, (belt.kit.keys || AT.kits.KEYS)[i]), AT.abilityIcon(s.id),
          h("span", null, ...Array.from({ length: s.most }, () => h("i"))))));
      }
      belt.slots.forEach((s, i) => {
        const slot = $("hud-kit").children[i];
        slot.classList.toggle("spent", s.left === 0);
        slot.querySelectorAll("i").forEach((pip, k) => {
          pip.classList.toggle("on", k < s.left);
          pip.style.setProperty("--ready", k === s.left ? s.ready : 0);
        });
      });
    }

    // Minimap, the name of the place you are in, and what is left to do.
    let minimap = null;
    function showMap(job) {
      const { level } = job.range, d = job.drill;
      $("hud-map").hidden = !level;
      const action = d && d.action;
      $("hud-use").hidden = !action;
      if (action) {
        put("hud-use-label", action.label);
        $("hud-use-bar").style.transform = `scaleX(${Math.min(1, action.share)})`;
      }
      showKit(d);
      if (!level) return;
      if (!minimap || minimap.level !== level) {
        minimap = Object.assign(AT.mapPlan.createMinimap(level), { level });
        $("hud-plan").replaceChildren(minimap.svg);
      }
      minimap.update(job.range, (d && d.spotted) || [], d && d.spike);
      const place = level.callout(job.range.eyeX, job.range.eyeZ);
      if (place) put("hud-place", place);
      put("hud-objective", (d && d.objective) || "");
    }

    function clear() {
      $("feed").replaceChildren();
      $("kill-badge").replaceChildren();
    }

    function show(job, gun) {
      const s = score(job);
      $("hud-top").hidden = Boolean(job.slide);
      put("hud-mid-label", s.mid ? s.mid.label : "");
      put("hud-mid-value", s.mid ? s.mid.value : "");
      side("left", s.left);
      side("right", s.right);

      showMap(job);
      const d = job.drill;
      showBoard(d);
      const fight = Boolean(d && d.hp !== undefined);
      $("hud-health").hidden = !fight;
      if (fight) {
        const hp = Math.max(0, Math.min(HEALTH, d.hp));
        put("hp", Math.ceil(hp));
        put("shield", Math.ceil(Math.max(0, d.hp - HEALTH)));
        $("hp-bar").style.transform = `scaleX(${hp / HEALTH})`;
        $("hud-health").classList.toggle("low", hp <= 40);
      }

      const holds = Boolean(d && d.gun);
      $("hud-gun").hidden = !holds;
      if (holds) {
        if (gunShown !== gun.id) {
          gunShown = gun.id;
          $("hud-gun-icon").replaceChildren(AT.guns.icon(gun.id));
          put("hud-gun-name", d.weapon.name);
        }
        put("ammo", gun.reloading ? "Reload" : d.gun.ammo);
        put("mag", d.weapon.mag);
        $("hud-gun").classList.toggle("reloading", gun.reloading);
        $("hud-gun").classList.toggle("low", d.gun.ammo <= d.weapon.mag * 0.25);
      }
      put("hint", d && d.hint && d.hint.until > job.clock ? d.hint.text : "");
    }

    return { show, kill, feed, badge: showBadge, board: (on) => (boardHeld = on), clear };
  }

  AT.createHud = createHud;
})(globalThis);
