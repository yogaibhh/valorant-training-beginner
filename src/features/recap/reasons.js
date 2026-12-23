// Why did you go down? Looks at the last seconds and picks one main mistake.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD } = AT.math;
  const EYE = 1.6;
  const ON_SCREEN = 45;   // degrees to each side
  const BEHIND = 70;
  const FAR_OFF = 14;     // degrees between crosshair and head when they appeared
  const SLOW = 0.7;       // seconds on your screen before you fired
  const GAP = 0.2;        // seconds of cover that do not count as hiding
  const RECENT = 1.5;     // seconds before the end in which your shots matter

  // label: for the results. fix: what to do next time.
  const REASONS = {
    blind: { label: "Flashed", fix: "Turn away when you see a flash in the air." },
    reload: { label: "Reloading in the open", fix: "Step behind cover first, then reload." },
    moving: { label: "Fired while running", fix: "Let go of the keys, then click." },
    behind: { label: "Shot from the side or behind", fix: "Check that side before you walk past it." },
    crossfire: { label: "Seen by several at once", fix: "Lean out less, so only one of them can see you." },
    off: { label: "Crosshair too far away", fix: "Aim where they will step out, at head height." },
    slow: { label: "Fired too late", fix: "Click as soon as the crosshair is on them." },
    missed: { label: "Missed your shots", fix: "Slow down for the first bullet and aim at the head." },
    fair: { label: "Lost a close fight", fix: "Step back behind cover after your first burst." },
  };

  const turnBetween = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

  // Angles from you to someone in one recorded frame.
  function toward(me, o) {
    const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + o.height - (me.y + EYE);
    const turn = turnBetween(Math.atan2(dx, dz) / RAD, me.yaw);
    return { turn, off: Math.hypot(turn, Math.atan2(dy, Math.hypot(dx, dz)) / RAD - me.pitch), d: { x: dx, y: dy, z: dz } };
  }

  // When the killer last came into your line of sight, and where you looked then.
  function firstSight(frames, killer, level) {
    let start = null, hiddenFor = 0;
    for (let i = frames.length - 1; i >= 0; i--) {
      const { me, others, time } = frames[i], o = others.get(killer);
      if (!o) break;
      const see = toward(me, o);
      if (level.ray({ x: me.x, y: me.y + EYE, z: me.z }, see.d) >= 1) {
        start = { time, turn: see.turn, off: see.off };
        hiddenFor = 0;
      } else if (i > 0 && (hiddenFor += time - frames[i - 1].time) > GAP) break;
    }
    return start;
  }

  // facts: { frames, shots, killer, level, now, blind, reloading, watchers }
  function diagnose({ frames, shots, killer, level, now, blind, reloading, watchers }) {
    const seen = firstSight(frames, killer, level);
    const recent = shots.filter((s) => now - s.time < RECENT);
    const running = recent.filter((s) => s.moving).length;
    const reason = (id, text) => ({ id, text, fix: REASONS[id].fix });
    if (blind) return reason("blind", "You were flashed");
    if (reloading) return reason("reload", "You were reloading");
    if (running && running * 2 >= recent.length) return reason("moving", "You fired while running");
    if (seen && seen.turn > BEHIND) return reason("behind", "They came from the side or behind");
    if (watchers > 1) return reason("crossfire", `${watchers} of them could see you`);
    if (seen && seen.off > FAR_OFF) return reason("off", `Your crosshair was ${Math.round(seen.off)}° away when they appeared`);
    if (seen && seen.turn < ON_SCREEN) {
      const first = shots.find((s) => s.time >= seen.time), wait = (first ? first.time : now) - seen.time;
      if (wait > SLOW) return reason("slow", first ? `They were in view for ${wait.toFixed(1)} s before you fired` : `They were in view for ${wait.toFixed(1)} s and you did not fire`);
    }
    if (recent.length > 1 && !recent.some((s) => s.hit)) return reason("missed", `You fired ${recent.length} times without a hit`);
    return reason("fair", "A close fight");
  }

  // Most common first: [{ id, count, label, fix }]
  function tally(ids) {
    const counts = {};
    for (const id of ids) counts[id] = (counts[id] || 0) + 1;
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count, ...REASONS[id] }));
  }

  AT.recap = Object.assign(AT.recap || {}, { REASONS, diagnose, tally });
})(globalThis);
