// Four roles with two abilities each. These are the general tools of tactical
// shooters, made for this trainer. They are not any Valorant agent's abilities.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const ABILITIES = {
    smoke: { name: "Smoke", about: "Blocks the view for 14 seconds. Aim at the ground where you want it." },
    fire: { name: "Fire", about: "Burns a patch of ground for 6 seconds. Clears corners and stops a plant or defuse." },
    flash: { name: "Flash", about: "Pops in front of you and blinds bots that face it. Look away yourself." },
    scan: { name: "Scan", about: "Shows enemies near the spot you aim at, through walls, for 3 seconds." },
    dash: { name: "Dash", about: "A quick burst in the direction you are moving." },
    heal: { name: "Heal", about: "Gives back up to 60 health over 3 seconds." },
    wall: { name: "Barricade", about: "Blocks a doorway for 18 seconds. Bots need time to break it." },
  };
  const KITS = [
    { id: "controller", name: "Controller", slots: [["smoke", 2], ["fire", 1]], about: "Block a sightline before you walk past it." },
    { id: "initiator", name: "Initiator", slots: [["scan", 1], ["flash", 2]], about: "Find out where they are, then go in." },
    { id: "duelist", name: "Duelist", slots: [["flash", 2], ["dash", 1]], about: "Go in first and take the fight." },
    { id: "sentinel", name: "Sentinel", slots: [["wall", 1], ["heal", 1]], about: "Close one side, hold the other, stay healthy." },
  ];
  // Deathmatch has no rounds, so charges come back: seconds for each one.
  const BACK = { smoke: 14, fire: 18, scan: 14, flash: 10, dash: 8, wall: 20, heal: 20 };
  const find = (id) => KITS.find((k) => k.id === id) || KITS[0];
  const refilling = (id) => ({ ...find(id), slots: find(id).slots.map(([ability, n]) => [ability, n, BACK[ability]]) });
  AT.kits = { ABILITIES, KITS, BACK, KEYS: ["Q", "E"], find, refilling };
})(globalThis);
