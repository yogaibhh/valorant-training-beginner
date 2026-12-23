// The one-click warm-up before a match, and what to focus on afterwards.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { mean } = AT.math;
  const VARIED = ["peek", "counter", "flash", "hold", "track", "info", "cover", "jump", "preaim", "listen"];

  // The varied slot goes to whichever drill was left alone the longest.
  function variedDrill(history, ids = VARIED) {
    const lastPlayed = (id) => ((history[id] || []).slice(-1)[0] || { at: 0 }).at;
    return ids.reduce((a, b) => (lastPlayed(b) < lastPlayed(a) ? b : a));
  }

  // Two slots follow you: the week's weak spots first, then the usual drills.
  function chosenDrills(history, weak) {
    const picked = weak.slice(0, 2).map((w) => ({ kind: "drill", id: variedDrill(history, w.drills), picked: true }));
    if (picked.length === 2) return picked;
    const strafe = { kind: "drill", id: "strafe" };
    return [strafe, picked[0] || { kind: "drill", id: variedDrill(history) }];
  }

  // Two rounds on the map: attack or defend on alternate days, then always a retake.
  const mapRounds = (date) => [Math.floor(date.getTime() / 864e5) % 2 ? "defend" : "attack", "retake"];

  const plan = (history, gun, date = new Date(), weak = []) => [
    { kind: "drill", id: "micro" },
    { kind: "drill", id: "flick" },
    ...chosenDrills(history, weak),
    { kind: "gun", id: gun },
    { kind: "gun", id: gun === "ghost" ? "sheriff" : "ghost" },
    { kind: "duel", id: gun },
    { kind: "map", id: mapRounds(date) },
  ];

  // Today's score against the average of the five before it.
  function compare(value, before, better) {
    if (value === null || before.length < 2) return null;
    const average = mean(before.slice(-5));
    const change = ((value - average) * better) / Math.max(1, Math.abs(average));
    return { average, trend: change > 0.08 ? "up" : change < -0.08 ? "down" : "same" };
  }

  // One thing to think about in the match, the most basic mistake first.
  function focus(summaries) {
    const { strafe, duel, spray, flick, map } = summaries;
    const moving = Math.max(strafe ? strafe.onMove : 0, duel ? duel.onMove : 0, map ? map.onMove : 0);
    if (moving > 0.25) return "Stop first, then shoot. Let go of the movement keys before you click.";
    if (duel && duel.landed > 0 && duel.headshots < 0.25) return "Keep your crosshair at head height, even while walking.";
    if (spray && spray.drift > 0.8) return "At long range fire 1 to 3 bullets, do not spray.";
    if (flick && flick.accuracy !== undefined && flick.accuracy < 0.6) return "Slow down a little. Get the crosshair on the head, then click.";
    if (map && map.wins < map.rounds) {
      if (map.lost.exploded) return "When the spike is down, go in early. A defuse takes 7 seconds.";
      if (map.lost.defused) return "After planting, stay where you can see the spike.";
      if (map.abilities < 0.3) return "Use an ability before you step out, every round.";
      if (map.crossfires) return "Lean out a little at a time, so only one enemy can see you.";
    }
    if (duel && duel.wins <= 6) return "Leave cover only for a moment. If you miss, hide again.";
    return "Your aim is ready. Each time you die, name one reason why.";
  }

  AT.warmup = { VARIED, mapRounds, variedDrill, plan, compare, focus };
})(globalThis);
