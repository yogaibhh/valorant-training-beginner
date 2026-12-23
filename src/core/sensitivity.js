// Valorant sensitivity conversions.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const DEGREES_PER_COUNT = 0.07; // Valorant yaw per mouse count at sens 1.0

  const cmPer360 = (sens, dpi) => (360 / (DEGREES_PER_COUNT * sens) / dpi) * 2.54;
  const sensForCm = (cm, dpi) => 360 / (((DEGREES_PER_COUNT * cm) / 2.54) * dpi);

  // DPI from a slide of known length. Rounded, because a ruler is not exact.
  const dpiFromSlide = (counts, cm) => Math.round(counts / (cm / 2.54) / 50) * 50;

  AT.sensitivity = { DEGREES_PER_COUNT, cmPer360, sensForCm, dpiFromSlide };
})(globalThis);
