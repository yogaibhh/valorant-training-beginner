# Aim Yard

A Valorant trainer for new players that runs in the browser. It has a pre-match warm-up, recoil for every gun, duels against a bot, buy phase practice, two original maps with abilities, planting and defusing, a deathmatch against up to 13 bots, movement drills and decision practice.

![Main screen](docs/main.jpg)

| Spray transfer | Gun picker |
|---|---|
| ![Spray transfer drill](docs/drill.jpg) | ![Gun picker](docs/guns.jpg) |

## The maps

![Attacking the A site](docs/map.jpg)

Two original maps with the kinds of places you know from tactical shooters: two sites, a contested middle, chokes, long and close angles, and a high spot over A. They copy no existing map.

| Dermaga | Lereng |
|---|---|
| A harbour town at noon. The middle is a narrow lane with a market on one side. | A brick village below a volcano at sunset. The middle is a raised terrace that looks down on both stairs. |

![The stairs up to the terrace on Lereng](docs/lereng.jpg)

You pick the map in the Map or Deathmatch tab. The rounds at the end of the warm-up use the same one.

- **Attack:** clear a site corner by corner, hold F to plant, then guard the spike while bots run in to defuse it. Six rounds, two to four bots.
- **Defend:** attackers come in from main and from mid. Stop the plant, or win the site back and defuse.
- **Retake:** the spike is already down and 40 seconds are left. Clear the site and defuse.
- **Walk around:** no enemies and endless abilities, to learn the routes and try things out.

The spike takes 4 seconds to plant and 45 seconds to go off. A defuse takes 7 seconds, and half of it is kept if you let go after the halfway point.

### Roles and abilities

![Smoke and fire below the terrace on Lereng](docs/abilities.jpg)

| Role | Q | E |
|---|---|---|
| Controller | Smoke, 2 uses | Fire |
| Initiator | Scan | Flash, 2 uses |
| Duelist | Flash, 2 uses | Dash |
| Sentinel | Barricade | Heal |

You pick a role in the Map or Deathmatch tab. These are general tools made for this trainer, not the abilities of any Valorant agent. From level 3 the bots throw flashes too.

Afterwards you see on the plan where you were shot and from where.

### The sound ring

A ring on the minimap shows how far away you can be heard right now. It works both ways: you only hear footsteps, shots and abilities when you are inside their reach, and they fade out near the edge. Bots only react to noises that reach them.

| Sound | Reach |
|---|---|
| Walking with Shift, crouching | Silent |
| Reloading, throwing an ability | 10 m |
| Running, landing, dash, heal | 15 m |
| Ghost, Phantom, Spectre | 26 m |
| Other guns | 42 m |

On the map, a bot that never heard you needs longer to react. In deathmatch, bots stop and turn towards your steps.

## Deathmatch

![Deathmatch with 13 bots](docs/deathmatch.jpg)

Everyone against everyone, on either map. The bots hunt each other as much as they hunt you.

- **Quick:** first to 20 kills, or 5 minutes. **Full:** first to 40 kills, or 9 minutes.
- 6, 9 or 13 bots. They move up a level when you finish in the top third and down when you finish in the bottom third.
- Better bots stop before they fire, back off to reload or heal, and come looking when they hear you.
- You come back after 3 seconds, or sooner with a click, away from the others, and cannot be hurt for 1.5 seconds or until you fire.
- Whoever goes down drops a green cross that restores health and ammo.
- All 20 guns are free. Press **B** to pick one. The match waits while the menu is open.
- You play one of the four roles, with only that role's two abilities. They come back on their own, 8 to 20 seconds each. Bots play the four roles too, and the score on **Tab** shows who plays what.
- Bullets wear down a barricade.

| Q | E | X | Z | V | G | T |
|---|---|---|---|---|---|---|
| Smoke | Flash, 2 uses | Dash | Fire | Scan | Barricade | Heal |

Bots use flash, smoke, fire, dash and heal, but not scan or the barricade.

## Movement you can read

![Reloading, and bots moving](docs/movement.jpg)

- **Your hands:** the gun sways and drops as you run, turn, jump and land. Hands swap the magazine, pull the bolt, pump shotguns, load the Sheriff, throw abilities and work on the spike.
- **Bots:** they plant their feet, lean into a run, turn their hips when they sidestep, aim, kick with every shot, flinch, reload, throw, cover their eyes when flashed and fall over.
- **Fair hits:** the head you see is always exactly the head you can hit. The crosshair and recoil are not affected by any of this.

## Bot levels

Duels, map rounds and deathmatch each have a bot level from 1 (easy) to 10 (brutal). You can pick it yourself, and it moves with your results. A perfect set or a clear deathmatch win skips a level. Higher levels react faster, aim better and run faster. On the map they also sidestep from level 2, and hunt you after you shoot from level 3.

## Recap when you go down

![The recap after going down](docs/recap.jpg)

In duels, in deathmatch and on the map, you see your last second and a half through the eyes of the bot that got you, with one reason and one thing to do about it. Click to skip it. The results page counts the reasons, so you know what to work on first.

It checks whether you were flashed, reloading, running while firing, hit from the side, seen by several bots, aiming too far away, late, or missing. It names one main reason, which is a best guess and not the full story.

## Buy phase

![The buy phase drill](docs/buy.jpg)

**Game sense > Buy phase** plays one half of 12 rounds. You see everyone's credits and pick a gun, a shield and abilities. The panel on the right shows what you have next round if you lose. After you lock in, you see whether it was a good call and why, then what the round paid.

It teaches five habits: spend it all in the pistol round, bring an SMG after winning it, save together, buy together, and spend everything before half-time. The score only looks at what you bought. Who wins the round is partly luck.

## Progress

![Progress tab with example data](docs/progress.jpg)

The **Progress** tab shows headshots, kills per death, reaction time, shots while moving, crosshair placement and hearing for each day you played, over the last 30 days, and compares this week with the week before.

It also names your weak spot of the week, from how you shoot and why you went down in duels, map rounds and deathmatch. Up to two weak spots get their own drill in the daily warm-up, which stays 10 minutes long. It needs about 40 shots from the last 7 days before it says anything.

Scores live in your browser. Use **Save to file** for a backup, and **Load a file** to bring it back or move it to another browser. Loading replaces what is there.

## Getting started

**[Play it in your browser](https://yogaibhh.github.io/valorant-training-beginner/)** on a computer with a mouse, in Edge or Chrome.

To run your own copy there is nothing to install: open `index.html`. Scores belong to the address you play on. To move them, use Backup in the Progress tab.

To run it on localhost instead:

```
python -m http.server 5500 --bind 127.0.0.1
```

Then open http://localhost:5500 and press F11 for full screen.

Pick one address and stick with it. The browser keeps scores per address, so scores from `index.html` and from localhost are separate. A backup from the **Progress** tab moves them across.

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
| Q / E | Use your two abilities, on the map and in deathmatch |
| F | Hold to plant or defuse |
| 1 / 2 or scroll wheel | Switch between main gun and sidearm, in deathmatch |
| B | Pick a gun, in deathmatch |
| Tab | Hold for the score, in deathmatch |
| 1 / 2 / 3 | Answer how many enemies you saw, in the peek drills |
| Esc | Pause |

Use C to crouch while you hold W. Browsers close the tab on Ctrl+W, so the trainer asks for confirmation if you press it during a drill.

Moving works on the map, in the movement drills and in duels. Pure aim and recoil drills keep you in place on purpose.

## What you can practise

| Tab | Contents |
|---|---|
| **Play** | A 10 minute warm-up that ends with two rounds on the map, daily missions, and 12 duels against a bot that shoots back |
| **Deathmatch** | Up to 13 bots, every gun, one of four roles |
| **Map** | Attack, defend, retake or explore Dermaga and Lereng in one of four roles |
| **Drills** | Counter-strafe, strafe and shoot, cover to cover, wall peek, info peek, jump peek, dodge the flash, micro corrections, flicks, pre-aim on the map, holding an angle, tracking |
| **Guns** | Recoil for 20 guns, and spray transfer across three bots |
| **Game sense** | Buying for a whole half, finding enemies by their footsteps, positioning on floor plans, when to use abilities, round decisions |
| **Progress** | Charts per day, your weak spot of the week, and backups |
| **Settings** | Volume, graphics, sensitivity, DPI, and a blind test that finds a sensitivity for you |

The map rounds are attack or defend on alternate days, then always a retake, so you defuse every day. After the warm-up you get one focus for the day, based on the mistakes you just made.

**Pre-aim** walks you along a route to a site. The moment a bot comes into view, it measures how far your crosshair was from its head. Afterwards the plan shows where you were furthest off.

**Listen for footsteps** needs headphones. Someone you cannot see runs at you, and you turn towards the sound and click.

## Graphics

**Settings > Graphics** has three levels: Best look, Balanced and Fastest. If frames start to come late, the picture gets slightly less sharp by itself to stay smooth, and sharpens again when there is room.

On a Radeon 780M at 1920 x 1200, Best look runs at 60 frames per second with 13 bots. The very first match after an update can stutter once or twice while the browser prepares the effects.

## How close is it to Valorant

**The same, or taken from game data**
- Mouse scale (0.07° per mouse count times sensitivity) and the 103° field of view.
- Fire rate, magazine size, reload time and damage, from [valorant-api.com](https://valorant-api.com), version 13.11.
- Gun and shield prices, from valorant-api.com. Round, kill and plant credits are the same in several economy guides, one of them [checked against version 13.06](https://turbosmurfs.gg/article/valorant-economy).
- Recoil, bullet spread, run speed, and what crouching, jumping and landing do to accuracy, from [valorant.gs](https://valorant.gs), version 13.10. Three guns have no jump value there and use the one of their class.

**Estimates**
- Bot reaction time, bot run speed and flash timing.
- When the recoil switches sides, except on the Vandal, Phantom and Spectre.
- Jump height, crouch height and crouch speed.
- What a set of abilities costs in the buy phase drill (300 or 600, real agents differ), and how often rounds are won.
- How sounds change with direction and distance.
- How far each sound carries.
- Ability sizes and times, and how bots move, hold and defuse.

**Made for this project**
- The maps, the arena, bots, gun shapes, floor plans, icons and every sound. Sounds are generated in code. There are no audio files, maps or other assets from Riot.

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
    scene/         3D models, shaders, light and glow, effects, hands and body movement
  features/        one folder per feature: duel, recoil, training, maps, deathmatch, recap, economy, ...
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
