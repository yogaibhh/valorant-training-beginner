// One small line drawing per ability, drawn for this trainer.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { svg } = AT.dom;
  const ART = {
    smoke: "M9 27a6 6 0 0 1 1-12 8 8 0 0 1 15-3 7 7 0 0 1 6 13 6 6 0 0 1-2 2ZM12 33h16",
    fire: "M20 5c2 7 9 10 9 18a9 9 0 0 1-18 0c0-4 2-6 4-9 1 3 2 4 3 4 2-4 0-8 2-13ZM20 32c-3 0-4-2-4-4 0-3 4-4 4-7 2 3 4 5 4 7s-1 4-4 4Z",
    flash: "M20 5v7M20 28v7M5 20h7M28 20h7M9 9l5 5M26 26l5 5M31 9l-5 5M14 26l-5 5M20 16a4 4 0 1 0 .01 0Z",
    scan: "M20 8a12 12 0 1 0 .01 0ZM20 15a5 5 0 1 0 .01 0ZM20 3v7M20 30v7M3 20h7M30 20h7",
    dash: "M8 11l9 9-9 9M17 11l9 9-9 9M26 11l9 9-9 9",
    heal: "M15 6h10v9h9v10h-9v9H15v-9H6V15h9Z",
    wall: "M5 10h30v20H5ZM5 20h30M15 10v10M27 10v10M11 20v10M22 20v10",
  };
  AT.abilityIcon = (id) => svg("svg", { viewBox: "0 0 40 40", class: "ability-icon", "aria-hidden": "true" }, svg("path", { d: ART[id] }));
})(globalThis);
