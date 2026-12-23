// Lets you choose the bot level yourself. It still moves with your results.
(function (root) {
  const AT = root.AT;
  const { h } = AT.dom;
  const NAMES = ["Easy", "Easy", "Normal", "Normal", "Hard", "Hard", "Very hard", "Very hard", "Brutal", "Brutal"];

  function levelPicker(level, onPick) {
    const list = h("select", null, ...NAMES.map((name, i) => h("option", { value: i + 1, selected: i + 1 === level }, `${i + 1}  ${name}`)));
    list.addEventListener("change", () => onPick(Number(list.value)));
    return h("label", { class: "level" }, "Bot level ", list);
  }

  AT.levelPicker = levelPicker;
})(globalThis);
