// The daily routine: trainer steps tick themselves, in-game steps are ticked by hand.
(function (root) {
  const AT = (root.AT = root.AT || {});

  const STEPS = [
    { id: "warmup", minutes: 7, name: "Pemanasan sebelum main" },
    { id: "range", minutes: 5, name: "Practice Range", inGame: true, about: "30 bot, satu peluru ke kepala, geser lalu berhenti." },
    { id: "dm", minutes: 10, name: "Satu Deathmatch", inGame: true, about: "Jangan kejar kill. Cuma latih fokus hari ini." },
    { id: "match", minutes: 40, name: "Main", inGame: true },
    { id: "position", minutes: 3, name: "Posisi", about: "Lima denah, boleh setelah main." },
    { id: "quiz", minutes: 3, name: "Skill dan keputusan", about: "Delapan soal, boleh setelah main." },
  ];

  const FOCUS = [
    "Tiap mati, sebutin satu alasan: posisi, crosshair, atau masih gerak.",
    "Jangan ngintip dua kali dari sudut yang sama.",
    "Reload cuma di balik cover.",
    "Pakai semua skill tiap ronde, jangan mati bawa skill utuh.",
    "Dekat dengan teman, siap balas kalau dia mati.",
    "Kasih info lokasi musuh tiap kali lihat atau mati.",
    "Selalu tahu ke mana kamu sembunyi sebelum mulai nembak.",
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
