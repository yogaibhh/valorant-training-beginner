// Scores to a file and back. A file can be damaged or edited, so every value is checked.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const APP = "aim-yard", VERSION = 1;
  const KEY = /^[a-z0-9][\w-]{0,39}$/i;
  const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const number = (min, max) => (v) => (Number.isFinite(v) && v >= min && v <= max ? v : undefined);
  const count = number(0, 1e6), time = number(0, 8.64e15), any = number(-1e9, 1e9), level = (v) => (Number.isInteger(v) ? number(1, 10)(v) : undefined);
  const text = (v) => (typeof v === "string" && v.length <= 200 ? v : undefined);
  const flag = (v) => (typeof v === "boolean" ? v : undefined);
  const oneOf = (list) => (v) => (list().includes(v) ? v : undefined);
  const orNull = (check) => (v) => (v === null ? null : check(v));

  // Keeps the parts that pass and drops the rest. Fields after `!` must be there.
  const shape = (fields) => (v) => {
    if (!isObject(v)) return undefined;
    const out = {};
    for (const [name, check] of Object.entries(fields)) {
      const must = name.endsWith("!"), key = must ? name.slice(0, -1) : name;
      const kept = Object.hasOwn(v, key) ? check(v[key]) : undefined;
      if (kept !== undefined) out[key] = kept;
      else if (must) return undefined;
    }
    return out;
  };
  const list = (check, most) => (v) => (Array.isArray(v) ? v.map(check).filter((x) => x !== undefined).slice(-most) : undefined);
  const table = (check) => (v) => (isObject(v)
    ? Object.fromEntries(Object.entries(v).filter(([k]) => KEY.test(k)).map(([k, x]) => [k, check(x)]).filter(([, x]) => x !== undefined)) : undefined);

  const guns = (sidearm) => oneOf(() => AT.recoil.WEAPONS.filter((w) => sidearm === undefined || (w.category === "Sidearm") === sidearm).map((w) => w.id));
  const pair = (v) => (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? v : undefined);
  const clean = shape({
    sens: number(0.01, 5), scoped: number(0.1, 5), dpi: orNull(number(100, 32000)), raw: orNull(flag), volume: number(0, 1), graphics: oneOf(() => ["best", "balanced", "fast"]),
    mainGun: guns(), duelLevel: level, siteLevel: table(level), kit: oneOf(() => AT.kits.KITS.map((k) => k.id)), map: oneOf(() => Object.keys(AT.mapData)),
    deathmatch: shape({ bots: oneOf(() => AT.deathmatch.CROWDS), length: oneOf(() => Object.keys(AT.deathmatch.LENGTHS)), level, primary: guns(false), sidearm: guns(true) }),
    history: table(list(shape({ "at!": time, "value!": any }), 50)),
    finderRuns: list(shape({ "at!": time, "center!": number(0.01, 5), "rows!": list(pair, 1000), "recommended!": number(0.01, 5) }), 12),
    quiz: table(flag), program: table(list(text, 20)), focus: orNull(shape({ "day!": text, "text!": text })),
    sessions: list(shape({ "at!": time, "kind!": text, "shots!": count, "landed!": count, "heads!": count, "moving!": count, "kills!": count, "deaths!": count, "why!": table(count) }), 400),
  });

  const pack = (data, now) => JSON.stringify({ app: APP, version: VERSION, saved: now, data });

  // { data, saved, results } or { error }
  function unpack(file) {
    let raw;
    try {
      raw = JSON.parse(file);
    } catch {
      return { error: "This file cannot be read. Pick a backup you saved here." };
    }
    if (!isObject(raw) || raw.app !== APP || !isObject(raw.data)) return { error: "This is not an Aim Yard backup." };
    if (raw.version > VERSION) return { error: "This backup comes from a newer version. Update the trainer first." };
    const data = clean(raw.data);
    return { data, saved: time(raw.saved), results: Object.values(data.history || {}).reduce((n, l) => n + l.length, 0) };
  }

  AT.backup = { pack, unpack };
})(globalThis);
