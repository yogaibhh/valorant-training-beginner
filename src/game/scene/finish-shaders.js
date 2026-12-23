// GLSL for what happens to a finished picture: soft contact shadows, painted
// edge light, glow, and the step from light to screen colours.
(function (root) {
  const AT = (root.AT = root.AT || {});

  const full = `#version 300 es
    out vec2 vUv;
    void main() {
      vUv = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
      gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
    }`;

  // Depth as metres, one for every four pixels. Below zero: the gun in your hands,
  // which has its own depth range and field of view.
  const metres = `#version 300 es
    precision highp float; in vec2 vUv; out vec4 colour;
    uniform highp sampler2D uDepth; uniform vec4 uWorld, uGun;
    void main() {
      float d = texture(uDepth, vUv).r, gun = step(d, 0.05);
      vec4 lens = mix(uWorld, uGun, gun);
      colour = vec4(lens.z / (mix(d, d / 0.05, gun) * 2.0 - 1.0 - lens.y) * (1.0 - 2.0 * gun), 0.0, 0.0, 1.0);
    }`;

  // Red: how open a spot is. Green: how much of an outer edge it is.
  const contact = `#version 300 es
    precision highp float; in vec2 vUv; out vec4 colour;
    uniform highp sampler2D uDepth; uniform vec4 uWorld, uGun; uniform float uAspect; uniform vec2 uPixel;
    vec4 spot(vec2 uv) { // where this pixel is, and whether it belongs to the gun
      float d = texture(uDepth, uv).r, gun = step(d, 0.0), z = abs(d);
      return vec4((uv * 2.0 - 1.0) * vec2(1.0, uAspect) * mix(uWorld.x, uGun.x, gun) * z, z, gun);
    }
    void main() {
      vec4 c = spot(vUv);
      if (c.z > 90.0) { colour = vec4(1.0, 0.0, 0.0, 1.0); return; }
      vec4 l = spot(vUv - vec2(uPixel.x, 0.0)), r = spot(vUv + vec2(uPixel.x, 0.0));
      vec4 b = spot(vUv - vec2(0.0, uPixel.y)), t = spot(vUv + vec2(0.0, uPixel.y));
      vec3 dx = abs(r.z - c.z) < abs(c.z - l.z) ? r.xyz - c.xyz : c.xyz - l.xyz;
      vec3 dy = abs(t.z - c.z) < abs(c.z - b.z) ? t.xyz - c.xyz : c.xyz - b.xyz;
      vec3 n = normalize(cross(dx, dy));
      if (dot(n, c.xyz) > 0.0) n = -n;

      vec4 lens = mix(uWorld, uGun, c.w);
      float reach = lens.w, wide = min(reach / (c.z * lens.x) * 0.5, 0.14);
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
      float dark = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = turn + float(i) * 2.3999632, k = sqrt((float(i) + 0.5) / 8.0) * wide;
        vec4 p = spot(vUv + vec2(cos(a), sin(a) / uAspect) * k);
        vec3 v = p.xyz - c.xyz;
        float d2 = dot(v, v), near = max(0.0, 1.0 - d2 / (reach * reach));
        dark += (p.w == c.w ? 1.0 : 0.0) * near * max(0.0, dot(v, n) / sqrt(d2 + 1e-6) - 0.12);
      }
      float open = 1.0 - min(1.0, dark / 8.0 * 2.9) * smoothstep(80.0, 30.0, c.z);

      // 1/z is straight across any flat face, so only real edges bend it.
      float w = 1.0 / c.z, bend = -(1.0 / l.z + 1.0 / r.z + 1.0 / b.z + 1.0 / t.z - 4.0 * w) / (w * 2.0 * lens.x * uPixel.x);
      float same = step(abs(l.w + r.w + b.w + t.w - 4.0 * c.w), 0.5);
      float edge = smoothstep(0.35, 1.3, bend) * (1.0 - smoothstep(4.0, 9.0, bend)) * same * smoothstep(34.0, 12.0, c.z);
      colour = vec4(open, edge, 0.0, 1.0);
    }`;

  // Averages the 4 by 4 pattern away, without crossing from one thing to the next.
  const calm = `#version 300 es
    precision highp float; in vec2 vUv; out vec4 colour;
    uniform sampler2D uRaw; uniform highp sampler2D uDepth; uniform vec2 uPixel;
    float w(vec2 uv) { return texture(uDepth, uv).r; }
    void main() {
      float mid = w(vUv), sum = 0.0, all = 0.0, edge = 0.0;
      for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
        vec2 uv = vUv + (vec2(x, y) + 0.5) * uPixel;
        float k = max(0.02, 1.0 - 9.0 * abs(w(uv) / mid - 1.0));
        vec2 raw = texture(uRaw, uv).rg;
        sum += raw.r * k;
        if (x + 1 == clamp(x + 1, 0, 1) && y + 1 == clamp(y + 1, 0, 1)) edge += raw.g * 0.25;
        all += k;
      }
      colour = vec4(sum / all, edge, 0.0, 1.0);
    }`;

  // Only what is brighter than the screen can show starts to glow.
  const bright = `#version 300 es
    precision highp float; in vec2 vUv; out vec4 colour; uniform sampler2D uFrom; uniform vec2 uPixel;
    vec4 tap(vec2 o) {
      vec3 c = texture(uFrom, vUv + o * uPixel).rgb;
      float top = max(c.r, max(c.g, c.b));
      c *= smoothstep(1.25, 2.0, top);
      float k = 1.0 / (1.0 + top);
      return vec4(c * k, k);
    }
    void main() {
      vec4 s = tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1));
      colour = vec4(s.rgb / s.a, 1.0);
    }`;
  const down = `#version 300 es
    precision highp float; in vec2 vUv; out vec4 colour; uniform sampler2D uFrom; uniform vec2 uPixel;
    void main() {
      vec3 s = texture(uFrom, vUv).rgb * 4.0;
      for (int i = 0; i < 4; i++) s += texture(uFrom, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uPixel).rgb;
      colour = vec4(s / 8.0, 1.0);
    }`;
  const up = `#version 300 es
    precision highp float; in vec2 vUv; out vec4 colour; uniform sampler2D uFrom; uniform vec2 uPixel;
    void main() {
      vec3 s = vec3(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uFrom, vUv + vec2(x, y) * uPixel).rgb * float((2 - abs(x)) * (2 - abs(y)));
      colour = vec4(s / 16.0, 1.0);
    }`;

  const grade = `#version 300 es
    precision highp float; in vec2 vUv; out vec4 colour;
    uniform sampler2D uScene, uContact, uGlow; uniform vec3 uShade; uniform vec2 uUse; // contact, glow
    void main() {
      vec3 c = texture(uScene, vUv).rgb;
      if (uUse.x > 0.0) {
        vec2 k = texture(uContact, vUv).rg;
        float lit = max(c.r, max(c.g, c.b));
        // Contact shadows keep some of the shade's own colour instead of going grey.
        c *= mix(uShade, vec3(1.0), mix(1.0, k.r, uUse.x));
        c += c * k.g * 0.5 * uUse.x * (1.0 - smoothstep(0.7, 1.2, lit));
      }
      c += texture(uGlow, vUv).rgb * uUse.y;
      float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(vec3(0.0), mix(vec3(grey), c, 1.12));
      c = min(c, 0.62) + 0.38 * (1.0 - exp(-max(c - 0.62, 0.0) / 0.38)); // bright parts roll off softly
      c = pow(c, vec3(1.0 / 2.2));
      c += (vec3(-0.012, 0.002, 0.016)) * (1.0 - smoothstep(0.0, 0.5, grey)); // cool shade, warm light
      vec2 q = vUv - 0.5;
      c *= 1.0 - 0.16 * smoothstep(0.35, 0.85, length(q * vec2(1.1, 1.0)));
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      colour = vec4(c + grain / 255.0, 1.0); // hides the bands in a clear sky
    }`;

  AT.finishShaders = { full, metres, contact, calm, bright, down, up, grade };
})(globalThis);
