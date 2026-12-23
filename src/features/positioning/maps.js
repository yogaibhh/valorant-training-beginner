// Training layouts. Made up for practice, not copies of real maps.
// Walls are [x, y, width, height] in metres.
(function (root) {
  const AT = (root.AT = root.AT || {});
  AT.positioningMaps = [
    { id: "two-doors", title: "Bertahan, dua pintu masuk", planted: false, width: 26, height: 16,
      walls: [[0, 5, 5, 1], [0, 10, 5, 1], [9, 0, 1, 5], [14, 0, 1, 3.5], [11, 7, 3, 2], [18, 10, 2, 3], [20, 4, 3, 1]],
      enemies: [{ name: "lorong kiri", x: 1.5, y: 8 }, { name: "pintu atas", x: 12, y: 1.2 }], spike: { x: 17, y: 8 } },
    { id: "long-hall", title: "Bertahan, lorong panjang dan jendela", planted: false, width: 28, height: 15,
      walls: [[0, 4, 12, 1], [0, 9, 9, 1], [12, 0, 1, 2], [12, 4, 1, 3], [16, 9, 2, 2], [21, 3, 1, 4], [22, 11, 3, 1]],
      enemies: [{ name: "lorong panjang", x: 1.5, y: 6.8 }, { name: "jendela atas", x: 10, y: 2 }], spike: { x: 19, y: 7.5 } },
    { id: "three-ways", title: "Bertahan, tiga arah", planted: false, width: 28, height: 18,
      walls: [[4, 0, 1, 6], [4, 11, 1, 7], [10, 5, 2, 3], [10, 12, 3, 1], [17, 8, 2, 3], [20, 2, 1, 4], [20, 13, 4, 1], [15, 15, 1, 3]],
      enemies: [{ name: "tengah", x: 1.5, y: 8.5 }, { name: "atas", x: 8, y: 1.2 }, { name: "bawah", x: 9, y: 16.5 }], spike: { x: 21, y: 9.5 } },
    { id: "post-open", title: "Spike sudah dipasang, jaga retake", planted: true, width: 26, height: 16,
      walls: [[6, 4, 1, 4], [6, 11, 1, 5], [12, 6, 3, 2], [18, 0, 1, 4], [18, 8, 1, 4], [11, 12, 3, 1]],
      enemies: [{ name: "kiri", x: 2, y: 9.5 }, { name: "kanan atas", x: 24, y: 2 }], spike: { x: 13, y: 10 } },
    { id: "post-corner", title: "Spike di pojok, dua arah retake", planted: true, width: 24, height: 16,
      walls: [[7, 0, 1, 5], [7, 8, 1, 4], [11, 5, 2, 3], [15, 10, 4, 1], [18, 3, 1, 4]],
      enemies: [{ name: "pintu kiri", x: 2, y: 6.5 }, { name: "belakang", x: 21, y: 14 }], spike: { x: 14.5, y: 3 } },
    { id: "post-boxes", title: "Spike di tengah kotak", planted: true, width: 28, height: 17,
      walls: [[5, 6, 1, 6], [10, 3, 3, 2], [10, 11, 2, 3], [16, 6, 2, 2], [17, 12, 3, 1], [22, 0, 1, 6], [22, 10, 1, 3]],
      enemies: [{ name: "kiri bawah", x: 2, y: 14.5 }, { name: "kanan", x: 26, y: 8 }, { name: "atas", x: 7, y: 1.5 }], spike: { x: 14, y: 9.5 } },
  ];
})(globalThis);
