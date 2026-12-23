// The card you see while you are down, and the list on the results page.
(function (root) {
  const AT = root.AT;
  const { h } = AT.dom;
  const $ = (id) => document.getElementById(id);
  let shown = null;

  // replay: from the black box, or null to hide the card.
  function showRecap(replay) {
    if (replay === shown) return;
    shown = replay;
    $("recap").hidden = !replay;
    $("stage").classList.toggle("replaying", Boolean(replay));
    if (!replay) return;
    const { killer, reason } = replay;
    $("recap").replaceChildren(h("span", { class: "recap-who" }, killer.name ? `${killer.name} got you` : "A bot got you", AT.guns.icon(killer.gun)),
      h("b", null, reason.text), h("p", null, reason.fix), h("small", null, "Seen through their eyes. Click to skip"));
  }

  // ids: one reason per time you went down.
  function whyBlock(ids) {
    const list = AT.recap.tally(ids);
    if (!list.length) return null;
    return h("section", null, h("h2", null, "Why you went down"), h("p", null, `Work on this first: ${list[0].fix}`),
      h("ul", { class: "why" }, ...list.map((r) => h("li", null, h("b", null, String(r.count)), h("span", null, r.label),
        h("i", { style: `width: ${(r.count / list[0].count) * 100}%` })))));
  }

  AT.recapView = { showRecap, whyBlock };
})(globalThis);
