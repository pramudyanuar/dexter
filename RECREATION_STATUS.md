# Three Monkeys recreation status

## V10 Cable review

V10 governs the visual direction. V8 continues to govern puzzle edition `example-v5-2048`, role permissions, campaign, and game modes. The V10 package contains 153 files. The audit matched 130 unchanged inherited files byte-for-byte against the V8 package and reviewed the replacement entry points, research, art assets, and review criteria. The Cable values in the conflicting reference entry remain outside the active edition.

### G0 audit

The starting commit is `cd0fcba` on [PR #35](https://github.com/pramudyanuar/dexter/pull/35). The V8 baseline captures are `v8-final-blind.png`, `v8-final-deaf.png`, `v8-final-manual.png`, and `v8-all-manual-spreads/catalog.png` in the local QA folder. The V8 case uses a tall squared shell and broad exposed tray. Its Cable table prints color names and the live workshop has several separate top-bar controls.

The audited entry is `/games/monkeys`. Next.js and React run the game UI. Three.js owns the seated scene and hit testing. The existing room engine and store own the puzzle lifecycle, action validation, and per-role state. The existing WebRTC hook carries directed voice. The rule edition stays on the server. The in-world Cable renderer consumes the Manual table in the authorized view, and the large-text/2D readers use the same source. The branch retains the app's Vercel build path. Review runs use the local preview at `http://127.0.0.1:3131/games/monkeys`.

### G1 implementation

- Original, editable canvas art draws the Cable panel, lamp headers, cable-count markers, scissors, and answer cables. Every painted cell uses the canonical table from the Manual role. The mounted lamp and wire colors are delivered only to Eyes & Voice.
- The case has a molded lip, recessed liner, hatch inserts, slate faceplates, reinforced lid, green timer, wire harness, hinge barrels, latches, feet, and a carry handle. The lid opens to 96°. A 0.58 m lid replaces the starting 0.66 m prototype to keep the timer in the seated view. The opaque core passes ray tests against the closed and turning book at the fixed Blind eye position.
- The same compact seated rig supports all roles. Shorter legs, compact torso, visible gloves, and a smaller first-person sleeve improve hand and body silhouettes. Blue walls, folded red curtains, warm table trim, radio, monitor, and overhead conduits complete the van composition.
- The active HUD has a compact pause menu and retains the necessary context, voice, gesture, and accessible book controls. Host management stays in the pause menu. Reconnect notices stay visible through the room notice layer.

### G2 evidence and open checks

- The Cable round completed on three Chromium clients in Strict mode. A wrong physical cut caused one strike and kept the same manual edition. Both sighted clients were denied a cut. The correct physical cut produced a synchronized victory.
- The Cable oracle checks all eight painted cells against independent expected values and confirms that the corresponding legal input solves the generated panel. The ray test covers 45 sampled book points and page-turn poses. Focused Jest passed 385 tests across 17 suites. A three-client synthetic microphone test decoded RTP audio in each permitted direction, with no inbound media negotiated on send-only peers.
- Captures for each POV at normal, inspect, and zoom are in the local `three-monkeys-qa/v10-cable-review` folder in 1280×720, 1920×1080, and 2560×1440. Pixel checks found no color in the Blind scene crops. The reading camera projects the primary Cable copy at approximately 22 px minimum at 720p using the 29-unit body type. This is a projected em size, with the screenshots available for visual review.
- Eye-seat screenshots cover one through six installed modules. The case has fitted caps around the cartridge rows. Multi-module rooms keep the inherited clue console and non-Cable faceplates while those designs await review.
- The automated role check covers the active Cable snapshots and relevant accessibility targets. The canonical Cable instruction string is absent from the production browser chunks. Full bundle/shader inspection, all-gesture readability, real players relaying the solve, and release stress testing remain open. Procedural meshes and materials remain subject to visual review.

The owner approved the Cable slice and requested a label-free Blind view and more articulated gestures.

### G3 module rollout and gesture verification

- All 19 families have one illustrated spread per module. The other 18 spreads use purpose-built diagrams for their controls and lookup tables. The booklet draws from the same authorized Manual data as the text reader, with the V8 rule edition and server validation preserved. The case uses the existing physical controls with fitted faceplates.
- The Blind scene shows opaque black shapes, neutral outlines, and the player's light glove. Printed bay numbers are hidden in the scene. Accessible bay names and raised tactile cues remain available. Chromium captures at 720p, 1080p, and 1440p show normal, inspect, and zoom views. The nine sampled scene crops contain zero colored pixels.
- Character gestures animate the shoulders, elbows, wrists, and fingers. Strict clips use separate clocks per character. Chromium captured a numbered clip from each role as seen by a sighted teammate. A regression test covers overlapping clips from two speakers.
- Three Chromium clients completed a Strict Cable round after one wrong physical cut. A separate run used physical bay clicks to switch between Direction and Maze and solve both without a strike. Chromium opened every Manual spread and captured each module. Local captures are available under `three-monkeys-qa/v10-hands-review`, `three-monkeys-qa/v10-gesture-motion`, and `three-monkeys-qa/v10-all-manual-spreads`.
- G4 still requires the full acceptance matrices, gesture readability from every seat, playthroughs with human voice relay, and cross-device stress and performance checks. The owner's preview is local.

## V8 gameplay and verification baseline

The implementation uses the supplied V8 package's authored rules and layout. The puzzle edition is `example-v5-2048`. Campaign follows all 35 candidate rows from V8. Dexter uses original models, drawings, and audio. Layout dimensions, the role swap window, and disruption timing are provisional implementation values.

## Requirements

| Subsystem                | Implemented in Dexter                                                                                                                                                                                                                                                                                              | Verification or work still open                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Three first-person views | Shared van and aircraft scenes, V8 seat anchors in meters, opaque upright lid, one to six physical bays, and a separate monochrome material and outline pass for Hands. Focus and magnification preserve the seat position.                                                                                        | Slot bounds and lid sightline geometry have automated checks. Hardware and full camera-extrema captures remain open.                                    |
| Characters and gestures  | New body proportions, role accessories, articulated glove fingers, idle and facial motion, world-space control reaches, and the 17 authored emotes. Strict emotes expire and animate only through the shared scene. The wheel supports an E hold, release and cancellation, plus numbered and reaction categories. | V8 interruption and pose comparisons remain open.                                                                                                       |
| Manual                   | Ring-bound paper behind the lid with original illustrations, lookup tables, maps, an index and tabs. Each authored module has its own spread. Only Manual receives the readable pages.                                                                                                                             | Cable, Direction and Maze spreads were inspected in Chromium. Full readability across modules and device sizes remains open.                            |
| Puzzles and CHAOS        | Fifteen standard modules and four CHAOS panels use the authored rule data. Physical inputs include cable, button, switch, dial and slider interaction. CHAOS timing is calculated on the server.                                                                                                                   | Tests cover seeded solve paths, role projections, stage transitions, and fail boundaries. The full human communication playthrough matrix remains open. |
| Lobby and rounds         | New menu and lobby readiness, one click per seat, host-only start, synchronized countdown. Campaign, Endless and Custom use the authored catalog. Endless carries time into the next case. Optional Role Swap clears prior gestures and changes the action and voice generation atomically.                        | Server tests cover readiness, timing, mode progression and role filtering. Cross-device reconnect and campaign progression walkthroughs remain open.    |
| Environment and sound    | Lamp and radio interruptions use the server clock. Operator-only puzzle audio and directed voice are separate.                                                                                                                                                                                                     | Throwable props, physical social interactions, calibrated effects, and real-device audio remain open.                                                   |

## Verification

- Development preview at `http://127.0.0.1:3131/games/monkeys`.
- Targeted Jest suites cover the Workshop, room mutations and signaling. Relevant fixtures and tests live in [Workshop](src/features/games/monkeys-workshop), [Workshop tests](src/features/games/monkeys-workshop/__tests__) and [signaling tests](src/app/api/rooms/__tests__/signal.test.ts).
- Local production build passed with Webpack. The browser preview used the development server and Chromium software rendering.
- Focused Jest verification passed 384 tests across 17 suites, including the voice-hook check for send-only transceivers.
- Chromium completed Cable, Piano and Color Slider through 3D controls with a mouse and emulated touch. A separate Strict case completed four Direction stages and an 11-move Maze route from authorized inputs.
- Three Chromium clients each clicked Ready before the host started, with no microphone permission needed. A separate three-client run used a synthetic microphone. All three permitted calls negotiated one-way media, their receiving peers recorded inbound audio, and send-only peers recorded no inbound audio.
- Chromium accepted a Point gesture on release of E and projected it to a sighted teammate. A live Role Swap moved all three roles, kept the case, updated the viewport, and rejected an action from the previous role assignment.
- Repeat uses two index-finger poses and opposing circular motions. Chromium captured the animation from the Eyes & Voice seat. Strict emotes use the authored phase timings and a 120 ms neutral interval. Their payload expires when the clip ends.
- In a single Strict room, Chromium turned through all nineteen illustrated manual spreads and confirmed each module appeared once. Cable drawings use the pictured panel's cable count. Slider and dial drawings use the mount geometry, without showing live settings.
- On Intel Iris Xe (Direct3D 11), three visible Chromium clients in one Strict room at a 1280 × 720 viewport each sampled 120 animation frames concurrently. Median interval was 12.2 ms in each seat. The 95th percentiles for Hands, Manual, and Eyes & Voice were 30.1, 24.4, and 24.4 ms. Adaptive rendering reduced the Manual and Eyes & Voice buffers to 1088 × 612. This is an idle-case baseline. Stress measurements during active puzzles and on other devices remain open.
- On Chromium SwiftShader at 1440 × 900, 24 samples per seat gave median frame intervals of 167 ms for Hands, 233 ms for Manual, and 167 ms for Eyes & Voice. Other tabs were frozen during measurement. This software renderer missed the V8 target.
- The original V8 matrix has 590 scenarios. Remaining entries require verified recordings or reproducible tests. A passing focused suite does not establish parity or clear the full release matrix.
