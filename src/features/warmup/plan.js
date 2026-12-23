// The one-click warm-up before a match, and what to focus on afterwards.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { mean } = AT.math;
  const VARIED = ["peek", "counter", "flash", "hold", "track", "info", "cover", "jump"];

  // The varied slot goes to whichever drill was left alone the longest.
  function variedDrill(history) {
    const lastPlayed = (id) => ((history[id] || []).slice(-1)[0] || { at: 0 }).at;
    return VARIED.reduce((a, b) => (lastPlayed(b) < lastPlayed(a) ? b : a));
  }

  const plan = (history, gun) => [
    { kind: "drill", id: "micro" },
    { kind: "drill", id: "flick" },
    { kind: "drill", id: "strafe" },
    { kind: "drill", id: variedDrill(history) },
    { kind: "gun", id: gun },
    { kind: "gun", id: gun === "ghost" ? "sheriff" : "ghost" },
    { kind: "duel", id: gun },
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
    const { strafe, duel, spray, flick } = summaries;
    const moving = Math.max(strafe ? strafe.onMove : 0, duel ? duel.onMove : 0);
    if (moving > 0.25) return "Stop first, then shoot. Let go of the movement keys before you click.";
    if (duel && duel.landed > 0 && duel.headshots < 0.25) return "Keep your crosshair at head height, even while walking.";
    if (spray && spray.drift > 0.8) return "At long range fire 1 to 3 bullets, do not spray.";
    if (flick && flick.accuracy !== undefined && flick.accuracy < 0.6) return "Slow down a little. Get the crosshair on the head, then click.";
    if (duel && duel.wins <= 6) return "Leave cover only for a moment. If you miss, hide again.";
    return "Your aim is ready. Each time you die, name one reason why.";
  }

  AT.warmup = { VARIED, variedDrill, plan, compare, focus };
})(globalThis);
