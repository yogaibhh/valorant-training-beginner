// Weapon stats from the game's own data (valorant-api.com, version 13.11).
// damage rows: [from metres, to metres, head, body, leg].
// first: first-shot spread in degrees. Regenerate after a balance patch.
(function (root) {
  const AT = (root.AT = root.AT || {});
  AT.weaponStats = [
    {"id": "classic", "name": "Classic", "category": "Sidearm", "cost": 0, "auto": false, "rate": 6.75, "mag": 12, "reload": 1.75, "first": 0.4, "pellets": 1, "ads": null, "damage": [[0, 30, 78, 26, 22], [30, 50, 66, 22, 19]]},
    {"id": "shorty", "name": "Shorty", "category": "Sidearm", "cost": 300, "auto": false, "rate": 3, "mag": 2, "reload": 1.75, "first": 4, "pellets": 15, "ads": null, "damage": [[0, 7, 22, 11, 9], [7, 15, 12, 6, 5], [15, 50, 6, 3, 3]]},
    {"id": "frenzy", "name": "Frenzy", "category": "Sidearm", "cost": 450, "auto": true, "rate": 10, "mag": 15, "reload": 1.5, "first": 0.65, "pellets": 1, "ads": null, "damage": [[0, 20, 78, 26, 22], [20, 50, 63, 21, 18]]},
    {"id": "ghost", "name": "Ghost", "category": "Sidearm", "cost": 500, "auto": false, "rate": 6.75, "mag": 13, "reload": 1.5, "first": 0.3, "pellets": 1, "ads": null, "damage": [[0, 30, 105, 30, 26], [30, 50, 88, 25, 21]]},
    {"id": "bandit", "name": "Bandit", "category": "Sidearm", "cost": 600, "auto": false, "rate": 5.1, "mag": 8, "reload": 1.5, "first": 0.275, "pellets": 1, "ads": null, "damage": [[0, 10, 152, 39, 33], [10, 30, 128, 39, 33], [30, 50, 112, 34, 28]]},
    {"id": "sheriff", "name": "Sheriff", "category": "Sidearm", "cost": 800, "auto": false, "rate": 4, "mag": 6, "reload": 2.25, "first": 0.25, "pellets": 1, "ads": null, "damage": [[0, 30, 160, 55, 47], [30, 50, 145, 50, 42]]},
    {"id": "stinger", "name": "Stinger", "category": "SMG", "cost": 1100, "auto": true, "rate": 16, "mag": 20, "reload": 2.25, "first": 0.65, "pellets": 1, "ads": {"rate": 8.471, "zoom": 1.15, "burst": 4, "first": 0.35}, "damage": [[0, 15, 68, 27, 23], [15, 50, 57, 23, 19]]},
    {"id": "spectre", "name": "Spectre", "category": "SMG", "cost": 1600, "auto": true, "rate": 13.333, "mag": 30, "reload": 2.25, "first": 0.4, "pellets": 1, "ads": {"rate": 12.0, "zoom": 1.15, "burst": 1, "first": 0.25}, "damage": [[0, 15, 78, 26, 22], [15, 30, 66, 22, 19], [30, 50, 60, 20, 17]]},
    {"id": "bucky", "name": "Bucky", "category": "Shotgun", "cost": 850, "auto": false, "rate": 1.1, "mag": 5, "reload": 2.5, "first": 3, "pellets": 15, "ads": null, "damage": [[0, 8, 34, 17, 14], [8, 12, 26, 13, 11], [12, 50, 18, 9, 8]]},
    {"id": "judge", "name": "Judge", "category": "Shotgun", "cost": 1850, "auto": true, "rate": 3.5, "mag": 5, "reload": 2.2, "first": 2.5, "pellets": 12, "ads": null, "damage": [[0, 10, 34, 17, 14], [10, 15, 20, 10, 8], [15, 50, 14, 7, 6]]},
    {"id": "bulldog", "name": "Bulldog", "category": "Rifle", "cost": 2050, "auto": true, "rate": 10, "mag": 24, "reload": 2.5, "first": 0.3, "pellets": 1, "ads": {"rate": 6.316, "zoom": 1.25, "burst": 3, "first": 0.3}, "damage": [[0, 50, 116, 35, 30]]},
    {"id": "guardian", "name": "Guardian", "category": "Rifle", "cost": 2250, "auto": false, "rate": 5.25, "mag": 12, "reload": 2.5, "first": 0.1, "pellets": 1, "ads": {"rate": 5.25, "zoom": 1.5, "burst": 1, "first": 0}, "damage": [[0, 50, 195, 65, 49]]},
    {"id": "vandal", "name": "Vandal", "category": "Rifle", "cost": 2900, "auto": true, "rate": 9.75, "mag": 25, "reload": 2.5, "first": 0.25, "pellets": 1, "ads": {"rate": 8.775, "zoom": 1.25, "burst": 1, "first": 0.158}, "damage": [[0, 50, 160, 40, 34]]},
    {"id": "warden", "name": "Warden", "category": "Rifle", "cost": 2900, "auto": true, "rate": 7, "mag": 18, "reload": 2.5, "first": 0.15, "pellets": 1, "ads": {"rate": 7, "zoom": 2, "burst": 1, "first": 0.04}, "damage": [[0, 50, 200, 50, 42]]},
    {"id": "phantom", "name": "Phantom", "category": "Rifle", "cost": 2900, "auto": true, "rate": 11, "mag": 30, "reload": 2.5, "first": 0.2, "pellets": 1, "ads": {"rate": 9.9, "zoom": 1.25, "burst": 1, "first": 0.11}, "damage": [[0, 20, 156, 39, 33], [20, 50, 140, 35, 30]]},
    {"id": "marshal", "name": "Marshal", "category": "Sniper", "cost": 950, "auto": false, "rate": 1.5, "mag": 5, "reload": 2.5, "first": 1, "pellets": 1, "ads": {"rate": 1.2, "zoom": 3.5, "burst": 1, "first": 0}, "damage": [[0, 50, 202, 101, 86]]},
    {"id": "outlaw", "name": "Outlaw", "category": "Sniper", "cost": 2400, "auto": false, "rate": 2.75, "mag": 2, "reload": 3.8, "first": 3.5, "pellets": 1, "ads": {"rate": 2.75, "zoom": 3.5, "burst": 1, "first": 0}, "damage": [[0, 50, 238, 140, 119]]},
    {"id": "operator", "name": "Operator", "category": "Sniper", "cost": 4700, "auto": false, "rate": 0.6, "mag": 5, "reload": 3.7, "first": 5, "pellets": 1, "ads": {"rate": 0.6, "zoom": 2.5, "burst": 1, "first": 0}, "damage": [[0, 50, 255, 150, 120]]},
    {"id": "ares", "name": "Ares", "category": "Heavy", "cost": 1600, "auto": true, "rate": 13, "mag": 50, "reload": 3.25, "first": 1, "pellets": 1, "ads": {"rate": 13, "zoom": 1.15, "burst": 1, "first": 0.9}, "damage": [[0, 30, 75, 30, 26], [30, 50, 70, 28, 24]]},
    {"id": "odin", "name": "Odin", "category": "Heavy", "cost": 3200, "auto": true, "rate": 12, "mag": 100, "reload": 5, "first": 0.8, "pellets": 1, "ads": {"rate": 15.6, "zoom": 1.15, "burst": 1, "first": 0.79}, "damage": [[0, 30, 95, 38, 32], [30, 50, 78, 31, 26]]}
  ];
})(globalThis);
