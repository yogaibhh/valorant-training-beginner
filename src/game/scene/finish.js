// Draws the scene to its own smooth, high-range picture, then finishes it:
// contact shadows, edge light, glow and colour.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const GLOW_STEPS = 4;
  const REACH = { world: 0.75, gun: 0.035 }; // metres a contact shadow spreads

  function createFinish(gl, program) {
    const wide = Boolean(gl.getExtension("EXT_color_buffer_float"));
    const LIGHT = wide ? gl.R11F_G11F_B10F : gl.RGBA8;
    const F = AT.finishShaders;
    const run = Object.fromEntries(["metres", "contact", "calm", "bright", "down", "up", "grade"].map((n) => [n, program(F.full, F[n])]));
    const empty = gl.createVertexArray();
    let size = null, made = [], T = null;

    function texture(format, w, h, filter) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      made.push(() => gl.deleteTexture(t));
      return t;
    }
    function target(colour, depth) {
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour, 0);
      if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
      made.push(() => gl.deleteFramebuffer(f));
      return f;
    }
    const picture = (format, w, h) => {
      const tex = texture(format, w, h, gl.LINEAR);
      return { tex, w, h, target: target(tex) };
    };

    function build(w, h, samples) {
      made.forEach((free) => free());
      made = [];
      const colour = texture(LIGHT, w, h, gl.LINEAR), depth = texture(gl.DEPTH_COMPONENT24, w, h, gl.NEAREST);
      T = { colour, depth, flat: target(colour, depth) };
      const most = Math.min(samples, ...gl.getInternalformatParameter(gl.RENDERBUFFER, LIGHT, gl.SAMPLES).slice(0, 1));
      T.smooth = T.flat;
      if (most > 1) {
        T.smooth = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.smooth);
        for (const [format, slot] of [[LIGHT, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
          const b = gl.createRenderbuffer();
          gl.bindRenderbuffer(gl.RENDERBUFFER, b);
          gl.renderbufferStorageMultisample(gl.RENDERBUFFER, most, format, w, h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, b);
          made.push(() => gl.deleteRenderbuffer(b));
        }
        const f = T.smooth;
        made.push(() => gl.deleteFramebuffer(f));
      }
      const half = (v, n) => Math.max(1, v >> n);
      T.metres = { tex: texture(wide ? gl.R32F : gl.RGBA8, half(w, 1), half(h, 1), gl.NEAREST), w: half(w, 1), h: half(h, 1) };
      T.metres.target = target(T.metres.tex);
      T.raw = picture(gl.RG8, half(w, 1), half(h, 1));
      T.contact = picture(gl.RG8, half(w, 1), half(h, 1));
      T.glow = Array.from({ length: GLOW_STEPS }, (_, i) => picture(LIGHT, half(w, i + 1), half(h, i + 1)));
      size = { w, h, samples };
    }

    // Where the scene should be drawn to, w by h pixels.
    function begin(w, h, samples) {
      if (!size || size.w !== w || size.h !== h || size.samples !== samples) build(w, h, samples);
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.smooth);
      gl.viewport(0, 0, w, h);
    }

    function pass(name, to, inputs, set) {
      const { p, u } = run[name];
      gl.useProgram(p);
      Object.entries(inputs).forEach(([key, tex], i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(u[key], i);
      });
      if (set) set(u);
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.target : null);
      gl.viewport(0, 0, to ? to.w : gl.drawingBufferWidth, to ? to.h : gl.drawingBufferHeight);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // The numbers that turn depth back into metres.
    const lens = (span, near, far, reach) => [span, (far + near) / (far - near), (-2 * far * near) / (far - near), reach];

    // look: { contact, glow, shade }. world and gun: [span, near, far].
    function end(look, world, gun) {
      const { w, h } = size;
      if (T.smooth !== T.flat) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.smooth);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.flat);
        gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | (look.contact ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST);
        gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(empty);
      if (look.contact) {
        const lenses = (u) => {
          gl.uniform4fv(u.uWorld, lens(...world, REACH.world));
          gl.uniform4fv(u.uGun, lens(...gun, REACH.gun));
        };
        pass("metres", T.metres, { uDepth: T.depth }, lenses);
        pass("contact", T.raw, { uDepth: T.metres.tex }, (u) => {
          lenses(u);
          gl.uniform1f(u.uAspect, h / w);
          gl.uniform2f(u.uPixel, 1 / T.raw.w, 1 / T.raw.h);
        });
        pass("calm", T.contact, { uRaw: T.raw.tex, uDepth: T.metres.tex }, (u) => gl.uniform2f(u.uPixel, 1 / T.raw.w, 1 / T.raw.h));
      }
      if (look.glow) {
        const from = (tex, tw, th) => [{ uFrom: tex }, (u) => gl.uniform2f(u.uPixel, 1 / tw, 1 / th)];
        pass("bright", T.glow[0], ...from(T.colour, w, h));
        for (let i = 1; i < GLOW_STEPS; i++) pass("down", T.glow[i], ...from(T.glow[i - 1].tex, T.glow[i - 1].w, T.glow[i - 1].h));
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = GLOW_STEPS - 1; i > 0; i--) pass("up", T.glow[i - 1], ...from(T.glow[i].tex, T.glow[i].w, T.glow[i].h));
        gl.disable(gl.BLEND);
      }
      pass("grade", null, { uScene: T.colour, uContact: T.contact.tex, uGlow: T.glow[0].tex }, (u) => {
        gl.uniform2f(u.uUse, look.contact, look.glow);
        gl.uniform3fv(u.uShade, look.shade);
      });
      gl.activeTexture(gl.TEXTURE0);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }

    return { begin, end, wide };
  }

  AT.createFinish = createFinish;
})(globalThis);
