// The gun menu you open with B during a deathmatch. The match waits meanwhile.
(function (root) {
  const AT = root.AT;
  const { h } = AT.dom;
  const COLUMNS = [["Sidearm"], ["SMG", "Shotgun"], ["Rifle"], ["Sniper", "Heavy"]];
  const NAMES = { Sidearm: "Pistol", SMG: "SMG", Shotgun: "Shotgun", Rifle: "Rifle", Sniper: "Sniper", Heavy: "Heavy" };

  // Fills `host` with all 20 guns. `held` are the two you carry.
  function fillArmory(host, held, onPick, onClose) {
    const tile = (w) => h("button", { class: "gun", "aria-pressed": String(held.includes(w.id)), onclick: () => onPick(w.id) }, h("b", null, w.name), AT.guns.icon(w.id));
    host.replaceChildren(
      h("header", null, h("b", null, "Pick a gun"), h("span", null, "Everything is free. Press 1 or 2, or scroll, to switch between your two guns."),
        h("button", { class: "quiet", onclick: onClose }, "Close")),
      h("div", { class: "shop" }, ...COLUMNS.map((groups) => h("div", { class: "shop-column" },
        ...groups.flatMap((g) => [h("h2", null, NAMES[g]), ...AT.recoil.WEAPONS.filter((w) => w.category === g).map(tile)])))));
  }

  AT.fillArmory = fillArmory;
})(globalThis);
