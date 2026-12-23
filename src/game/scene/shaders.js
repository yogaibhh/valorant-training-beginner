// GLSL for the scene, its shadows and the sky.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const NOISE = `
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.2; }`;

  const vertex = `#version 300 es
    layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNormal; layout(location = 2) in vec3 aOut;
    layout(location = 3) in vec3 aColour; layout(location = 4) in float aMaterial;
    uniform mat4 uModel, uView, uSun; uniform vec3 uOutline; // pixels, then pixel size
    out vec3 vWorld, vLocal, vNormal, vColour; out vec4 vShade; flat out int vMaterial;
    void main() {
      vec4 world = uModel * vec4(aPos, 1.0);
      vWorld = world.xyz; vLocal = aPos; vColour = aColour; vMaterial = int(aMaterial + 0.5);
      vNormal = normalize(mat3(uModel) * aNormal);
      vShade = uSun * vec4(world.xyz + vNormal * 0.03, 1.0);
      gl_Position = uView * world;
      if (uOutline.x > 0.0) {
        vec4 tip = uView * vec4(world.xyz + mat3(uModel) * aOut * 0.05, 1.0);
        vec2 push = tip.xy / tip.w - gl_Position.xy / gl_Position.w;
        gl_Position.xy += normalize(push / uOutline.yz + 1e-6) * uOutline.x * uOutline.yz * gl_Position.w;
        // Held a little further away, so only the edge of the whole body shows.
        vec4 back = uView * vec4(world.xyz + normalize(world.xyz) * 0.2, 1.0);
        gl_Position.z = back.z / back.w * gl_Position.w;
      }
    }`;

  const fragment = `#version 300 es
    precision highp float; precision highp sampler2DShadow;
    in vec3 vWorld, vLocal, vNormal, vColour; in vec4 vShade; flat in int vMaterial;
    uniform sampler2DShadow uShadow; uniform vec3 uSunDir, uOutline, uTint, uSunlight, uGroundLight, uSkyLight, uHaze; uniform float uLit, uFade, uFlash, uRim, uTexel, uOpen;
    out vec4 colour;
    ${NOISE}
    float shade() {
      vec3 p = vShade.xyz * 0.5 + 0.5;
      if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 1.0;
      float s = 0.0; // nine soft taps, the middle ones count most
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
        s += texture(uShadow, vec3(p.xy + vec2(x, y) * uTexel * 1.35, p.z - 0.0009)) * float((2 - abs(x)) * (2 - abs(y)));
      return s / 16.0;
    }
    // Everything here is linear light. The finishing pass turns it into screen colours.
    void main() {
      if (uOutline.x > 0.0) { colour = vec4(1.0, 0.16, 0.2, uFade); return; }
      vec3 n = normalize(vNormal), base = vColour, view = normalize(-vWorld);
      float gloss = 0.0;
      if (vMaterial == 1 || vMaterial == 7) {
        vec2 t = vLocal.xz / 2.0, c = abs(fract(t) - 0.5), id = floor(t);
        float w = max(fwidth(t.x), fwidth(t.y));
        float line = smoothstep(0.5 - 0.012 - w, 0.5 - 0.004, max(c.x, c.y)) * clamp(0.03 / max(w, 0.001), 0.0, 1.0);
        base *= 0.9 + 0.16 * hash(id) + 0.12 * (fbm(vLocal.xz * 1.7) - 0.5);
        base = mix(base, base * 0.55, line);
        float edge = length(vLocal.xz);
        if (vMaterial == 1) base *= 1.0 - 0.35 * smoothstep(21.0, 24.0, edge) * step(edge, 24.2);
      } else if (vMaterial == 2) {
        vec2 wall = vec2(vLocal.x + vLocal.z, vLocal.y);
        base *= 0.93 + 0.14 * fbm(wall * 0.9);
        base *= 1.0 + 0.055 * (smoothstep(0.46, 0.54, fbm(wall * vec2(0.55, 1.5) + 11.0)) - 0.5); // broad brush strokes
        base *= 1.0 - 0.18 * (1.0 - smoothstep(-1.6, 0.2, vLocal.y));
      } else if (vMaterial == 3) {
        float board = abs(fract(vLocal.y * 4.0) - 0.5);
        base *= 0.86 + 0.22 * noise(vec2((vLocal.x + vLocal.z) * 3.0, vLocal.y * 40.0));
        base *= mix(0.6, 1.0, smoothstep(0.0, 0.05, 0.5 - board));
      } else if (vMaterial == 4) gloss = 0.55;
      else if (vMaterial == 5) { colour = vec4(mix(base, uTint, uFlash) * 1.35, uFade); return; }
      else if (vMaterial == 6) {
        base *= 0.92 + 0.12 * noise(vLocal.xy * 9.0);
        gloss = 0.12;
      } else if (vMaterial == 8) { // corrugated steel, or rows of roof tiles
        float along = abs(n.y) > 0.3 ? vLocal.x + vLocal.z : abs(n.x) > 0.5 ? vLocal.z : vLocal.x;
        float w = fwidth(along * 3.6), rib = abs(fract(along * 3.6) - 0.5) * 2.0;
        base *= mix(0.7 + 0.42 * smoothstep(0.25, 0.75, rib), 0.91, clamp(w * 1.4, 0.0, 1.0));
        base *= 0.94 + 0.1 * fbm(vLocal.xy + vLocal.z);
        gloss = 0.1;
      }
      if (vMaterial == 9) { // smoke: soft swirls, no hard light
        float puff = fbm(vLocal.xy * 3.0 + vLocal.z * 2.0) + 0.5 * fbm(vLocal.zy * 6.0);
        colour = vec4(base * (0.55 + 0.6 * puff) * (0.85 + 0.25 * vLocal.y), uFade);
        return;
      }
      if (vMaterial == 10) { // flames: a rising noise cut out of a card, uTint is (time, seed)
        float h = vLocal.y, across = abs(vLocal.x) * 2.0;
        float n1 = fbm(vec2(vLocal.x * 4.0 + uTint.y * 9.0, h * 2.2 - uTint.x * 2.4));
        float body = n1 * 1.5 + 0.8 - across * across * 1.9 - across * h * 0.5 - h * 1.25 - 0.5 * smoothstep(0.18, 0.0, h) * (0.4 + across);
        if (body < 0.4) discard;
        colour = vec4(mix(vec3(1.0, 0.16, 0.02), vec3(1.7, 1.15, 0.38), smoothstep(0.5, 1.0, body)), uFade * smoothstep(0.4, 0.55, body));
        return;
      }
      base = mix(base, uTint, uFlash);
      float sun = max(dot(n, uSunDir), 0.0) * mix(1.0, shade(), uLit) * uOpen;
      vec3 ambient = mix(uGroundLight, uSkyLight, n.y * 0.5 + 0.5);
      vec3 light = ambient * 0.82 + uSunlight * sun;
      vec3 result = base * light;
      result += gloss * pow(max(dot(n, normalize(uSunDir + view)), 0.0), 34.0) * vec3(1.0, 0.94, 0.85) * (0.35 + sun);
      // Smooth things mirror the sky, more so at a flat angle. Bodies and guns get a rim of light.
      float slant = 1.0 - max(dot(n, view), 0.0);
      vec3 seen = reflect(-view, n);
      vec3 mirror = mix(uGroundLight * 0.7, uSkyLight * 1.15, smoothstep(-0.25, 0.55, seen.y));
      result += mirror * gloss * (0.12 + 0.75 * slant * slant * slant);
      result += (uSkyLight * 0.5 + uSunlight * 0.25 * uOpen) * uRim * slant * slant * (0.35 + 0.65 * max(n.y, 0.0)) * 0.4;
      float far = length(vWorld);
      result = mix(result, uHaze, 0.75 * smoothstep(20.0, 95.0, far));
      colour = vec4(result, uFade);
    }`;

  const shadowVertex = `#version 300 es
    layout(location = 0) in vec3 aPos; uniform mat4 uModel, uSun;
    void main() { gl_Position = uSun * uModel * vec4(aPos, 1.0); }`;
  const shadowFragment = `#version 300 es
    precision mediump float; void main() {}`;

  const skyVertex = `#version 300 es
    uniform vec3 uRight, uUp, uAhead; uniform vec2 uSpan; out vec3 vDir;
    void main() {
      vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
      vDir = uAhead + uRight * p.x * uSpan.x + uUp * p.y * uSpan.y;
      gl_Position = vec4(p, 1.0, 1.0);
    }`;
  const skyFragment = `#version 300 es
    precision highp float; in vec3 vDir; uniform vec3 uSunDir, uLow, uHigh, uCloud, uGlow, uRidge, uPeak; uniform float uTime; out vec4 colour;
    ${NOISE}
    void main() {
      vec3 d = normalize(vDir);
      vec3 sky = mix(uLow, uHigh, smoothstep(0.0, 0.55, d.y));
      vec2 p = d.xz / max(d.y + 0.12, 0.05);
      float cloud = smoothstep(0.52, 0.82, fbm(p * 1.1 + uTime * 0.006)) * smoothstep(0.02, 0.25, d.y);
      sky = mix(sky, uCloud, cloud * 0.8);
      float s = max(dot(d, uSunDir), 0.0);
      sky += uGlow * (pow(s, 900.0) + 0.22 * pow(s, 14.0));
      float a = atan(d.x, d.z);
      float ridge = 0.10 + 0.055 * noise(vec2(a * 3.0 + 9.0, 1.0)) + 0.03 * noise(vec2(a * 11.0 + 40.0, 4.0));
      if (uPeak.y > 0.0) { // a volcano: direction, height and width
        float off = abs(mod(a - uPeak.x + 9.42478, 6.28319) - 3.14159) / uPeak.z;
        float cone = uPeak.y * pow(max(1.0 - off, 0.0), 1.45) + 0.012 * noise(vec2(a * 40.0, 2.0)) * step(off, 1.0);
        float rim = uPeak.y * 0.8 - 0.012 * noise(vec2(a * 60.0, 7.0));
        cone = min(cone, rim);
        float plume = fbm(vec2(off * 7.0 - uTime * 0.01, d.y * 9.0 - uTime * 0.03)) * smoothstep(0.34 + (d.y - rim) * 0.5, 0.0, off) * smoothstep(rim - 0.02, rim + 0.05, d.y) * smoothstep(rim + 0.42, rim, d.y);
        sky = mix(sky, uCloud * 0.86, clamp(plume * 1.5, 0.0, 0.85));
        vec3 slope = mix(uRidge * 0.62, uRidge * 0.9, smoothstep(uPeak.y, 0.05, d.y)) * (0.92 + 0.16 * noise(vec2(a * 30.0, d.y * 14.0)));
        sky = mix(sky, slope, 1.0 - smoothstep(cone - 0.003, cone, d.y));
      }
      sky = mix(sky, uRidge, 1.0 - smoothstep(ridge - 0.003, ridge, d.y));
      colour = vec4(pow(max(sky, vec3(0.0)), vec3(2.2)), 1.0);
    }`;

  AT.shaders = { vertex, fragment, shadowVertex, shadowFragment, skyVertex, skyFragment };
})(globalThis);
