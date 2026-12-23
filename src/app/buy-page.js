// The Buy phase drill: a shop, your team's money, and what your choice led to.
(function (root) {
  const AT = root.AT;
  const { store, economy, recoil } = AT;
  const { h, fact, page } = AT.dom;
  const { money, SHIELDS, KITS, FULL, ROUNDS } = economy;
  const COLUMNS = [["Sidearm"], ["SMG", "Shotgun"], ["Rifle"], ["Sniper", "Heavy"]];
  const TITLES = { Sidearm: "Pistol", SMG: "SMG", Shotgun: "Shotgun", Rifle: "Rifle", Sniper: "Sniper", Heavy: "Heavy" };
  const KINDS = { pistol: "Pistol round", bonus: "Round after the pistol win", save: "Save round", full: "Full buy", last: "Last round of the half" };
  const VERDICT = (score) => (score >= 85 ? ["right", "Good call"] : score >= 50 ? ["close", "Almost"] : ["wrong", "Not this round"]);
  let app = null;

  const start = () => shop(new economy.Half(Math.random));

  // now: the round being bought for, or nothing once it is played.
  const strip = (half, now) => h("ol", { class: "rounds", "aria-label": "Rounds so far" }, ...Array.from({ length: ROUNDS }, (_, i) => {
    const r = half.log[i];
    return h("li", { class: r ? (r.won ? "won" : "lost") : i + 1 === now ? "now" : "", "aria-label": `Round ${i + 1}${r ? (r.won ? ", won" : ", lost") : ""}` }, String(i + 1));
  }));

  const heading = (half, round) => h("div", { class: "row-head" },
    h("h2", null, `Round ${round} of ${ROUNDS}`),
    h("span", { class: "muted" }, `${half.attacking ? "Attacking" : "Defending"}, ${half.wins} won, ${half.log.length - half.wins} lost`));

  function shop(half) {
    const { me } = half;
    const basket = { gun: me.kept || "classic", shield: "none", kit: "none" };
    const costOf = (change) => economy.price(Object.assign({}, basket, change), me.kept);
    const buttons = [];

    // One thing to buy. Choosing it again puts it back.
    function item(slot, id, none, className, ...children) {
      const b = h("button", { class: className, onclick: () => { basket[slot] = basket[slot] === id ? none : id; refresh(); } }, ...children);
      buttons.push({ b, slot, id });
      return b;
    }
    const gunTile = (w) => item("gun", w.id, me.kept || "classic", "gun", h("b", null, w.name),
      h("span", { class: "price" }, w.id === me.kept ? "Kept" : w.cost ? money(w.cost) : "Free"), AT.guns.icon(w.id));
    const row = (title, slot, list) => h("div", { class: "extras" }, h("h2", null, title), h("div", { class: "picks", role: "group", "aria-label": title },
      ...list.map((x) => item(slot, x.id, "none", "pick", h("b", null, x.name), h("span", null, x.cost ? money(x.cost) : "Free")))));

    const left = h("b", { class: "credits" }), next = h("b"), warn = h("p", { class: "next-note" });
    const go = h("button", { class: "primary", onclick: () => outcome(half, half.play(basket)) }, "Lock in");

    function refresh() {
      const spent = costOf({}), rest = me.credits - spent, after = Math.min(economy.CAP, rest + economy.lossBonus(half.streak));
      for (const { b, slot, id } of buttons) {
        b.setAttribute("aria-pressed", String(basket[slot] === id));
        b.disabled = basket[slot] !== id && costOf({ [slot]: id }) > me.credits;
      }
      left.textContent = money(rest);
      next.textContent = half.round === ROUNDS ? "800" : money(after);
      warn.textContent = half.round === ROUNDS ? "Half-time. Everyone starts over." : `Kills and a plant add to it. Rifle and heavy shield cost ${money(FULL)}.`;
    }

    page(heading(half, half.round), strip(half, half.round),
      h("div", { class: "buy" },
        h("div", null,
          h("div", { class: "shop buy-shop" }, ...COLUMNS.map((groups) => h("div", { class: "shop-column" },
            ...groups.flatMap((g) => [h("h2", null, TITLES[g]), ...recoil.WEAPONS.filter((w) => w.category === g).map(gunTile)])))),
          h("div", { class: "extras-row" }, row("Shield", "shield", SHIELDS), row("Abilities", "kit", KITS))),
        h("aside", { class: "wallet" },
          h("span", null, "Credits left"), left,
          h("div", { class: "next-round" }, h("span", null, half.round === ROUNDS ? "Next round" : "Next round if you lose"), next, warn),
          h("table", null, h("caption", null, "Your team"), ...half.team.map((p) => h("tr", { class: p === me ? "you" : "" },
            h("td", null, p.name, p.kept ? AT.guns.icon(p.kept) : null), h("td", null, money(p.credits))))),
          h("p", { class: "muted" }, half.streak ? `Rounds lost in a row: ${half.streak}. ` : "", "In Valorant, hold Tab to see this."),
          go)));
    refresh(); // only now does every button exist
  }

  function outcome(half, r) {
    const [tone, title] = VERDICT(r.verdict.score);
    const kept = r.keptGun ? `You kept your ${recoil.find(r.keptGun).name}.` : null;
    const next = h("button", { class: "primary", onclick: () => (half.done ? finish(half) : shop(half)) }, half.done ? "See result" : "Next round");
    page(heading(half, r.round), strip(half),
      h("div", { class: "outcome" },
        h("section", null, h("p", null, ["full", "save"].includes(r.kind) ? `${KINDS[r.kind]}: ${r.ready} of 5 could afford rifle and heavy shield` : KINDS[r.kind]),
          h("h2", { class: `verdict ${tone}` }, title), h("p", { class: "why-buy" }, r.verdict.text), h("div", { class: "actions" }, next)),
        h("section", { class: "slip" }, h("h3", null, r.won ? "Your team won the round" : "Your team lost the round"), h("p", null, r.kind === "pistol" ? "Both teams started with 800 each." : `They had ${r.enemies}.`),
          h("table", null, h("tr", null, h("td", null, "Left after buying"), h("td", null, money(r.credits - r.spent))),
            ...r.pay.map(([text, n]) => h("tr", null, h("td", null, text), h("td", null, `+${money(n)}`))),
            h("tr", { class: "total" }, h("td", null, half.done ? "At the end" : "Next round"), h("td", null, money(r.after)))),
          kept && !half.done ? h("p", { class: "muted" }, kept) : null)));
    next.focus();
  }

  const bought = (r) => [recoil.find(r.basket.gun).name, r.basket.shield === "none" ? null : `${SHIELDS.find((s) => s.id === r.basket.shield).name.toLowerCase()} shield`, r.basket.kit === "none" ? null : "abilities"].filter(Boolean).join(", ");

  function finish(half) {
    store.addResult("buy", half.score);
    app.tick("quiz", true);
    const good = half.log.filter((r) => r.verdict.score >= 85).length;
    page(h("h2", null, "Buy phase"), h("div", { class: "big" }, `${half.score} / 100`),
      h("p", null, economy.advice(half.log)),
      h("div", { class: "stats" }, fact("Good calls", `${good} of ${ROUNDS}`), fact("Rounds won", `${half.wins} of ${ROUNDS}`)),
      h("p", { class: "muted" }, "The score only looks at what you bought. Winning also takes luck here."),
      h("section", null, h("h2", null, "Round by round"), h("table", { class: "buy-log" },
        h("tr", null, h("th", null, "Round"), h("th", null, "Credits"), h("th", null, "You bought"), h("th", null, "Call"), h("th", null, "Result")),
        ...half.log.map((r) => { const [tone, title] = VERDICT(r.verdict.score); return h("tr", null, h("td", null, `${r.round}  ${KINDS[r.kind]}`), h("td", null, money(r.credits)), h("td", null, bought(r)), h("td", { class: tone }, title), h("td", null, r.won ? "Won" : "Lost")); }))),
      h("div", { class: "actions" }, h("button", { class: "primary", onclick: start }, "Another half"), h("button", { class: "quiet", onclick: app.goHome }, "Back")));
  }

  AT.buyPage = { start, connect: (a) => (app = a) };
})(globalThis);
