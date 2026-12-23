// Dermaga ("pier" in Indonesian): an original map in a small harbour town.
// It has the kinds of places tactical shooter maps are made of (two sites, a
// contested middle, chokes, a high spot) but copies no existing layout.
//
// Metres. x runs west to east, z from the attackers in the south to the
// defenders in the north. Each grid cell is 2 by 2: # is a building, . is floor.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const GRID = [
    "##############################",
    "############........##########", // defender spawn
    "#######...................####",
    "###.......................####",
    "###....#####....#######....###", // A rear, top mid, B rear
    "#..........#....#####........#",
    "#..........#....#####........#", // A site on the left, B site on the right
    "#...............#####........#", // A link
    "#...............#####........#",
    "#..........#................##", // market
    "#..........#....####.......###",
    "####..######....####.......###",
    "####..######....######..######", // the two chokes
    "###....#####....######..######",
    "###....###......#####....#####",
    "###....###..##..#####....#####", // A main, mid, B main
    "###....###..##..#####....#####",
    "###.........##...........#####",
    "###......................#####", // the lobbies
    "######......####.....#########",
    "######......####.....#########",
    "######...............#########",
    "######...............#########",
    "#########.........############", // attacker spawn
    "#########.........############",
    "##############################",
  ];

  // x and z are the middle, w and d the size along x and z, h the height, y the bottom.
  const crate = (x, z, size, h) => ({ kind: "crate", x, z, w: size, d: size, h });
  const container = (x, z, turned, tone, y) => ({ kind: "container", x, z, w: turned ? 2.4 : 6.2, d: turned ? 6.2 : 2.4, h: 2.6, y, tone });
  const roof = (x, z, w, d, y) => ({ kind: "roof", x, z, w, d, h: 5 - y, y });
  const HEAVEN = 2.2;
  const LOW = 1.25;  // crouch behind it, shoot over it standing
  const STEP = 0.9;  // low enough to jump on
  const TALL = 2.1;

  const PROPS = [
    // A site
    { kind: "deck", x: -25.5, z: 39, w: 5, d: 6, h: HEAVEN },
    { kind: "rail", x: -23.1, z: 39, w: 0.2, d: 6, h: 0.75, y: HEAVEN },
    { kind: "rail", x: -24.5, z: 36.1, w: 3, d: 0.2, h: 0.75, y: HEAVEN },
    container(-16, 38.2, false, "ochre"),
    crate(-10.2, 31.8, 1.6, LOW), crate(-20.6, 33.6, 1.6, LOW), crate(-19.2, 33.4, 1.1, STEP), crate(-9.4, 40.6, 1.7, TALL),
    { kind: "barrel", x: -12.2, z: 36.2, w: 0.8, d: 0.8, h: 1.1 }, { kind: "barrel", x: -13.1, z: 36.4, w: 0.8, d: 0.8, h: 1.1 },
    roof(-20, 29, 4, 1.2, 2.9), roof(-7, 36, 2, 4, 2.8),
    // A main and its lobby
    crate(-17, 19.2, 1.6, LOW), crate(-23.1, 23.8, 1.5, TALL), crate(-12.6, 14.9, 1.5, LOW),
    // Mid
    container(-4.7, 32.5, true, "white"),
    crate(1.1, 38.8, 1.6, LOW), crate(1.2, 37.3, 1.1, STEP), crate(-9.1, 23.1, 1.5, LOW), crate(1.2, 26.3, 1.4, TALL),
    // B site
    container(22.6, 38.2, true, "blue"), container(22.6, 38.2, true, "ochre", 2.6), container(15.2, 40.6, false, "white"),
    crate(17.2, 36.2, 1.6, LOW), crate(26.6, 35.4, 1.6, LOW), crate(11.2, 29.2, 1.5, TALL), crate(23, 29.2, 1.6, LOW),
    { kind: "pillar", x: 19.5, z: 31, w: 1.1, d: 1.1, h: 5 },
    roof(16, 26, 4, 4, 2.9), roof(7, 33, 10, 2, 2.8),
    // B main and its lobby
    crate(19, 20, 1.6, LOW), crate(10, 17.1, 1.5, LOW), { kind: "barrel", x: 12.6, z: 23.4, w: 0.8, d: 0.8, h: 1.1 },
    // Spawns
    crate(3.5, 9, 1.6, LOW), crate(-16.9, 8.9, 1.7, TALL), container(13, 47.6, false, "blue"), crate(-9, 46.8, 1.6, LOW),
  ];

  AT.mapData = AT.mapData || {};
  AT.mapData.dermaga = {
    id: "dermaga",
    name: "Dermaga",
    about: "A harbour town with two sites, a narrow middle and a high spot over A.",
    look: "harbour",
    grid: GRID,
    cell: 2,
    props: PROPS,
    // Eight steps up to heaven, rising north.
    stairs: [{ x0: -28, x1: -26, z0: 31.5, z1: 36, h: HEAVEN, steps: 8 }],
    // First match wins, so small places come before the ones around them.
    callouts: [
      ["Heaven", -28, -23, 36, 42], ["Stairs", -28, -26, 30, 36], ["A link", -8, -6, 34, 38], ["A site", -28, -8, 30, 42],
      ["Market", 2, 12, 32, 34], ["B site", 10, 28, 28, 42], ["A main", -24, -16, 18, 30], ["A lobby", -24, -6, 10, 18],
      ["Top mid", -6, 2, 34, 44], ["Mid", -10, 2, 14, 34], ["B main", 12, 20, 18, 28], ["B lobby", 2, 20, 10, 18],
      ["A rear", -24, -16, 42, 44], ["B rear", 16, 24, 42, 44], ["Attacker spawn", -18, 12, 2, 10], ["Defender spawn", -24, 22, 44, 50],
    ],
    // Names on the plan: [text, x, z].
    labels: [
      ["Heaven", -25.4, 39.4], ["A link", -8.2, 36.4], ["Market", 7, 31.2], ["A main", -20, 21.5], ["A lobby", -16, 12.2], ["Top mid", -2, 41.4], ["Mid", -3.4, 26.6],
      ["B main", 15.8, 22.4], ["B lobby", 11, 13], ["A rear", -20, 43.4], ["B rear", 20, 43.4], ["Attackers", -3, 6], ["Defenders", -1.5, 46.6],
    ],
    sites: {
      A: {
        plant: { x0: -21.5, x1: -11, z0: 31.5, z1: 36.6 },
        tone: "ochre",
        sign: { x: -9, z: 42, y: 3.8, yaw: 0 },
        guard: { x: -20, z: 43 }, // where a defender starts
        retake: [[-4, 47], [-1, 27]], // where a retake starts
        // Angles defenders like to hold: [x, z, height].
        spots: [[-24.4, 38.6, HEAVEN], [-9.2, 38.6, 0], [-14.8, 40.7, 0], [-21.8, 41, 0], [-10.2, 33.3, 0], [-20.4, 42.9, 0], [-7.3, 36.8, 0], [-20.6, 35.4, 0]],
        routes: [
          [[-13, 12], [-20, 15.5], [-20, 28], [-19, 31], [-17, 34]],                                                  // main
          [[-8, 16], [-7.6, 23], [-1, 24], [-1.5, 36], [-7, 36.4], [-11.2, 34.6], [-13.5, 33.6]],        // mid and the link
        ],
      },
      B: {
        plant: { x0: 12.5, x1: 21, z0: 32.5, z1: 38.6 },
        tone: "blue",
        sign: { x: 26, z: 42, y: 3.7, yaw: 0 },
        guard: { x: 20, z: 43 },
        retake: [[3, 46], [0.4, 27]],
        spots: [[26.6, 37, 0], [25.6, 41, 0], [19.9, 41, 0], [12.9, 35.6, 0], [17.2, 37.7, 0], [23, 30.8, 0], [19.6, 32.4, 0], [20.6, 43, 0]],
        routes: [
          [[11.5, 16.7], [16, 20], [16, 29], [16.6, 32.6], [19.4, 34.6]],                                  // main
          [[-0.5, 15], [0, 24], [-1, 29], [0.4, 33], [12.5, 33], [14.6, 34.4]],                          // mid and the market
        ],
      },
    },
    // Where defenders can come running from: [x, z].
    reinforcements: [[0, 47], [-20, 45], [19, 47], [-1, 36], [6, 33]],
    attackers: { x: -3, z: 5, yaw: -62 },
    // Where the camera waits during the countdown.
    overlook: { x: -24, z: 40.6, y: 2.2, yaw: 128, pitch: -9 },
    // Flag lines across the lanes, only for looks: [x0, z0, x1, z1].
    flags: [[-10, 25, 2, 22], [-6, 40, 2, 43], [-24, 21, -16, 24], [12, 24, 20, 21], [-28, 40, -16, 42], [11, 42, 24, 40], [-12, 9, 4, 8]],
  };
})(globalThis);
