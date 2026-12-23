// The flat layer over the 3D view: crosshair, hit marker, scope, hurt, blind.
(function (root) {
  const AT = (root.AT = root.AT || {});

  function createOverlay(canvas) {
    const g = canvas.getContext("2d");
    let W, H;

    // Cyan, no outline, inner lines 1 / 4 / 2 / 2: the profile used in Valorant.
    function crosshair(x, y) {
      g.fillStyle = "#00ffff";
      g.fillRect(x - 7, y - 1, 4, 2);
      g.fillRect(x + 3, y - 1, 4, 2);
      g.fillRect(x - 1, y - 7, 2, 4);
      g.fillRect(x - 1, y + 3, 2, 4);
    }

    function hitMarker(x, y, kind) {
      const reach = kind === "head" ? 22 : 18;
      g.lineCap = "square";
      for (const [colour, width] of [["#0f1923aa", 5], [kind === "head" ? "#ff4655" : "#ffffff", 2.5]]) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.beginPath();
        for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          g.moveTo(x + a * 11, y + b * 11);
          g.lineTo(x + a * reach, y + b * reach);
        }
        g.stroke();
      }
    }

    function scope(x, y) {
      const r = H * 0.46;
      g.fillStyle = "#05090d";
      g.beginPath();
      g.rect(0, 0, W, H);
      g.arc(x, y, r, 0, 2 * Math.PI, true);
      g.fill();
      g.strokeStyle = "#1c2a36";
      g.lineWidth = 6;
      g.beginPath();
      g.arc(x, y, r, 0, 2 * Math.PI);
      g.stroke();
      g.fillStyle = "#05090d";
      g.fillRect(x - r, y - 1, r - 14, 2);
      g.fillRect(x + 14, y - 1, r - 14, 2);
      g.fillRect(x - 1, y + 14, 2, r - 14);
      g.fillStyle = "#ff4655";
      g.fillRect(x - 2, y - 2, 4, 4);
    }

    function hurt(amount) {
      const edge = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.62);
      edge.addColorStop(0, "rgba(255, 40, 55, 0)");
      edge.addColorStop(1, `rgba(255, 40, 55, ${0.75 * amount})`);
      g.fillStyle = edge;
      g.fillRect(0, 0, W, H);
    }

    function draw(range, flash) {
      W = canvas.width;
      H = canvas.height;
      const x = Math.round(W / 2), y = Math.round(H / 2);
      g.clearRect(0, 0, W, H);
      if (range.zoom >= 2.4) scope(x, y);
      if (range.hurt > 0) hurt(range.hurt);
      if (range.blind > 0) {
        g.fillStyle = `rgba(252, 252, 248, ${Math.min(1, range.blind * 1.6)})`;
        g.fillRect(0, 0, W, H);
      }
      if (range.zoom < 2.4) crosshair(x, y);
      if (flash) hitMarker(x, y, flash);
    }

    return { draw };
  }

  AT.createOverlay = createOverlay;
})(globalThis);
