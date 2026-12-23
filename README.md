# Aim Yard

A Valorant trainer for new players that runs in the browser. It has a pre-match warm-up, recoil for every gun, duels against a bot, an original map with abilities, planting and defusing, movement drills and decision practice.

![Main screen](docs/main.jpg)

| Spray transfer | Gun picker |
|---|---|
| ![Spray transfer drill](docs/drill.jpg) | ![Gun picker](docs/guns.jpg) |

## The map: Dermaga

![Attacking the A site](docs/map.jpg)

An original harbour town with the kinds of places you know from tactical shooters: two sites, a contested middle, chokes, long and close angles, and a high spot over A. It copies no existing map.

- **Attack:** clear a site corner by corner, hold F to plant, then guard the spike while bots run in to defuse it. Six rounds, two to four bots.
- **Defend:** attackers come in from main and from mid. Stop the plant, or win the site back and defuse.
- **Retake:** the spike is already down and 40 seconds are left. Clear the site and defuse.
- **Walk around:** no enemies and endless abilities, to learn the routes and try things out.

The spike takes 4 seconds to plant and 45 seconds to go off. A defuse takes 7 seconds, and half of it is kept if you let go after the halfway point.

### Roles and abilities

![Smoke and fire on the way into A](docs/abilities.jpg)

| Role | Q | E |
|---|---|---|
| Controller | Smoke, 2 uses | Fire |
| Initiator | Scan | Flash, 2 uses |
| Duelist | Flash, 2 uses | Dash |
| Sentinel | Barricade | Heal |

These are general tools made for this trainer, not the abilities of any Valorant agent. From level 4 the bots throw flashes too.

Afterwards you see on the plan where you were shot and from where.

## Getting started

There is nothing to install. Open `index.html` in Edge or Chrome.

To run it on localhost instead:

```
python -m http.server 5500 --bind 127.0.0.1
```

Then open http://localhost:5500 and press F11 for full screen.

Pick one address and stick with it. The browser keeps scores per address, so scores from `index.html` and from localhost are separate.

### First time

1. Open **Settings** and enter the sensitivity you use in Valorant.
2. Click **Measure DPI**, then slide the mouse 10 cm along a ruler.
3. Go back to **Play**, choose your main gun and click **Start**.

### Controls

| Key | What it does |
|---|---|
| Mouse | Look, left click shoots, right click scopes |
| W / A / S / D | Move in the direction you look |
| Shift | Walk, silent footsteps |
| C or Ctrl | Crouch |
| Space | Jump |
| R | Reload |
| Q / E | Use your two abilities, on the map |
| F | Hold to plant or defuse |
| 1 / 2 / 3 | Answer how many enemies you saw |
| Esc | Pause |

Use C to crouch while you hold W. Browsers close the tab on Ctrl+W, so the trainer asks for confirmation if you press it during a drill.

Moving works on the map, in the movement drills and in duels. Pure aim and recoil drills keep you in place on purpose.

## What you can practise

| Tab | Contents |
|---|---|
| **Play** | A 10 minute warm-up that ends with two rounds on the map, daily missions, and 12 duels against a bot that shoots back |
| **Map** | Attack, defend, retake or explore Dermaga in one of four roles |
| **Drills** | Counter-strafe, strafe and shoot, cover to cover, wall peek, info peek, jump peek, dodge the flash, micro corrections, flicks, holding an angle, tracking |
| **Guns** | Recoil for 20 guns, and spray transfer across three bots |
| **Game sense** | Positioning on floor plans, when to use abilities, round decisions |
| **Settings** | Volume, sensitivity, DPI, and a blind test that finds a sensitivity for you |

The map rounds are attack or defend on alternate days, then always a retake, so you defuse every day. After the warm-up you get one focus for the day, based on the mistakes you just made.

## How close is it to Valorant

**The same, or taken from game data**
- Mouse scale (0.07° per mouse count times sensitivity) and the 103° field of view.
- Fire rate, magazine size, reload time and damage, from [valorant-api.com](https://valorant-api.com), version 13.11.
- Recoil, bullet spread, run speed, and what crouching, jumping and landing do to accuracy, from [valorant.gs](https://valorant.gs), version 13.10. Three guns have no jump value there and use the one of their class.

**Estimates**
- Bot reaction time, bot run speed and flash timing.
- When the recoil switches sides, except on the Vandal, Phantom and Spectre.
- Jump height, crouch height and crouch speed.
- Ability sizes and times, and how bots move, hold and defuse.

**Made for this project**
- The map, the arena, bots, gun shapes, floor plans, icons and every sound. Sounds are generated in code. There are no audio files, maps or other assets from Riot.

This is a warm-up. Real recoil and real duels are still best practised in the Practice Range and Deathmatch.

## Code structure

Plain HTML, CSS and JavaScript. No framework and no build step.

```
index.html
styles/            menu, results and HUD
src/
  core/            maths, storage, mouse input
  audio/           sounds generated in code
  game/            arena, walkable maps, hit tests and the WebGL renderer
    scene/         3D models, shaders, effects, the gun in hand
  features/        one folder per feature: duel, recoil, training, maps, abilities, ...
  app/             pages, HUD and the flow between screens
tests/             logic tests
```

## Tests

Needs Node.js 22 or newer:

```
node --test "tests/*.test.js"
```

## Credits

A personal practice project. It is not endorsed by or affiliated with Riot Games. VALORANT is a trademark of Riot Games, Inc.

The counter-strafe, spray transfer and flash drills were inspired by [ValTrainer](https://github.com/idoraz1/ValTrainer).
