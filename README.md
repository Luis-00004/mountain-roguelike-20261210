# When the Mountain Calls: The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Luis-00004/mountain-roguelike-20261210/rank.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Luis-00004/mountain-roguelike-20261210/reward.svg)](https://make.fun/c/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

A seeded ASCII roguelike about a **weather window** and **oxygen push-your-luck**.

One `@` adventurer, a mountain pass of **9 connected regions**, and one quest per seed —
recover the relic, break the curse, or drive out the beast. A true clue names the gear
order: crampons open the ice wall, rope crosses the crevasse, the lantern tames
whiteouts, and the O2 mask halves the drain up high.

Every region has a seeded forecast (CLEAR → WIND → STORM → WHITEOUT). Climbing inside
the weather window is cheap; pushing through a storm burns scarce oxygen and can hurt
you. Bottles are few, camps refill — so every push upward is a bet. Finish the quest
and the pass **changes** for the walk home: avalanches seal the old trail, the bridge
is gone, and the storm front has shifted. Death (HP or O2 = 0) ends the run with the
outcome shown.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

- Arrows / WASD move turn-by-turn (QEZC diagonals), mouse click steps too
- `H` shelter / refill at a camp, `.` wait, `1/2/3` encounter choices, `N` new seed
- Same seed = same mountain, same quest, same forecast

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Copies `game/` + `screenshots/` to the output directory and writes `dossier.json`
with the vendored make.fun library (`vendor/makefun-game.ts`, unchanged).

Pure ASCII, no external assets, no network. Built for make.fun.

Bounty: https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890
