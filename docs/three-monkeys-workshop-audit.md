# Three Monkeys Workshop implementation audit

The audit starts from Dexter's existing Workshop and the opening-case changes in #33. The work in this branch improves the original Dexter scene. It does not establish parity with BOMBANANA.

## Evidence

- The supplied `BOMBANANA_Dexter_Complete_Recreation_Spec_v8.zip` contains 135 readable files. JSON, CSV, and SVG entries parsed successfully. The package describes its manual fixtures, animation parameters, and visual blueprints as authored proposals. Its gameplay footage is linked separately.
- The package identifies two long-form gameplay leads. Frame-level source comparison remains unverified. [First gameplay lead](https://www.youtube.com/watch?v=iBSQ5rYwxhc) · [Second gameplay lead](https://www.youtube.com/watch?v=uEZDpE5vZZI)
- The statements below describe the Dexter code or local tests. The package's rules, asset designs, and acceptance claims did not become implementation evidence.

## Architecture and gaps

| Area                    | Current Dexter implementation                                                                                                                                                                                      | Known gap                                                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Rendering               | Three.js renders a shared table, seated characters, a case, and a rulebook from role-specific viewpoints. The renderer adjusts pixel ratio under load.                                                             | Models and hand movement remain procedural. Hardware profiling and a full production art review are open.                              |
| Cameras                 | Drag from a seat to look horizontally and vertically. Focus the canvas and hold S to magnify around the cursor. Zoom changes projection without moving the seat.                                                   | Inspect views use dedicated focal poses. A full sightline sweep and testing on physical mobile devices are open.                       |
| Roles and communication | The server projects physical controls to Hands, clues to Eyes & Voice, and rules to Manual. Strict voice uses directional WebRTC through the existing signaling route. Assist includes additional signal controls. | Spectator, reconnect, and physical gesture visibility need independent audits. Current gesture history and replay are still available. |
| Puzzles and book        | The server generates original Dexter puzzles and validates moves. The book shows one instruction and the corresponding control diagram per spread. Manual can use F to open or close and A/D to turn spreads.      | Full human solvability under role restrictions has not been verified across the catalog.                                               |
| Gestures                | G opens the existing gesture wheel from the scene. Escape dismisses it. The scene plays timed physical hand and arm poses.                                                                                         | The gesture inventory is role-specific. Visibility, interruption, and disabled-motion behavior need a dedicated test matrix.           |
| Room and storage        | The standard room API polls seat-filtered state. Supabase writes use expected versions and transactions. Local development can use an in-memory store.                                                             | Local room tests do not verify production WebRTC traversal, production storage, or Vercel deployment.                                  |
| Lobby and results       | Dexter handles room creation, joining, mode settings, and rematch in its existing components.                                                                                                                      | The broader menu, lobby, result presentation, and audio polish are outside this camera and input change.                               |

## Verification

The live Workshop uses a coastal field station as its original art direction. The shared room has three physical seats, a suitcase with an inset timer, and a bound manual facing the reader. The live round fills the browser viewport and retains a 2D control layout for browsers without WebGL.

The V8 lobby layout stages the crew behind one table. Roster changes fill the seats, and role changes move the corresponding characters. The campaign selector sits beneath the crew and uses the real mission list. Guests see the host's selection. The host's browser stores campaign unlocks, and the room server stores the selected mission. The in-round briefing handles readiness.

Manual starts with the rulebook open. Hands renders the case and reachable controls without drawing the book in its outline view.

The opening campaign case and Practice use Cable, Piano, and Color Slider from the supplied Dexter-authored `example-v5-2048` edition. The ZIP's `fixtures/manual_examples.json` supplies their lookup values. Their boards and printed instructions use those same values. The rule fixture is an independent demonstration edition. The rest of the ZIP catalogue still needs integration.

The scene checks use a single Strict room with three Chromium clients. Camera and control checks cover pitch, cursor-directed zoom, zoom release, gesture-wheel access, and book navigation. Rulebook isolation must hold in both the role-filtered payload and the in-scene controls.

An exploratory SwiftShader run measured 30 browser frame intervals per foreground seat at a 1130 × 786 viewport. Median intervals were 150–167 ms on the opening-case baseline and 217–250 ms on the initial camera build. Both runs used software rendering and three connected tabs. These samples show that the environment was slow and do not establish the cause or represent hardware-accelerated performance. The final camera code calculates the seat direction on pointer movement instead of in the render loop.
