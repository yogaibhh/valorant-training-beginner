// What crouching and jumping do to each gun. Game files, version 13.10, from
// valorant.gs. The Vandal, Warden and Stinger have no jump value there, so
// those three borrow the one of their class.
// air: degrees of spread while off the ground. duck: [share of run speed,
// degrees] while crouched. still: multipliers on spread and recoil when crouched.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const RIFLE = { air: 13, duck: [[0, 0], [0.29, 0], [0.3, 0.8]], still: { error: 0.85, pitch: 0.85, yaw: 0.85 } };
  const HEAVY = { air: 10, duck: [[0, 0], [0.3, 0.4]], still: { error: 0.6, pitch: 0.6, yaw: 0.6 } };
  const SMG = { air: 10, duck: [[0, 0], [0.3, 0.15]], still: { error: 0.85, pitch: 0.85, yaw: 0.85 } };
  const SHOTGUN = { air: 4, duck: [[0, 0], [0.3, 0.5]], still: { error: 0.85, pitch: 1, yaw: 1 } };
  const PISTOL = { air: 7, duck: [[0, 0], [0.25, 0], [0.3, 0.5]], still: { error: 1, pitch: 1, yaw: 1 } };
  const SNIPER = { air: 20, duck: [[0, 0], [0.3, 7.5]], still: { error: 0.9, pitch: 1, yaw: 1 } };
  AT.stances = {
    vandal: RIFLE, phantom: RIFLE, bulldog: RIFLE, warden: RIFLE, guardian: Object.assign({}, RIFLE, { air: 13.5 }),
    odin: HEAVY, ares: HEAVY, spectre: SMG, stinger: SMG,
    judge: SHOTGUN, bucky: SHOTGUN, shorty: SHOTGUN,
    classic: PISTOL, bandit: PISTOL, ghost: PISTOL, sheriff: PISTOL, frenzy: Object.assign({}, PISTOL, { still: RIFLE.still }),
    marshal: SNIPER, outlaw: SNIPER, operator: Object.assign({}, SNIPER, { air: 15, duck: [[0, 0], [0.15, 3.75], [0.3, 7.5]] }),
  };
  AT.landing = [[0, 0.7], [0.225, 0]]; // extra spread by seconds since touching down
})(globalThis);
