// The live scene behind the main menu, and which menu tab is open.
(function (root) {
  const AT = root.AT;
  const $ = (id) => document.getElementById(id);
  const TABS = ["play", "deathmatch", "map", "drills", "guns", "brain", "progress", "settings"];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let tab = "play", lastDraw = 0;

  const live = () => AT.stage.renderer && !AT.stage.job && document.body.dataset.view === "lobby";
  const paint = (time) => AT.stage.renderer.lobby(AT.store.data.mainGun, time / 1000);

  // 30 frames a second is plenty for a slow backdrop and keeps the fan quiet.
  function loop(now) {
    requestAnimationFrame(loop);
    if (!live() || document.hidden || calm.matches || now - lastDraw < 32) return;
    lastDraw = now;
    paint(now);
  }

  // Menus blur a still frame, so it only has to be drawn once.
  function refresh() {
    if (!AT.stage.renderer || AT.stage.job) return;
    AT.stage.renderer.resize();
    paint(calm.matches ? 2000 : performance.now());
  }

  function setView(view) {
    document.body.dataset.view = view;
    refresh();
  }

  function open(name) {
    tab = TABS.includes(name) ? name : "play";
    $("result").hidden = true;
    $("home").hidden = false;
    for (const t of TABS) {
      $(`tab-${t}`).hidden = t !== tab;
      const link = document.querySelector(`#nav [data-tab="${t}"]`);
      if (t === tab) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    setView(tab === "play" ? "lobby" : "menu");
    window.scrollTo(0, 0);
  }

  function connect(onOpen) {
    document.querySelectorAll("#nav [data-tab]").forEach((b) => b.addEventListener("click", () => {
      open(b.dataset.tab);
      onOpen();
    }));
    // Sound needs a first click before the browser allows it.
    const button = (e) => (e.target.closest ? e.target.closest("button:not(:disabled)") : null);
    document.addEventListener("pointerdown", (e) => {
      AT.sound.wake();
      if (button(e)) AT.sound.press();
    }, true);
    document.addEventListener("keydown", AT.sound.wake, true);
    document.addEventListener("pointerover", (e) => {
      const b = button(e);
      if (b && !b.contains(e.relatedTarget)) AT.sound.hover();
    });
    window.addEventListener("resize", refresh);
    $("no-3d").hidden = Boolean(AT.stage.renderer);
    requestAnimationFrame(loop);
    if (AT.stage.renderer) idle(prepare);
  }

  // Uses quiet moments in the menu to get every gun ready.
  const idle = (work) => (window.requestIdleCallback ? requestIdleCallback(work, { timeout: 2000 }) : setTimeout(work, 200));
  function prepare() {
    if (AT.stage.job || AT.stage.renderer.warm()) idle(prepare);
  }

  AT.lobby = { open, setView, refresh, connect, get tab() { return tab; } };
})(globalThis);
