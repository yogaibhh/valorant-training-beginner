// The daily routine: trainer steps tick themselves, in-game steps are ticked by hand.
(function (root) {
  const AT = (root.AT = root.AT || {});

  const STEPS = [
    { id: "warmup", minutes: 10, name: "Pre-match warm-up" },
    { id: "range", minutes: 5, name: "Practice Range", inGame: true, about: "30 bots, one bullet to the head, strafe then stop." },
    { id: "dm", minutes: 10, name: "One Deathmatch", inGame: true, about: "Do not chase kills. Just practise today's focus." },
    { id: "match", minutes: 40, name: "Play", inGame: true },
    { id: "position", minutes: 3, name: "Positioning", about: "Five floor plans, fine to do after playing." },
    { id: "quiz", minutes: 3, name: "Abilities and decisions", about: "Eight questions, fine to do after playing." },
  ];

  const FOCUS = [
    "Each time you die, name one reason: position, crosshair, or still moving.",
    "Do not peek twice from the same angle.",
    "Only reload behind cover.",
    "Use your abilities every round. Do not die with all of them unused.",
    "Stay near a teammate, ready to trade if they die.",
    "Call out enemy positions whenever you see one or die.",
    "Always know where you will hide before you start shooting.",
  ];

  const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const focusFor = (date) => FOCUS[date.getDay()];
  const doneToday = (log, date) => log[dayKey(date)] || [];

  function mark(log, date, id, on) {
    const list = doneToday(log, date).filter((x) => x !== id);
    return Object.assign({}, log, { [dayKey(date)]: on ? list.concat(id) : list });
  }

  // Days in the last seven with at least one step done.
  function activeDays(log, date) {
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() - i);
      if (doneToday(log, d).length) n++;
    }
    return n;
  }

  AT.program = { STEPS, focusFor, doneToday, mark, activeDays };
})(globalThis);
