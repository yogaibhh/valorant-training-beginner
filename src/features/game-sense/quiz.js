// Short quiz that brings back questions you missed last time.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const LENGTH = 8;

  // Missed first, then new, then ones already answered correctly.
  function pick(questions, memory, rand, length) {
    const rank = (q) => (memory[q.id] === false ? 0 : memory[q.id] === undefined ? 1 : 2);
    return AT.math.shuffle(questions, rand).sort((a, b) => rank(a) - rank(b)).slice(0, length || LENGTH);
  }

  function start(topics, onFinish) {
    const { h, page } = AT.dom;
    const list = pick(AT.questions.filter((q) => topics.includes(q.topic)), AT.store.data.quiz, Math.random);
    let right = 0;

    function ask(i) {
      const item = list[i];
      const after = h("div", { class: "feedback", "aria-live": "polite" });
      const buttons = AT.math.shuffle(item.options, Math.random).map((text) =>
        h("button", { class: "option", onclick: (e) => answer(e.currentTarget, text) }, text));

      function answer(button, text) {
        const ok = text === item.options[0];
        if (ok) right++;
        AT.store.save({ quiz: Object.assign({}, AT.store.data.quiz, { [item.id]: ok }) });
        buttons.forEach((b) => {
          b.disabled = true;
          if (b.textContent === item.options[0]) b.classList.add("right");
        });
        if (!ok) button.classList.add("wrong");
        const next = h("button", { class: "primary", onclick: () => (i + 1 < list.length ? ask(i + 1) : onFinish(Math.round((right / list.length) * 100))) },
          i + 1 < list.length ? "Lanjut" : "Lihat hasil");
        after.replaceChildren(h("h3", null, ok ? "Benar" : `Kurang tepat. Jawabannya: ${item.options[0]}`), h("p", null, item.why), next);
        next.focus();
      }

      page(
        h("div", { class: "row-head" }, h("span", { class: "muted" }, item.tag), h("span", { class: "muted" }, `Soal ${i + 1} dari ${list.length}`)),
        h("h2", { class: "question" }, item.text),
        h("div", { class: "options" }, ...buttons), after);
    }
    ask(0);
  }

  AT.quiz = { pick, start };
})(globalThis);
