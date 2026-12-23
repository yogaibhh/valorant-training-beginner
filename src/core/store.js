// Everything the trainer remembers. Stays in this browser only.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const KEY = "aim-trainer.v1";
  const EMPTY = { sens: 0.201, scoped: 0.91, dpi: null, raw: null, history: {}, finderRuns: [], quiz: {}, program: {},
    mainGun: "vandal", duelLevel: 1, siteLevel: {}, kit: "controller", deathmatch: {}, focus: null, volume: 0.7, graphics: "best", sessions: [] };

  function load() {
    try {
      return Object.assign({}, EMPTY, JSON.parse(localStorage.getItem(KEY)) || {});
    } catch {
      return Object.assign({}, EMPTY);
    }
  }

  const data = typeof localStorage === "undefined" ? Object.assign({}, EMPTY) : load();

  function save(patch) {
    Object.assign(data, patch);
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* private mode: keep working without saving */
    }
  }

  function addResult(drill, value) {
    const list = (data.history[drill] || []).concat({ at: Date.now(), value }).slice(-50);
    save({ history: Object.assign({}, data.history, { [drill]: list }) });
  }

  const addSession = (record) => save({ sessions: (data.sessions || []).concat(record).slice(-400) });

  // Puts a backup in place of everything here.
  function replace(next) {
    for (const key of Object.keys(data)) delete data[key];
    save(Object.assign({}, EMPTY, next));
  }

  AT.store = { data, save, addResult, addSession, replace };
})(globalThis);
