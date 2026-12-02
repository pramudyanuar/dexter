# Dexter Arcade — Papercraft Art Direction Guide

> Source of truth for the **Whimsical Handcrafted Papercraft** visual identity across Dexter Arcade and all its games.

## 1. Visual Identity & Aesthetic Dials

Every screen, canvas, board, card, character, and menu in Dexter Arcade belongs to one tactile miniature diorama made from layered colored paper, corrugated cardboard, folded origami, felt, woven ribbon, and masking tape.

- **ENERGY: 3 (Playful & Expressive)** — Warm cream paper surfaces, tilted washi-tape labels, decorative bunting pennants, and chunky storybook silhouettes make the arcade feel immediately alive and handcrafted.
- **RHYTHM: 2 (Structured Craft Notebook)** — Clear grid structure for game libraries and boards, broken intentionally by tilted tape headers, torn-paper hero panels, and layered diorama frames.
- **MOTION: 2 (Tactile & Purposeful)** — Springy press-down states, card flips, paper-confetti bursts, gentle character breathing, squash-and-stretch jumps, and origami impact bursts. All non-essential motion honors `prefers-reduced-motion: reduce`.

### Core Design Reasons (Purpose Log)

- **Why warm cream (`#F8E9C8`) instead of dark mode?** A handcrafted paper world lives in warm daylight on a craft desk; dark flat tech surfaces erase paper grain, shadows, and tactile color harmony.
- **Why deep cocoa (`#3B281B`) instead of pure black?** Warm brown ink harmonizes with kraft cardboard and maintains 11.6:1 contrast on `#F8E9C8` and 13.2:1 on `#FFF8EA`.
- **Why masking-tape headers and cardboard bottom edges?** Layered edges and contact shadows communicate physical depth and clickable affordance without generic glassmorphism or neon glows.
- **Why rounded storybook headings + humanist sans body?** Chunky display titles echo hand-cut craft lettering while clean sans-serif body keeps scores, rules, and chat legible at every screen size.

---

## 2. Color Palette & WCAG AA Contrast Rules

### Foundation Swatches (from Papercraft Style Guide)

| Token               | CSS Variable                      | Hex       | Role                                                                                   |
| ------------------- | --------------------------------- | --------- | -------------------------------------------------------------------------------------- |
| **Cream**           | `--paper` / `--craft-cream`       | `#F8E9C8` | Primary craft desk / paper canvas                                                      |
| **Bright Paper**    | `--card` / `--craft-sheet`        | `#FFF8EA` | Raised cut-paper panels, cards, game tiles                                             |
| **Kraft Mat**       | `--surface` / `--craft-kraft`     | `#EAD5AD` | Recessed trays, secondary mats, board wells                                            |
| **Cardboard Brown** | `--line-strong` / `--craft-brown` | `#8B6A4A` | Borders, 3D cardboard rims, wooden signs, crates                                       |
| **Cocoa Ink**       | `--ink` / `--craft-ink`           | `#3B281B` | Primary text, outlines, expressive eyes                                                |
| **Muted Cocoa**     | `--mute`                          | `#5E4431` | Secondary labels, captions, metadata                                                   |
| **Yellow**          | `--craft-yellow`                  | `#FFD666` | Coins, stars, highlights, active tape headers                                          |
| **Coral**           | `--craft-coral`                   | `#FF8A61` | Warm ribbons, roofs, player accents, alerts                                            |
| **Red**             | `--craft-red`                     | `#D94B4B` | Scarves, flags, hearts, danger hazards (use `#B63434` for text/buttons with cream ink) |
| **Teal**            | `--craft-teal`                    | `#2BAA92` | Leaves, rivers, environment headers (use `#1A6E5E` for `--accent` text/CTA contrast)   |
| **Purple**          | `--craft-purple`                  | `#8B5CCB` | Felt garments, crystals, royal accents (use `#6D42AB` for cream-text buttons)          |
| **Green**           | `--craft-green`                   | `#8CBF5A` | Layered grass cutouts, hills, safe/go signals                                          |

### Verified Text Contrast Pairings (WCAG AA >= 4.5:1)

- `#3B281B` on `#F8E9C8` (11.61:1), `#FFF8EA` (13.20:1), `#EAD5AD` (9.70:1)
- `#5E4431` on `#F8E9C8` (7.45:1), `#FFF8EA` (8.46:1)
- `#3B281B` on `#FFD666` (10.01:1), `#8CBF5A` (6.45:1), `#FF8A61` (6.02:1), `#2BAA92` (4.83:1)
- `#FFF8EA` / `#F8E9C8` on `#1A6E5E` (5.09:1), `#B63434` (4.95:1), `#6D42AB` (6.58:1), `#8B6A4A` (4.67:1), `#3B281B` (11.61:1)
- `#1A6E5E` (5.09:1), `#B63434` (4.95:1), `#6A3FA8` (6.05:1), `#875C12` (4.90:1) on `#F8E9C8`

---

## 3. Material & Rendering Language

1. **Paper Grain**: Subtle warm speckle/fiber noise texture overlaid on CSS surfaces (`background-image` SVG grain data-URI) and procedural Canvas/Three.js offscreen grain patterns.
2. **Cut-Paper Layers & Thickness**: Every panel, tile, platform, and sprite carries a subtle highlight lip (`1–2px` cream edge) and a crisp warm contact shadow (`rgba(59, 40, 27, 0.22)`) rather than soft hazy drop shadows.
3. **Corrugated Cardboard**: Platforms, buttons, and board frames expose a darker fluted/ribbed bottom thickness edge (`3–5px` corrugated stripe band) that depresses physically on click or impact.
4. **Washi / Masking Tape**: Translucent slightly tilted tape strips (`-2deg` to `+2deg`) anchor headings, modal corners, and section banners.
5. **Fold & Crease Lines**: Origami props (stars, paper planes, power-ups, dice, tokens) show crisp diagonal highlight/shadow crease planes.
6. **Felt & Ribbon**: Player scarves, finish flags, bunting pennants, and plush badges use matte stitched borders (`dashed` seam lines) and flowing notched swallowtail ribbons.

---

## 4. Character & Piece Design Principles

Applies to all animated characters (Trap Tails runners, Sumo paper wrestlers, Bola Pixel paper players, Gelud papercraft fighters, Turbo TV origami karts, Snake segmented paper dragons, Three Monkeys puppets, Chess/Checkers/Domino/Mahjong pieces):

- **Proportions**: Oversized expressive boxy/folded heads (~45–55% height) over compact chunky bodies and stubby limbs.
- **Faces**: Large dark cocoa eyes with crisp white catchlights, rosy coral/pink paper cheeks, and readable brows/mouths reacting to idle, sprint, attack, hurt, victory, and KO states.
- **Construction**: Visible layered paper cut edges, folded ear/hat/headband flaps, stitched felt belts or scarves with secondary sway motion.
- **Animation**: Idle breathing bounce, squash-and-stretch on jump/land/kick/dash, expressive hit flashes, and fluttering ribbon/scarf trails.

---

## 5. Environment & Diorama Composition

- **3-Layer Depth**: Warm sunlit paper sky with suspended cut-paper clouds -> layered rolling cut-paper hills/buildings -> corrugated cardboard foreground terrain topped with jagged overlapping green paper grass cutouts.
- **Environmental Storytelling**: Bunting flags strung across arenas, spinning origami pinwheels, folded cardboard windmills/barns/grandstands, layered flowing teal/cream paper-strip water, and hand-painted cardboard signposts.
- **Tabletop & Board Games**: Boards rest on a warm kraft craft mat like handcrafted cardboard tabletop sets, with punched-hole slots (Connect 4), inlaid craft paper squares (Chess, Checkers, Gomoku, Minesweeper, 2048, Wordle, Battleship), and textured cardstock decks (Uno, Poker, Remo, Arsip Kartu, Sekata).

---

## 6. UI, HUD, and Controls

- **Torn / Cut Paper Panels**: `.paper-panel` and `.paper-card` surfaces in `#FFF8EA` / `#F8E9C8` with `#8B6A4A` seam borders and layered stacked-sheet shadows.
- **Masking Tape Labels**: `.paper-tape` section headers in Yellow, Teal, Coral, or Purple with `#3B281B` display lettering.
- **Cardboard Tactile Buttons**: Physical `3–4px` bottom thickness lip, hover lift (`-1px`), active press (`translateY(2px)` + collapsed bottom lip), `min-height: 44px` tap targets, and high-contrast `:focus-visible` outlines.
- **No Generic Slop**: Zero emoji icons in UI chrome, zero neon gradients, zero glassmorphic frosted dashboards, zero dead buttons.

---

## 7. Handcrafted VFX & Game Feel

- **Paper Confetti**: Cut-paper squares, triangles, and folded stars fluttering with warm craft colors (`#FFD666`, `#FF8A61`, `#D94B4B`, `#2BAA92`, `#8B5CCB`, `#8CBF5A`).
- **Origami Star Impacts**: Crisp multi-point cut-paper burst polygons on hits, goals, bumper collisions, line clears, and landings.
- **Paper Dust & Scraps**: Soft cream/kraft puff triangles and confetti scraps when running, sliding, dashing, or breaking obstacles.
- **Page-Turn / Card-Toss Transitions**: Snappy spring curves (`cubic-bezier(0.34, 1.3, 0.5, 1)`) for menus, splashes, card deals, and victory banners.

---

## 8. Shared Modules

- `src/features/games/papercraft/palette.ts` — Centralized color tokens, canvas texture generators (paper grain, corrugated cardboard, felt stitch, cut-paper shadows, origami stars, bunting, clouds, paper-cut characters).
- `src/features/games/papercraft/CraftDecor.tsx` — Reusable SVG papercraft bunting, torn-edge dividers, tape strips, and custom paper-cut icons (no emojis).
- `src/styles/globals.css` — `.games-ui` papercraft theme variables, paper grain background, cardboard buttons, tape headers, and handcrafted animations.
