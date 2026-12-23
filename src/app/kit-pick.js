// Which role you play. The Map tab, deathmatch and the warm-up share it.
(function (root) {
  const AT = root.AT;
  const { store, kits } = AT;
  const { h } = AT.dom;

  const current = () => kits.find(store.data.kit);

  // Buttons for the four roles, and what the chosen one can do.
  // note(id, uses) is the short text behind an ability's name.
  function panel(note, onPick) {
    const mine = current();
    const row = h("div", { class: "kits", role: "group", "aria-label": "Role" }, ...kits.KITS.map((k, i) => h("button", { class: "kit", "aria-pressed": String(k === mine), onclick: () => {
      const host = row.parentElement;
      store.save({ kit: k.id });
      onPick();
      host.querySelectorAll(".kit")[i].focus();
    } }, h("b", null, k.name), h("span", null, ...k.slots.map(([id]) => AT.abilityIcon(id))))));
    const about = h("div", { class: "kit-about" }, h("p", null, mine.about), h("ul", null, ...mine.slots.map(([id, n], i) => h("li", null,
      h("b", null, kits.KEYS[i]), h("span", null, h("strong", null, `${kits.ABILITIES[id].name}${note(id, n)}. `), kits.ABILITIES[id].about)))));
    return [row, about];
  }

  AT.kitPick = { current, panel };
})(globalThis);
