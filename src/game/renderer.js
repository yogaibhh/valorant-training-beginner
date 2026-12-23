// Draws the range in 3D with WebGL and Valorant's 103 degree horizontal view.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD } = AT.math;
  const { STRIDE, multiply, frame, at, unit, cross } = AT.mesh;
  const { FLOOR, headY } = AT.world;
  const { rigOf } = AT.rig;
  const HALF_FOV = Math.tan(51.5 * RAD);
  const GUN_FOV = Math.tan(34 * RAD);
  const WORLD = [0.05, 160], GUN = [0.02, 4]; // near and far, in metres
  // samples: smooth outlines. scale: pixels drawn, at most.
  const QUALITY = {
    best: { samples: 4, shadow: 3072, contact: 0.85, glow: 0.3, scale: 1 },
    balanced: { samples: 4, shadow: 2048, contact: 0, glow: 0.3, scale: 0.88 },
    fast: { samples: 2, shadow: 1024, contact: 0, glow: 0, scale: 0.77 },
  };

  function createRenderer(canvas, overlayCanvas) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) return null;
    const overlay = AT.createOverlay(overlayCanvas);
    const effects = new AT.Effects();
    const hands = new AT.ViewModel();
    let last = performance.now(), zoom = 1;

    // Programs, meshes and the shadow map
    function program(vs, fs) {
      const p = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(p, i);
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    }
    const S = AT.shaders;
    const scene = program(S.vertex, S.fragment);
    const caster = program(S.shadowVertex, S.shadowFragment);
    const sky = program(S.skyVertex, S.skyFragment);
    const finish = AT.createFinish(gl, program), governor = new AT.Governor();
    let quality = QUALITY.best;
    const empty = gl.createVertexArray();

    const fresh = []; // shapes the graphics chip has not seen yet
    function upload(data) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      [[3, 0], [3, 3], [3, 6], [3, 9], [1, 12]].forEach(([size, offset], i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
      });
      const model = { vao, count: data.length / STRIDE };
      fresh.push(model);
      return model;
    }
    const M = AT.models, B = AT.botModels, A = AT.handModels;
    const mesh = {
      yard: upload(M.courtyard()), orb: upload(M.orb()), flare: upload(M.flare()), barrier: upload(M.barrier()),
      crate: upload(M.cube("#a07a4c", "wood")), board: upload(M.cube("#e9e2d2", "plaster")), trim: upload(M.cube("#ece8e1")), glow: upload(M.cube("#ffffff", "glow")),
      spikeBase: upload(M.spikeBase()), smoke: upload(M.smoke()), flame: upload(M.flame()), bubble: upload(M.bubble()), patch: upload(M.patch()), barricade: upload(M.cube("#35607a", "panel")),
      hole: upload(M.disc("#14181b")), hit: upload(M.disc("#fff2a8", "glow")),
    };
    for (const name of Object.keys(B)) mesh[name] = upload(B[name]());
    Object.assign(mesh, { gripHand: upload(A.gripHand()), cupHand: upload(A.cupHand()), wrapHand: upload(A.wrapHand()), openHand: upload(A.openHand()), sleeve: upload(A.upperArm()), sleeveEnd: upload(A.foreArm()), casing: upload(A.casing()) });
    const guns = {}, maps = {};
    const mapMesh = (level) => (maps[level.data.id] = maps[level.data.id] || upload(M.town(level)));
    const gunMesh = (id, piece) => (guns[id + piece] = guns[id + piece] || upload(M.gun(id, piece)));

    let shadowMap = null;
    const shadowTarget = gl.createFramebuffer();
    function makeShadowMap(size) {
      if (shadowMap) gl.deleteTexture(shadowMap);
      shadowMap = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, shadowMap);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    function setQuality(name) {
      quality = QUALITY[name] || QUALITY.best;
      governor.limit(quality.scale);
      makeShadowMap(quality.shadow);
    }
    setQuality("best");

    // How long the graphics chip needs for a picture, where the browser tells.
    const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2"), asked = [];
    let timing = null, cost = null;
    function startTimer() {
      if (!timer || asked.length > 4) return;
      timing = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, timing);
    }
    function stopTimer() {
      if (timing) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        asked.push(timing);
        timing = null;
      }
      cost = null;
      if (!asked.length || !gl.getQueryParameter(asked[0], gl.QUERY_RESULT_AVAILABLE)) return;
      const q = asked.shift();
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) cost = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
    }
    const sunView = new Float32Array(16);
    sunView[15] = 1;
    let light = null, sunX, sunY;
    function setLight(level) {
      const next = AT.light.of(level);
      if (next === light) return;
      light = next;
      sunX = unit(cross([0, 1, 0], light.sun));
      sunY = cross(light.sun, sunX);
    }
    // The shadow map covers this many metres around the player. It moves in
    // whole texels, or shadow edges would crawl while you walk.
    function aimSun({ eyeX, eyeZ, level }) {
      const reach = level ? 40 : 26;
      [[sunX, 1 / reach], [sunY, 1 / reach], [light.sun.map((v) => -v), 1 / 70]].forEach(([axis, scale], r) => axis.forEach((v, c) => (sunView[c * 4 + r] = v * scale)));
      const texel = (2 * reach) / quality.shadow;
      [sunX, sunY].forEach((axis, r) => {
        const along = axis[0] * eyeX + axis[2] * eyeZ;
        sunView[12 + r] = (along - Math.round(along / texel) * texel) / reach;
      });
    }

    function resize() {
      const ratio = window.devicePixelRatio || 1;
      for (const c of [canvas, overlayCanvas]) {
        c.width = Math.round(canvas.clientWidth * ratio) || 1;
        c.height = Math.round(canvas.clientHeight * ratio) || 1;
      }
    }

    // Camera
    let axes, W, H;
    function look(yaw, pitch) {
      const sy = Math.sin(yaw * RAD), cy = Math.cos(yaw * RAD), sp = Math.sin(pitch * RAD), cp = Math.cos(pitch * RAD);
      axes = { right: [cy, 0, -sy], up: [-sy * sp, cp, -cy * sp], ahead: [sy * cp, sp, cy * cp] };
    }
    // eyeY lifts the camera when the player jumps and lowers it when they crouch.
    function viewMatrix(span, near, far, eyeY = 0) {
      const { right, up, ahead } = axes;
      const sx = 1 / span, sy = (1 / span) * (W / H), a = (far + near) / (far - near), b = (-2 * far * near) / (far - near);
      const m = new Float32Array(16);
      for (let c = 0; c < 3; c++) m.set([right[c] * sx, up[c] * sy, ahead[c] * a, ahead[c]], c * 4);
      for (let r = 0; r < 4; r++) m[12 + r] = -eyeY * m[4 + r];
      m[14] += b;
      return m;
    }

    // Drawing
    let shader = scene;
    function put(model, m) {
      gl.uniformMatrix4fv(shader.u.uModel, false, m);
      gl.bindVertexArray(model.vao);
      gl.drawArrays(gl.TRIANGLES, 0, model.count);
    }
    const tint = (colour, amount) => {
      gl.uniform3fv(scene.u.uTint, colour);
      gl.uniform1f(scene.u.uFlash, amount);
    };
    const fade = (v) => gl.uniform1f(scene.u.uFade, v);

    const brush = { gl, mesh, put, tint, fade, clear: () => tint([1, 1, 1], 0) };

    // Right, up and towards-the-player axes of something standing at x, z.
    function facing(x, z) {
      const d = Math.hypot(x, z) || 1;
      return { r: [z / d, 0, -x / d], o: [-x / d, 0, -z / d] };
    }

    const putAll = (pieces) => pieces.forEach(([name, m, id]) => put(id ? gunMesh(id, "all") : mesh[name], m));
    // Behind the camera, with room for a body that is close by.
    const unseen = (b) => b.x * axes.ahead[0] + b.z * axes.ahead[2] < -1.5;
    const putBot = (b) => unseen(b) || putAll(rigOf(b).pieces);

    function solids(range, dt) {
      gl.enable(gl.CULL_FACE); // the far sides of houses never show
      gl.cullFace(gl.BACK);
      put(range.level ? mapMesh(range.level) : mesh.yard, at(-range.eyeX, 0, -range.eyeZ));
      gl.disable(gl.CULL_FACE);
      for (const w of range.walls) {
        const tall = w.top - FLOOR;
        if (w.board) put(mesh.board, at(w.x, FLOOR + tall / 2, w.z + 0.06, w.half * 2, tall, 0.1));
        else {
          put(mesh.barrier, at(w.x, FLOOR, w.z, w.half * 2, tall, 1));
          put(mesh.trim, at(w.x, w.top - 0.02, w.z + 0.03, w.half * 2, 0.04, 0.09));
          if (w.top > 0) put(mesh.trim, at(w.x, 0, w.z + 0.03, w.half * 2, 0.012, 0.075));
          for (const s of [-1, 1]) put(mesh.trim, at(w.x + s * (w.half - 0.015), FLOOR + tall / 2, w.z + 0.03, 0.03, tall, 0.075));
        }
      }
      if (dt === null) gl.uniform1f(scene.u.uRim, 1);
      for (const b of range.bots) {
        if (b.crate) {
          const { r, o } = facing(b.x, b.z);
          const tall = b.feet - FLOOR;
          put(mesh.crate, frame(r.map((v) => v * 0.9), [0, tall, 0], o.map((v) => v * 0.7), [b.x, FLOOR + tall / 2, b.z]));
        }
        // The shadow pass comes first: it moves the body, the others draw it again.
        if (dt === null) putBot(b);
        else putAll(rigOf(b).update(range, dt).settle(b.x, headY(b), b.z));
      }
      if (dt === null) gl.uniform1f(scene.u.uRim, 0);
    }

    function shadows(range, dt) {
      shader = caster;
      gl.useProgram(caster.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
      gl.viewport(0, 0, quality.shadow, quality.shadow);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(caster.u.uSun, false, sunView);
      solids(range, dt);
    }

    function begin(range, dt, span) {
      W = Math.max(1, Math.round(canvas.width * governor.scale));
      H = Math.max(1, Math.round(canvas.height * governor.scale));
      startTimer();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      setLight(range.level);
      aimSun(range);
      shadows(range, dt);
      finish.begin(W, H, quality.samples);
      gl.bindTexture(gl.TEXTURE_2D, shadowMap);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      shader = scene;
      gl.useProgram(scene.p);
      gl.uniform1i(scene.u.uShadow, 0);
      gl.uniform1f(scene.u.uTexel, 1 / quality.shadow);
      gl.uniform1f(scene.u.uOpen, 1);
      gl.uniform1f(scene.u.uRim, 0);
      gl.uniform3fv(scene.u.uSunDir, light.sun);
      for (const name of AT.light.SCENE) gl.uniform3fv(scene.u[name], light[name]);
      gl.uniformMatrix4fv(scene.u.uSun, false, sunView);
      gl.uniformMatrix4fv(scene.u.uView, false, viewMatrix(span, ...WORLD, range.eyeY));
      gl.uniform3f(scene.u.uOutline, 0, 2 / W, 2 / H);
      gl.uniform1f(scene.u.uLit, 1);
      tint([1, 1, 1], 0);
      fade(1);
      introduce();
      solids(range, null);
    }

    // The first time a shape is drawn costs a moment. Doing that out of sight,
    // a few at a time, keeps it from happening in the middle of a fight.
    function introduce() {
      for (const model of fresh.splice(0, 5)) for (const blend of [false, true]) {
        if (blend) gl.enable(gl.BLEND);
        put(model, at(0, -900, 0, 0.001));
        gl.disable(gl.BLEND);
      }
    }

    function outlines(range) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK); // facing frames are mirrored, so this keeps the far side
      gl.uniform3f(scene.u.uOutline, Math.max(2, W / 760), 2 / W, 2 / H);
      range.bots.forEach(putBot);
      gl.disable(gl.DEPTH_TEST); // scanned bots show through walls
      range.bots.filter((b) => b.revealed).forEach(putBot);
      gl.enable(gl.DEPTH_TEST);
      gl.uniform3f(scene.u.uOutline, 0, 2 / W, 2 / H);
      gl.disable(gl.CULL_FACE);
    }

    // The spot to reach: glowing edges on the ground, and a beam that
    // shows through walls until you are nearly there. high: keep it out of your aim.
    function marker({ x, z, y = 0, high = false }) {
      const size = 0.55, line = 0.05;
      tint([0.37, 0.89, 0.78], 1);
      for (const s of [-1, 1]) {
        put(mesh.glow, at(x + s * size, FLOOR + y + 0.01, z, line, 0.02, size * 2 + line));
        put(mesh.glow, at(x, FLOOR + y + 0.01, z + s * size, size * 2 + line, 0.02, line));
      }
      if (Math.hypot(x, z) > 1.3) {
        gl.disable(gl.DEPTH_TEST);
        put(mesh.glow, high ? at(x, y + 1.9, z, 0.035, 2, 0.035) : at(x, y + 0.9, z, 0.05, 5, 0.05));
        gl.enable(gl.DEPTH_TEST);
      }
      tint([1, 1, 1], 0);
    }

    function details(range) {
      const { eyeX, eyeY, eyeZ } = range;
      AT.drawAbilities(brush, range);
      if (range.goal) marker(range.goal);
      for (const m of range.marks) {
        const y = m.y - eyeY, d = Math.hypot(m.x, y, m.z), o = [-m.x / d, -y / d, -m.z / d];
        const r = unit([o[2], 0, -o[0]]), u = cross(o, r), size = (m.hit ? 0.022 : 0.032) * Math.max(1, d / 14);
        put(m.hit ? mesh.hit : mesh.hole, frame(r.map((v) => v * size), u.map((v) => v * size), o, [m.x + o[0] * 0.03, m.y + o[1] * 0.03, m.z + o[2] * 0.03]));
      }
      for (const s of effects.sparks) {
        tint(s.colour, 1);
        put(mesh.glow, at(s.x - eyeX, s.y, s.z - eyeZ, s.size * (1 - s.age / s.life)));
      }
      for (const t of effects.tracers) {
        const near = (v) => [v[0] - eyeX, v[1], v[2] - eyeZ], from = near(t.from), to = near(t.to);
        const a = Math.min(1, t.age / 0.06), b = Math.min(1, a + 0.3);
        const p = (k) => from.map((v, i) => v + (to[i] - v) * k);
        const [p0, p1] = [p(a), p(b)], along = p1.map((v, i) => v - p0[i]);
        if (Math.hypot(...along) < 0.05) continue;
        const f = unit(along), r = unit(cross([0, 1, 0], f)), u = cross(f, r);
        tint([1, 0.86, 0.55], 1);
        put(mesh.glow, frame(r.map((v) => v * 0.012), u.map((v) => v * 0.012), along, p0.map((v, i) => v + along[i] / 2)));
      }
      gl.enable(gl.BLEND);
      for (const b of range.bots) if (rigOf(b).flashAt && !unseen(b)) muzzleFlash(rigOf(b).flashAt, 0.075, rigOf(b).flashTurn);
      for (const f of effects.fallen) {
        f.body = f.body || rigOf(f.bot).corpse(f.push);
        const look = f.body.at(f.age, [f.x - eyeX, f.y, f.z - eyeZ]);
        if (!look) continue;
        tint([1, 0.35, 0.4], 0.85 * look.flash);
        fade(look.fade);
        putAll(look.pieces);
      }
      fade(1);
      for (const orb of [range.orb, ...(range.moreOrbs || [])]) {
        if (!orb) continue;
        const { x, y, z } = orb;
        gl.depthMask(false); // or the halo would hide the core inside it
        for (const [size, alpha, colour] of [[0.52, 0.3, [0.1, 0.25, 1]], [0.34, 0.55, [0.2, 0.55, 1]], [0.2, 1, [1, 1, 1]]]) {
          tint(colour, 1);
          fade(alpha);
          put(mesh.orb, at(x, y, z, size));
        }
        gl.depthMask(true);
        fade(1);
      }
      gl.disable(gl.BLEND);
      tint([1, 1, 1], 0);
    }

    // An uneven star on the end of a barrel, brightest in the middle.
    function muzzleFlash({ x, y, z, at: o }, size, turn) {
      const c = Math.cos(turn), s = Math.sin(turn);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      for (const [k, alpha, colour] of [[1.5, 0.45, [1, 0.35, 0.06]], [1, 0.9, [1, 0.72, 0.3]], [0.5, 1, [1, 1, 0.85]]]) {
        const r = size * k;
        tint(colour, 1);
        fade(alpha);
        put(mesh.flare, frame(x.map((v) => v * r), y.map((v, i) => (v * c + z[i] * s) * r), y.map((v, i) => (z[i] * c - v * s) * r), o));
      }
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      fade(1);
      tint([1, 1, 1], 0);
    }

    // Your arms and gun, in front of the camera with their own field of view.
    let open = 1;
    function heldGun(range, gun, dt) {
      // In the shade of a house your hands are in the shade too.
      const sunny = !range.level || range.level.ray({ x: range.eyeX, y: range.eyeY - FLOOR, z: range.eyeZ }, { x: light.sun[0] * 40, y: light.sun[1] * 40, z: light.sun[2] * 40 }) >= 1;
      open += ((sunny ? 1 : 0.12) - open) * (1 - Math.exp(-dt / 0.11));
      gl.uniform1f(scene.u.uOpen, open);
      const camera = frame(axes.right, axes.up, axes.ahead, [0, 0, 0]);
      const show = (what, m) => put(what, multiply(camera, m)), whole = ({ x, y, z, at: o }) => frame(x, y, z, o);
      const p = hands.pose();
      gl.uniformMatrix4fv(scene.u.uView, false, viewMatrix(GUN_FOV, ...GUN));
      gl.uniform1f(scene.u.uLit, 0);
      gl.uniform1f(scene.u.uRim, 1);
      gl.depthRange(0, 0.05);
      for (const piece of ["frame", "slide", "pump", "mag"]) show(gunMesh(gun.id, piece), whole(piece === "frame" ? p.gun : p[piece]));
      for (const hand of [p.right, p.left]) show(mesh[hand.mesh], whole(hand));
      for (const arm of p.arms) {
        show(mesh.sleeve, AT.ViewModel.limb(arm.from, arm.mid));
        show(mesh.sleeveEnd, AT.ViewModel.limb(arm.mid, arm.end));
      }
      for (const c of p.casings) {
        const dir = [Math.cos(c.tilt), Math.sin(c.tilt), 0.3], f = AT.pose.aimed(dir, [0, 1, 0.2]);
        show(mesh.casing, frame(...[f.x, f.y, f.z].map((v) => v.map((n) => n * c.long)), c.at));
      }
      const turned = (f) => ({ ...["x", "y", "z", "at"].reduce((o, k) => ({ ...o, [k]: [0, 1, 2].map((i) => axes.right[i] * f[k][0] + axes.up[i] * f[k][1] + axes.ahead[i] * f[k][2]) }), {}) });
      if (hands.flashAge < 0.045) {
        const tip = AT.guns.muzzle(AT.guns.SHAPES[gun.id]);
        muzzleFlash(turned({ ...p.gun, at: AT.pose.within(p.gun, [tip.x / 100 + 0.004, tip.y / 100, 0]) }), gun.quiet ? 0.022 : 0.06, hands.flashTurn);
      }
      if (p.left.glow) {
        const { at: o, size, colour } = p.left.glow;
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        for (const [k, alpha, c] of [[1.9, 0.28, colour], [1.3, 0.5, colour], [0.8, 1, colour.map((v) => 0.5 + v * 0.5)]]) {
          tint(c, 1);
          fade(alpha);
          show(mesh.orb, at(o[0], o[1], o[2], size * k));
        }
        gl.depthMask(true);
        fade(1);
        tint([1, 1, 1], 0);
      }
      gl.disable(gl.BLEND);
      gl.depthRange(0, 1);
    }

    function backdrop(span, now) {
      gl.useProgram(sky.p);
      gl.uniform3fv(sky.u.uRight, axes.right);
      gl.uniform3fv(sky.u.uUp, axes.up);
      gl.uniform3fv(sky.u.uAhead, axes.ahead);
      gl.uniform3fv(sky.u.uSunDir, light.sun);
      for (const name of AT.light.SKY) gl.uniform3fv(sky.u[name], light[name]);
      gl.uniform2f(sky.u.uSpan, span, (span * H) / W);
      gl.uniform1f(sky.u.uTime, now);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Turns the light into a finished picture on the screen.
    function present(span, gunLens) {
      finish.end({ contact: quality.contact, glow: quality.glow, shade: light.shade }, [span, ...WORLD], gunLens);
      stopTimer();
    }

    // t is when this frame is due, which is steadier than when we got round to it.
    function clock(t) {
      const dt = Math.max(0, Math.min(0.05, (t - last) / 1000));
      if (t > last) governor.add(t - last, cost);
      last = t;
      return [t / 1000, dt];
    }

    // One frame of a drill. gun: { id, reloading, scoped, quiet } or null.
    function draw(range, flash, gun, at = performance.now()) {
      const [now, dt] = clock(at);
      zoom += (range.zoom - zoom) * (1 - Math.exp(-dt / 0.03));
      const span = HALF_FOV / zoom;
      effects.update(range, dt, now);
      look(range.viewYaw, range.viewPitch);
      begin(range, dt, span);
      outlines(range);
      details(range);
      if (gun) {
        hands.update(range, gun, dt);
        if (range.zoom < 2.4) heldGun(range, gun, dt);
      }
      backdrop(span, now);
      present(span, [GUN_FOV, ...GUN]);
      overlay.draw(range, flash);
    }

    // A shot left the gun: kick the hands, light the muzzle, draw the tracer.
    function shot(range, gun, hit) {
      hands.shot(AT.recoil.find(gun.id).category);
      if (hit) effects.lastHit = performance.now() / 1000;
      look(range.viewYaw, range.viewPitch);
      const { right, up, ahead } = axes;
      const from = [0, 1, 2].map((i) => right[i] * 0.16 - up[i] * 0.12 + ahead[i] * 1.1);
      const mark = range.marks[range.marks.length - 1] || range.trace(0, 0).point;
      const to = mark ? [mark.x, mark.y, mark.z] : ahead.map((v) => v * 23);
      from[1] += range.eyeY;
      for (const p of [from, to]) {
        p[0] += range.eyeX;
        p[2] += range.eyeZ;
      }
      effects.tracer(from, to);
    }

    // Menu backdrop: the empty yard with your main gun turning in front.
    const still = { bots: [], walls: [], marks: [], eyeX: 0, eyeY: 0, eyeZ: 0 };
    function lobby(id, time) {
      look(8 + 5 * Math.sin(time * 0.09), 5);
      begin(still, 0, 0.95);
      const b = AT.guns.bounds(AT.guns.SHAPES[id]);
      const turn = 0.32 * Math.sin(time * 0.45), c = Math.cos(turn), s = Math.sin(turn);
      const { right, up, ahead } = axes;
      const mixAxis = (a, k, d, q) => a.map((v, i) => v * k + d[i] * q);
      const barrel = mixAxis(right, -c, ahead, s), side = mixAxis(ahead, -c, right, -s);
      const scale = 0.86 / Math.max(0.42, (b.x1 - b.x0) / 100);
      const mid = [(b.x0 + b.x1) / 200, (b.y0 + b.y1) / 200];
      const spot = [0, 1, 2].map((i) => right[i] * 0.47 + up[i] * (0.06 + 0.012 * Math.sin(time * 0.9)) + ahead[i] * 1.15 - barrel[i] * mid[0] * scale - up[i] * mid[1] * scale);
      gl.uniform1f(scene.u.uLit, 0);
      gl.uniform1f(scene.u.uRim, 1);
      gl.depthRange(0, 0.05);
      put(gunMesh(id, "all"), frame(barrel.map((v) => v * scale), up.map((v) => v * scale), side.map((v) => v * scale), spot));
      gl.depthRange(0, 1);
      backdrop(0.95, time);
      present(0.95, [0.95, ...WORLD]);
      overlayCanvas.getContext("2d").clearRect(0, 0, W, H);
    }

    // Builds every gun ahead of time, a bit at a time, so switching never stutters.
    const jobs = AT.recoil ? AT.recoil.WEAPONS.flatMap(({ id }) => ["frame", "slide", "pump", "mag", "all"].map((piece) => () => gunMesh(id, piece))) : [];
    function warm() {
      const job = jobs.pop();
      if (job) job();
      return jobs.length > 0;
    }

    return { draw, shot, lobby, resize, setQuality, warm, get scale() { return governor.scale; }, get cost() { return cost; } };
  }

  AT.createRenderer = createRenderer;
})(globalThis);
