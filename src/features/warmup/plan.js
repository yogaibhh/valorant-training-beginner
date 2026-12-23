// The one-click warm-up before a match, and what to focus on afterwards.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { mean } = AT.math;
  const VARIED = ["peek", "counter", "flash", "hold", "track", "info"];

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
    if (moving > 0.25) return "Berhenti dulu, baru nembak. Lepas A atau D sebelum klik.";
    if (duel && duel.landed > 0 && duel.headshots < 0.25) return "Crosshair setinggi kepala terus, juga waktu jalan.";
    if (spray && spray.drift > 0.8) return "Lawan jauh cukup 1 sampai 3 peluru, jangan disemprot.";
    if (flick && flick.accuracy !== undefined && flick.accuracy < 0.6) return "Pelan sedikit. Pastikan crosshair sudah di kepala, baru klik.";
    if (duel && duel.wins <= 6) return "Keluar dari cover sebentar saja. Belum kena, sembunyi lagi.";
    return "Aim-mu siap. Tiap mati, sebutin satu alasannya.";
  }

  AT.warmup = { VARIED, variedDrill, plan, compare, focus };
})(globalThis);
