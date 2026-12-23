// The instruments every sound is built from: filtered noise, gliding tones and
// the echo of the yard. No audio files. Works on a live or an offline context.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const SILENT = 0.0001;

  function createSynth(context, volume) {
    const out = context.createGain();
    out.gain.value = volume;
    const limit = context.createDynamicsCompressor();
    Object.entries({ threshold: -10, knee: 6, ratio: 12, attack: 0.001, release: 0.09 }).forEach(([k, v]) => (limit[k].value = v));
    limit.connect(out).connect(context.destination);
    const mix = context.createGain();
    mix.gain.value = 2.4;
    mix.connect(limit);

    const second = context.sampleRate;
    function buffer(seconds, fill, channels = 1) {
      const b = context.createBuffer(channels, Math.ceil(second * seconds), second);
      for (let c = 0; c < channels; c++) fill(b.getChannelData(c), c);
      return b;
    }
    const hiss = buffer(1.5, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });

    // Stone walls 24 metres away: a slap back, then a darkening tail.
    const echo = context.createConvolver();
    echo.buffer = buffer(1.6, (d) => {
      let soft = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / second;
        const dark = Math.min(0.92, 0.35 + t * 0.6);
        soft = soft * dark + (Math.random() * 2 - 1) * (1 - dark);
        const slap = t > 0.06 && t < 0.075 ? 1.4 : 0;
        d[i] = soft * (Math.exp(-t * 4.2) * Math.min(1, t / 0.02) + slap);
      }
    }, 2);
    echo.connect(mix);

    const curve = new Float32Array(1024).map((_, i) => Math.tanh((i / 512 - 1) * 2.6));

    // Where a sound comes from, in degrees clockwise from where you look. The browser's
    // head model does left, right, front and behind. Behind you it also gets duller.
    function direction(bearing) {
      const a = (bearing * Math.PI) / 180, behind = Math.max(0, -Math.cos(a));
      const dull = context.createBiquadFilter();
      dull.type = "lowpass";
      dull.Q.value = 0.5;
      dull.frequency.value = 16000 * 0.14 ** behind;
      const head = context.createPanner();
      Object.assign(head, { panningModel: "HRTF", distanceModel: "linear", rolloffFactor: 0 });
      head.positionX.value = Math.sin(a);
      head.positionZ.value = -Math.cos(a);
      dull.connect(head);
      return [dull, head];
    }

    function leftRight(pan) {
      const side = context.createStereoPanner();
      side.pan.value = Math.max(-1, Math.min(1, pan));
      return [side, side];
    }

    // A place for one sound: a bearing or just left and right, how loud, how much echo.
    function spot({ pan = 0, bearing, gain = 1, wet = 0 } = {}) {
      const node = context.createGain();
      node.gain.value = gain;
      const [into, side] = bearing === undefined ? leftRight(pan) : direction(bearing);
      node.connect(into);
      side.connect(mix);
      if (wet) {
        const send = context.createGain();
        send.gain.value = wet;
        side.connect(send).connect(echo);
      }
      return node;
    }

    function shape(gain, at, attack, seconds) {
      const v = context.createGain();
      v.gain.setValueAtTime(SILENT, at);
      v.gain.exponentialRampToValueAtTime(Math.max(SILENT, gain), at + attack);
      v.gain.exponentialRampToValueAtTime(SILENT, at + attack + seconds);
      return v;
    }

    function noise(to, { at = 0, seconds, gain, type = "lowpass", from, end = from, q = 0.7, attack = 0.001 }) {
      const start = context.currentTime + at;
      const source = context.createBufferSource();
      source.buffer = hiss;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(end, start + attack + seconds);
      source.connect(filter).connect(shape(gain, start, attack, seconds)).connect(to);
      source.start(start, Math.random());
      source.stop(start + attack + seconds + 0.02);
    }

    function tone(to, { at = 0, seconds, gain, type = "sine", from, end = from, attack = 0.001, drive = false }) {
      const start = context.currentTime + at;
      const source = context.createOscillator();
      source.type = type;
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(end, start + attack + seconds);
      const v = shape(gain, start, attack, seconds);
      if (drive) {
        const bend = context.createWaveShaper();
        bend.curve = curve;
        source.connect(v).connect(bend).connect(to);
      } else source.connect(v).connect(to);
      source.start(start);
      source.stop(start + attack + seconds + 0.02);
    }

    return { context, spot, noise, tone, setVolume: (v) => out.gain.setTargetAtTime(v, context.currentTime, 0.02) };
  }

  AT.createSynth = createSynth;
})(globalThis);
