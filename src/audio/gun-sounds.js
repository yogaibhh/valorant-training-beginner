// One voice per gun, tuned by hand towards how each one feels in the game.
// crack: brightness in Hz. thump: pitch of the body. length: seconds of body.
// echo: how much of the yard you hear. ring: metal note. quiet: silencer.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const VOICES = {
    classic: { loud: 0.5, crack: 4200, thump: 170, length: 0.07, echo: 0.35, ring: 0 },
    shorty: { loud: 0.85, crack: 3000, thump: 92, length: 0.17, echo: 0.8, ring: 0 },
    frenzy: { loud: 0.5, crack: 4800, thump: 190, length: 0.055, echo: 0.3, ring: 0 },
    ghost: { loud: 0.42, crack: 1500, thump: 150, length: 0.06, echo: 0.1, quiet: true },
    bandit: { loud: 0.68, crack: 3600, thump: 130, length: 0.1, echo: 0.5, ring: 900 },
    sheriff: { loud: 0.95, crack: 3400, thump: 88, length: 0.17, echo: 1, ring: 620 },
    stinger: { loud: 0.48, crack: 5200, thump: 200, length: 0.05, echo: 0.3, ring: 0 },
    spectre: { loud: 0.42, crack: 1700, thump: 165, length: 0.055, echo: 0.1, quiet: true },
    bucky: { loud: 0.95, crack: 2600, thump: 80, length: 0.2, echo: 0.95, ring: 0, pump: 0.32 },
    judge: { loud: 0.85, crack: 2800, thump: 90, length: 0.15, echo: 0.7, ring: 0 },
    bulldog: { loud: 0.68, crack: 3800, thump: 132, length: 0.09, echo: 0.55, ring: 700 },
    guardian: { loud: 0.85, crack: 4000, thump: 108, length: 0.13, echo: 0.9, ring: 820 },
    phantom: { loud: 0.52, crack: 2000, thump: 140, length: 0.07, echo: 0.14, quiet: true },
    vandal: { loud: 0.8, crack: 4300, thump: 118, length: 0.1, echo: 0.7, ring: 760 },
    warden: { loud: 0.85, crack: 3700, thump: 104, length: 0.13, echo: 0.85, ring: 680 },
    marshal: { loud: 0.9, crack: 4600, thump: 98, length: 0.15, echo: 1, ring: 980, pump: 0.4 },
    outlaw: { loud: 0.98, crack: 3300, thump: 76, length: 0.2, echo: 1.1, ring: 540 },
    operator: { loud: 1.1, crack: 3000, thump: 62, length: 0.28, echo: 1.4, ring: 430, pump: 0.55 },
    ares: { loud: 0.72, crack: 3300, thump: 112, length: 0.09, echo: 0.55, ring: 0 },
    odin: { loud: 0.84, crack: 2900, thump: 94, length: 0.1, echo: 0.7, ring: 0 },
  };

  // Metal on metal: a short bright tick with a little body under it.
  function click(s, to, at, gain, pitch) {
    s.noise(to, { at, seconds: 0.022, gain, type: "bandpass", from: pitch, q: 2.5 });
    s.tone(to, { at, seconds: 0.03, gain: gain * 0.35, type: "square", from: pitch * 0.42, end: pitch * 0.3 });
  }

  function fire(s, id, { far = false, pan = 0, bearing, gain = 1 } = {}) {
    const v = VOICES[id];
    const vary = 0.96 + Math.random() * 0.08;
    // Far shots lose their edge and arrive mostly as echo.
    const to = s.spot({ pan, bearing, gain: v.loud * gain * (far ? 0.26 : 1), wet: v.echo * (far ? 0.9 : 0.5) });
    const crack = v.crack * vary * (far ? 0.4 : 1);
    if (v.quiet) {
      s.noise(to, { seconds: v.length, gain: 1.5, type: "bandpass", from: crack, end: crack * 0.35, q: 0.9 });
      s.noise(to, { at: 0.004, seconds: v.length * 1.8, gain: 0.07, type: "highpass", from: 5200, attack: 0.006 });
      s.tone(to, { seconds: v.length * 1.1, gain: 0.85, from: v.thump * 1.5 * vary, end: v.thump * 0.5, drive: true });
    } else {
      s.noise(to, { seconds: 0.012, gain: 1.5, type: "highpass", from: far ? 1200 : 3000 });
      s.noise(to, { seconds: v.length, gain: 1.7, from: crack * 1.8, end: crack * 0.2 });
      s.noise(to, { at: 0.012, seconds: v.length * 2.6, gain: 0.2, from: crack * 0.4, end: 180, attack: 0.012 });
      s.tone(to, { seconds: v.length * 1.4, gain: 0.6, from: v.thump * 2.1 * vary, end: v.thump * 0.42, drive: true });
      if (v.ring && !far) s.tone(to, { at: 0.006, seconds: 0.13, gain: 0.09, type: "triangle", from: v.ring * vary, end: v.ring * 0.92 });
    }
    if (far) return;
    click(s, to, 0.034, 0.12, 3400 * vary); // the action cycling
    if (v.pump) {
      click(s, to, v.pump, 0.26, 1500);
      click(s, to, v.pump + 0.15, 0.32, 2100);
    }
  }

  // Magazine out, magazine in, bolt. Spread over the gun's own reload time.
  function reload(s, id, seconds) {
    const to = s.spot({ pan: 0.15, gain: 1.2, wet: 0.08 });
    const heavy = VOICES[id].thump < 115 ? 0.8 : 1;
    s.noise(to, { at: seconds * 0.12, seconds: 0.09, gain: 0.2, type: "bandpass", from: 1400 * heavy, end: 2600, q: 1.2, attack: 0.03 });
    click(s, to, seconds * 0.14, 0.3, 1900 * heavy);
    s.noise(to, { at: seconds * 0.52, seconds: 0.07, gain: 0.18, type: "bandpass", from: 2400, end: 1200, q: 1.2, attack: 0.03 });
    click(s, to, seconds * 0.56, 0.5, 1300 * heavy);
    s.tone(to, { at: seconds * 0.56, seconds: 0.06, gain: 0.35, from: 170, end: 80 });
    click(s, to, seconds * 0.82, 0.34, 2300 * heavy);
    click(s, to, seconds * 0.82 + 0.09, 0.45, 1700 * heavy);
  }

  function equip(s) {
    const to = s.spot({ pan: 0.15, gain: 1.3, wet: 0.08 });
    s.noise(to, { seconds: 0.12, gain: 0.14, type: "bandpass", from: 900, end: 2600, q: 0.8, attack: 0.05 });
    click(s, to, 0.14, 0.34, 1800);
    click(s, to, 0.22, 0.42, 2500);
  }

  AT.gunSounds = { VOICES, click, fire, reload, equip };
})(globalThis);
