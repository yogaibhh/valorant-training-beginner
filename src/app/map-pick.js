// Which map you play on. The Map tab, deathmatch and the warm-up share it.
(function (root) {
  const AT = root.AT;
  const { store } = AT;
  const { h } = AT.dom;

  const current = () => AT.mapData[store.data.map] || AT.mapData.dermaga;

  // Buttons with a small plan of each map. onPick runs after the choice is saved.
  function buttons(onPick) {
    const row = h("div", { class: "map-picks", role: "group", "aria-label": "Map" });
    for (const m of Object.values(AT.mapData)) {
      row.append(h("button", { class: "map-pick", "aria-pressed": String(m === current()), onclick: () => {
        const place = [...row.children].findIndex((b) => b === document.activeElement), parent = row.parentElement;
        store.save({ map: m.id });
        onPick();
        if (place >= 0) parent.querySelectorAll(".map-pick")[place].focus();
      } }, AT.mapPlan.createPlan(AT.level(m.id), { title: `${m.name} from above` }).svg, h("b", null, m.name)));
    }
    return row;
  }

  AT.mapPick = { current, buttons };
})(globalThis);
