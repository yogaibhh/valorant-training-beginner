// The time of day: where the sun stands and what it does to colours and sky.
// Colours are red, green and blue from 0 to 1. The first four are light on
// surfaces, the rest is the sky.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { unit } = AT.mesh;

  const LIGHTS = {
    day: {
      sun: unit([-0.42, 0.78, -0.5]),
      shade: [0.16, 0.19, 0.27], // what contact shadows darken towards
      uSunlight: [1.05, 0.945, 0.777], uGroundLight: [0.34, 0.30, 0.27], uSkyLight: [0.50, 0.60, 0.74], uHaze: [0.60, 0.73, 0.84],
      uLow: [0.80, 0.88, 0.92], uHigh: [0.29, 0.55, 0.80], uCloud: [1, 0.98, 0.95], uGlow: [1, 0.86, 0.62], uRidge: [0.56, 0.67, 0.75],
      uPeak: [0, 0, 1], // no volcano
    },
    dusk: {
      sun: unit([-0.72, 0.52, 0.36]),
      shade: [0.23, 0.15, 0.25],
      uSunlight: [1.42, 0.80, 0.44], uGroundLight: [0.50, 0.41, 0.41], uSkyLight: [0.62, 0.60, 0.79], uHaze: [0.66, 0.40, 0.34],
      uLow: [0.99, 0.66, 0.42], uHigh: [0.30, 0.30, 0.53], uCloud: [0.98, 0.62, 0.50], uGlow: [1, 0.62, 0.30], uRidge: [0.43, 0.32, 0.42],
      uPeak: [0.05, 0.56, 1.05], // direction in radians from north, height, width
    },
  };
  const SCENE = ["uSunlight", "uGroundLight", "uSkyLight", "uHaze"];
  const SKY = ["uLow", "uHigh", "uCloud", "uGlow", "uRidge", "uPeak"];

  AT.light = { of: (level) => LIGHTS[level ? AT.looks[level.data.look].light : "day"], SCENE, SKY };
})(globalThis);
