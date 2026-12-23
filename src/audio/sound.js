// Every sound the trainer can make, by name.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const guns = AT.gunSounds;
  // Original motif: each kill in a row lands one step higher.
  const KILL_NOTES = [392, 466.16, 523.25, 587.33, 698.46];

  const SOUNDS = {
    shot: (s, id, place) => guns.fire(s, id, place),
    reload: (s, id, seconds) => guns.reload(s, id, seconds),
    equip: (s) => guns.equip(s),
    empty: (s) => guns.click(s, s.spot({ pan: 0.15, gain: 1.8 }), 0, 0.4, 2600),
    scope: (s) => {
      const to = s.spot({ gain: 1.1 });
      s.noise(to, { seconds: 0.07, gain: 0.2, type: "bandpass", from: 1100, end: 3200, q: 1, attack: 0.02 });
      guns.click(s, to, 0.06, 0.25, 3000);
    },

    // Bullet lands: helmet ping for the head, dull knock for the body.
    hit: (s, kind) => {
      const to = s.spot({ gain: kind === "head" ? 1.7 : 1.4, wet: 0.1 });
      if (kind === "head") {
        s.noise(to, { seconds: 0.03, gain: 0.5, type: "bandpass", from: 5200, end: 3000, q: 1.4 });
        [[1865, 0.3, 0.2], [2794, 0.2, 0.15], [4310, 0.12, 0.1], [6240, 0.06, 0.06]].forEach(([from, gain, seconds]) =>
          s.tone(to, { seconds, gain, from: from * 1.02, end: from }));
        s.tone(to, { seconds: 0.07, gain: 0.5, from: 330, end: 110, drive: true });
      } else {
        s.noise(to, { seconds: 0.045, gain: 0.5, type: "bandpass", from: 1500, end: 500, q: 1 });
        s.tone(to, { seconds: 0.06, gain: 0.5, from: 240, end: 90 });
      }
    },

    // Kill confirm: a low hit, a rush of air, then the note for this streak.
    kill: (s, streak, kind) => {
      const to = s.spot({ gain: 0.55, wet: 0.35 });
      const step = Math.min(streak, KILL_NOTES.length) - 1;
      const note = KILL_NOTES[step];
      s.tone(to, { seconds: 0.26, gain: 0.95, from: 150, end: 42, drive: true });
      s.noise(to, { seconds: 0.16, gain: 0.2, type: "bandpass", from: 900, end: 5200, q: 0.8, attack: 0.05 });
      [[1, "sawtooth", 0.12], [1.5, "triangle", 0.2], [2, "triangle", 0.22], [3, "sine", 0.08]].forEach(([k, type, gain]) =>
        s.tone(to, { at: 0.045, seconds: 0.42, gain, type, from: note * k }));
      if (kind === "head") s.tone(to, { at: 0.045, seconds: 0.5, gain: 0.12, from: note * 4 });
      if (step === KILL_NOTES.length - 1) [0.11, 0.2, 0.29].forEach((at, i) =>
        s.tone(to, { at, seconds: 0.5, gain: 0.18, type: "triangle", from: note * [1.189, 1.498, 2][i] }));
    },

    // Boots on stone.
    step: (s, { pan = 0, far = false } = {}) => {
      const to = s.spot({ pan, gain: far ? 1.5 : 0.8, wet: far ? 0.4 : 0.08 });
      const vary = 0.85 + Math.random() * 0.3;
      s.tone(to, { seconds: 0.05, gain: 0.5, from: 135 * vary, end: 60 });
      s.noise(to, { seconds: 0.04, gain: 0.4, from: 1500 * vary, end: 300 });
      s.noise(to, { at: 0.03, seconds: 0.05, gain: 0.09, type: "bandpass", from: 3400 * vary, q: 0.8, attack: 0.012 });
    },

    hurt: (s) => {
      const to = s.spot({ gain: 0.7 });
      s.tone(to, { seconds: 0.13, gain: 0.8, from: 125, end: 48, drive: true });
      s.noise(to, { seconds: 0.07, gain: 0.4, from: 900, end: 200 });
    },

    flashThrow: (s, { pan = 0, seconds = 0.9 } = {}) => {
      const to = s.spot({ pan, gain: 0.9, wet: 0.3 });
      s.noise(to, { seconds: 0.2, gain: 0.4, type: "bandpass", from: 700, end: 2400, q: 1.5, attack: 0.06 });
      s.tone(to, { at: 0.08, seconds: 0.08, gain: 0.16, attack: seconds - 0.16, from: 420, end: 1900 });
    },
    flashPop: (s, { pan = 0, blind = false } = {}) => {
      const to = s.spot({ pan, gain: 0.75, wet: 0.7 });
      s.noise(to, { seconds: 0.13, gain: 0.8, type: "highpass", from: 2200 });
      s.tone(to, { seconds: 0.2, gain: 0.7, from: 420, end: 70, drive: true });
      if (blind) s.tone(s.spot({ gain: 0.2 }), { at: 0.05, seconds: 1.5, gain: 0.3, from: 3150 });
    },

    // Countdown, round end and menus.
    tick: (s) => s.tone(s.spot({ gain: 0.8, wet: 0.1 }), { seconds: 0.07, gain: 0.5, type: "triangle", from: 740 }),
    start: (s) => {
      const to = s.spot({ gain: 0.5, wet: 0.4 });
      s.tone(to, { seconds: 0.35, gain: 0.6, from: 190, end: 55, drive: true });
      [587.33, 880].forEach((from) => s.tone(to, { seconds: 0.4, gain: 0.22, type: "triangle", from }));
    },
    won: (s) => [[0.28, 523.25], [0.38, 783.99]].forEach(([at, from]) => {
      const to = s.spot({ gain: 0.35, wet: 0.5 });
      s.tone(to, { at, seconds: 0.45, gain: 0.35, type: "triangle", from });
      s.tone(to, { at, seconds: 0.35, gain: 0.08, type: "sawtooth", from: from / 2 });
    }),
    lost: (s) => [[0.05, 311.13], [0.2, 207.65]].forEach(([at, from]) => {
      const to = s.spot({ gain: 0.4, wet: 0.5 });
      s.tone(to, { at, seconds: 0.55, gain: 0.35, type: "triangle", from });
      s.tone(to, { at, seconds: 0.4, gain: 0.3, from: from / 3, end: from / 5 });
    }),
    hover: (s) => s.tone(s.spot({ gain: 0.25 }), { seconds: 0.025, gain: 0.5, type: "triangle", from: 1500, end: 1200 }),
    press: (s) => {
      const to = s.spot({ gain: 0.7, wet: 0.08 });
      guns.click(s, to, 0, 0.35, 2200);
      s.tone(to, { seconds: 0.09, gain: 0.45, type: "triangle", from: 440, end: 660 });
    },
  };

  // Browsers only allow sound after a click, so the live synth starts then.
  let live = null;
  const volume = () => AT.store.data.volume ** 1.6;
  function wake() {
    live = live || AT.createSynth(new AudioContext({ latencyHint: "interactive" }), volume());
    if (live.context.state === "suspended") live.context.resume();
  }
  const play = (name) => (...args) => {
    if (live && AT.store.data.volume > 0) SOUNDS[name](live, ...args);
  };

  AT.sound = Object.assign({ SOUNDS, wake, setVolume: () => live && live.setVolume(volume()) },
    Object.fromEntries(Object.keys(SOUNDS).map((name) => [name, play(name)])));
})(globalThis);
