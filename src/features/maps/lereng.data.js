// Lereng ("hillside" in Indonesian): an original map in a brick and stone
// village below a volcano, at sunset. The middle is a raised terrace, so whoever
// holds it looks down on both ways into it. It copies no existing layout.
//
// Metres, like dermaga.data.js: x runs west to east, z from the attackers in
// the south to the defenders in the north. Each cell is 2 by 2.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const GRID = [
    "##############################",
    "##########..........##########", // defender spawn
    "####......................####",
    "####......................####",
    "####...######...######...#####", // B rear, top mid, A rear
    "#.........##.....##..........#",
    "#.........##.....##..........#", // B site on the left, A site on the right
    "#.........##.................#", // the garden
    "#.........##.................#",
    "#................##..........#", // the alley
    "#................##..........#",
    "####....####.....####...######", // the two gates
    "####....####.....####...######",
    "####....####.....####...######", // the terrace
    "###.....####.....####....#####",
    "###......###.....###.....#####", // B main, mid, A main
    "###......###.....###.....#####",
    "###......................#####", // the lobbies
    "###......................#####",
    "#####....####....####....#####",
    "#####....####....####....#####",
    "#####....................#####",
    "#####....................#####",
    "########.........#############", // attacker spawn
    "########.........#############",
    "##############################",
  ];

  const LOW = 1.25, STEP = 0.85, TALL = 2.1; // see dermaga.data.js
  const GALLERY = 2.2, TERRACE = 1.75;
  const crate = (x, z, size, h, y) => ({ kind: "crate", x, z, w: size, d: size, h, y });
  const block = (x, z, size) => ({ kind: "block", x, z, w: size, d: size, h: TALL });
  const jar = (x, z) => ({ kind: "jar", x, z, w: 0.8, d: 0.8, h: 1.05 });
  const wall = (x, z, w, d, y) => ({ kind: "wall", x, z, w, d, h: LOW, y });
  const roof = (x, z, w, d, y) => ({ kind: "roof", x, z, w, d, h: 5 - y, y });

  const PROPS = [
    // A site
    { kind: "deck", x: 25.5, z: 32.5, w: 5, d: 5, h: GALLERY },
    { kind: "rail", x: 23.1, z: 32.5, w: 0.2, d: 5, h: 0.95, y: GALLERY }, { kind: "rail", x: 24.5, z: 34.9, w: 3, d: 0.2, h: 0.95, y: GALLERY },
    { kind: "shrine", x: 16, z: 35.6, w: 2.4, d: 2.4, h: 2.4 },
    crate(11.4, 32.6, 1.6, LOW), crate(9.4, 40.6, 1.7, TALL), crate(20.8, 39.6, 1.6, LOW), wall(20, 32.6, 3, 0.5), jar(23.4, 40.9), jar(24.3, 41.2), block(12.9, 40.4, 1.6),
    roof(15, 27, 6, 3, 2.9), roof(6, 36, 4, 4, 2.8),
    // A main and its lobby
    crate(13, 21.2, 1.6, LOW), block(18.9, 19.2, 1.6), crate(9, 14.8, 1.5, LOW),
    // Mid: the terrace fills it from wall to wall
    { kind: "deck", x: -1, z: 25.5, w: 10, d: 7, h: TERRACE },
    wall(-3.4, 27, 2.4, 0.5, TERRACE), crate(2.4, 24.6, 1.4, LOW, TERRACE), crate(2.6, 21.3, 1.3, STEP), crate(-5.1, 40.6, 1.6, LOW), wall(-0.6, 37, 2.6, 0.5),
    // B site
    { kind: "granary", x: -13.6, z: 38.4, w: 3.6, d: 2.8, h: 2.7 },
    crate(-26.9, 31.7, 1.6, LOW), block(-26.9, 40.8, 1.8), wall(-20.4, 36.6, 3.2, 0.5), crate(-12.3, 35.4, 1.5, LOW), { kind: "pillar", x: -18, z: 31.4, w: 1.1, d: 1.1, h: 2.6 },
    jar(-27.2, 36.1), jar(-16.4, 41.3),
    roof(-18, 27, 8, 3, 2.9), roof(-8, 32, 4, 4, 2.8),
    // B main and its lobby
    crate(-22.9, 22.9, 1.6, LOW), block(-13.1, 19, 1.6), jar(-15, 23.2), block(-16.8, 15.7, 1.7), crate(-8.6, 17.2, 1.5, LOW),
    // Spawns
    crate(-13, 8.9, 1.6, LOW), block(10.6, 8.9, 1.7), crate(6.8, 47.1, 1.6, LOW), block(-7.4, 46.9, 1.7),
  ];

  AT.mapData = AT.mapData || {};
  AT.mapData.lereng = {
    id: "lereng",
    name: "Lereng",
    about: "A brick village below a volcano at sunset. The middle is a raised terrace: whoever holds it looks down on both stairs. A gallery watches over A.",
    look: "hillside",
    grid: GRID,
    cell: 2,
    props: PROPS,
    // `down` means the steps go down towards the north.
    stairs: [
      { x0: 26, x1: 28, z0: 35, z1: 39.4, h: GALLERY, steps: 8, down: true },
      { x0: -6, x1: -3, z0: 18.8, z1: 22, h: TERRACE, steps: 6 },
      { x0: 1, x1: 4, z0: 29, z1: 32.2, h: TERRACE, steps: 6, down: true },
    ],
    callouts: [
      ["Gallery", 23, 28, 30, 35], ["Stairs", 26, 28, 35, 39.5], ["Garden", 4, 8, 34, 38], ["A site", 8, 28, 30, 42],
      ["Alley", -10, -6, 30, 34], ["B site", -28, -10, 30, 42], ["Terrace", -6, 4, 22, 29], ["Top mid", -6, 4, 29, 44], ["Mid", -6, 4, 10, 22],
      ["A main", 10, 20, 18, 30], ["A lobby", 4, 20, 10, 18], ["B main", -24, -12, 18, 30], ["B lobby", -24, -6, 10, 18],
      ["A rear", 14, 20, 42, 44], ["B rear", -22, -16, 42, 44], ["Attacker spawn", -20, 20, 2, 10], ["Defender spawn", -22, 22, 44, 50],
    ],
    labels: [
      ["Gallery", 25.4, 32.2], ["Garden", 6, 35.6], ["Alley", -8, 31.6], ["Terrace", -0.8, 25.2], ["Top mid", -0.6, 41.6], ["Mid", 0.6, 17.4],
      ["A main", 15, 24.4], ["A lobby", 14, 12.4], ["B main", -18.4, 24.4], ["B lobby", -16.4, 12.4], ["A rear", 17, 43.4], ["B rear", -19, 43.4], ["Attackers", -5, 5], ["Defenders", 0, 47.6],
    ],
    sites: {
      A: {
        plant: { x0: 11, x1: 21.6, z0: 32.6, z1: 38.4 },
        tone: "ochre",
        sign: { x: 24, z: 42, y: 3.8, yaw: 0 },
        guard: { x: 17, z: 43 },
        retake: [[2, 47], [-0.5, 20.4]],
        spots: [[24.4, 32.4, GALLERY], [9.3, 38.8, 0], [16, 38, 0], [20.9, 41.2, 0], [20, 33.7, 0], [16.6, 43.2, 0], [9.2, 31.2, 0], [5.4, 35, 0]],
        routes: [
          [[16, 12.5], [15.6, 17], [16.2, 21], [15, 26], [15, 31], [13.4, 34]],                                             // main
          [[0.4, 15], [-4.5, 17.6], [-4.5, 23], [-0.6, 24.2], [0.2, 27.6], [2.5, 28.4], [2.5, 33], [5, 36], [10, 36], [12.6, 36.6]], // over the terrace and the garden
        ],
      },
      B: {
        plant: { x0: -25, x1: -15.8, z0: 33, z1: 39 },
        tone: "blue",
        sign: { x: -25, z: 42, y: 3.8, yaw: 0 },
        guard: { x: -19, z: 43 },
        retake: [[-3, 47], [1.4, 20]],
        spots: [[-26.8, 39, 0], [-26.9, 33.1, 0], [-13.6, 40.7, 0], [-20.4, 37.7, 0], [-10.9, 37.2, 0], [-18, 32.7, 0], [-19.4, 43.2, 0], [-7.4, 30.8, 0]],
        routes: [
          [[-16, 12.5], [-18.8, 14.2], [-18.8, 17], [-19.4, 22], [-20.4, 27], [-20.6, 34.6]],                                              // main
          [[0.4, 15], [-4.5, 17.6], [-4.5, 23], [-0.6, 24.2], [0.2, 27.6], [2.5, 28.4], [2.4, 32.9], [-6, 32.8], [-13.6, 32.6], [-17.2, 34.6]], // over the terrace and the alley
        ],
      },
    },
    reinforcements: [[0, 47], [20, 45], [-20, 45], [0, 40], [-2, 33]],
    attackers: { x: -5, z: 5, yaw: 52 },
    overlook: { x: 24.4, z: 33.6, y: GALLERY, yaw: -66, pitch: -7 },
    flags: [[-6, 20, 4, 21], [-6, 39, 4, 41], [10, 20, 20, 23], [-24, 19, -12, 21], [8, 41, 20, 38], [-28, 38, -16, 41], [-10, 11, 6, 14]],
  };
})(globalThis);
