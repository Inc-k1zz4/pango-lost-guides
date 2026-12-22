# Pango & the Lost Guides

An African savanna puzzle adventure starring Pango the pangolin. Clear 100 unique ant-placement puzzles, collect ants, and reunite the lost Big 5 guides.

Play on GitHub Pages: [https://inc-k1zz4.github.io/pango-lost-guides/](https://inc-k1zz4.github.io/pango-lost-guides/)

## How to play

- Slide or drag across cells to mark or unmark **X**.
- Double-tap or double-click a cell to place or remove an **ant**.
- Win by satisfying all four rules:
  1. Exactly one ant per row
  2. Exactly one ant per column
  3. Exactly one ant per colour region
  4. Ants cannot touch, including diagonally

Progress is saved in `localStorage`. Cleared levels stay replayable. Future levels stay locked until the previous mound is won.

## Big 5 milestones

- Level 25: Lion
- Level 50: Leopard
- Level 75: Elephant
- Level 100: Rhino and Buffalo

## Project layout

- `index.html` — GitHub Pages entry
- `src/` — modular game code
- `styles/` — glossy savanna UI
- `assets/` — transparent PNG art, parallax layers, font
- `scripts/` — level generator, uniqueness verifier, rule tests, browser checks

All runtime paths are relative (`./...`) so the game can be served from the repository root on GitHub Pages.

## Verify

```bash
node scripts/verify-levels.mjs
node scripts/test-validator.mjs
python3 -m http.server 8080
# then open http://127.0.0.1:8080/
```

`scripts/generate-levels.mjs` rebuilds the baked 100-level dataset. Every accepted board is grown from a full valid placement and kept only when the backtracking solver reports `solutionCount === 1`.
