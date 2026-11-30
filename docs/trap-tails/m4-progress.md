# Trap Tails M4 progress

Cloud Cannery uses a rooftop route with a moving lift and an elevated finish. Rain Barrel Yard uses a low route beside a vertical gap and a fixed fan. Rain Barrel Yard uses the PRD’s 28 × 19 world bounds. The camera includes horizontal margins within the shared 16:9 viewport and uses the same projection for build cursors and placements.

Both courses are available in practice and local Party. The online host chooses the arena and the reliable state message carries the choice to guests. Each client's build overlay and placement check use the selected arena's start, finish, and immutable geometry.

Nori and Koko complete the fixed four-seat roster with Miso and Pip. All four use one movement controller and hitbox. Sound uses Dexter's synthesizer with a Trap Tails mute preference shared between practice and Party. The game plays cues for jumps, coins, results, crate reveal, countdown, and victory. Practice and Party read standard-profile browser gamepads for movement and jumps. Party also maps draft selection, rotation, placement, and pass. The layout comes from the [W3C Gamepad specification](https://www.w3.org/TR/gamepad/#remapping).

The branch includes current Dexter `main`. Trap Tails still uses Upstash for private room data and signaling through the existing Redis helper and namespace. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on Vercel for online Party. The deployed route requires Redis, and the development process can run with memory storage.

## Mechanisms, workshop, and scoring

- Party has 24 draft items. Lab Mekanisme isolates portal pairs and collapsing boards, wheels and bumpers, and paper gliders and gravity wells. Additional items use existing deterministic simulation and WebRTC channels. Portal pairs place and demolish as one object. The destination is 3.5 world units from the entrance, rotated by the build cursor.
- The workshop offers world stations for Party, inventory, and arena selection. Online players can explore the shared workshop and vote for a course. Low-frequency lobby poses and votes use the established peer channels. The host can apply the leading vote and choose when to start.
- Local and online hosts can adjust item weights, point values, and category outcome gates. An authoritative corpse proxy uses inherited momentum and terrain for up to 180 ticks. Default scoring preserves the all-finish and no-live-finisher gates and excludes carried coins after death. Optional settings permit corpse bounce and coin redemption.

## Local verification

- Jest exercises complete routes through both new maps at 60 Hz, wire reconstruction for both arena IDs, the yard fan's immutable footprint, and all four rigs' atlas slices. A complete ten-round simulation verifies state reconstruction, matching board hashes, ledgers, and a bounded tiebreak. Separate tests cover postmortem scoring, portal cooldown, board collapse, glider blocking, and a rider on a rotating wheel.
- Four local seats played a draft, placed parts, raced on Rain Barrel Yard, scored a no-finish round, and opened the next draft.
- Four Chrome contexts joined Cloud Cannery, shared the same built board, and recovered a guest seat after a reload in about 4.1 seconds. The localhost WebRTC run included injected delay, jitter, and loss. Stable race windows made zero room storage calls.
- Two Chrome contexts verified the physical workshop entrance, 24 illustrated inventory entries, shared lobby avatars, authenticated arena voting, and both contexts starting on the adopted arena. A virtual two-controller run verified independent input, draft, rotation, skip, and racing.
- Browser audio verification observed an oscillator at jump. Muting stopped audio and persisted across modes and reload without modifying Sekata's setting.

Screenshots show [Cloud Cannery](qa/m4/cannery.webp), [Rain Barrel Yard](qa/m4/barrel.webp), the [four-runner roster](qa/m4/roster.webp), [Lab Mekanisme](qa/m4/contraptions.webp), and the [shared workshop](qa/m4/workshop.webp).

## Pending release gates

Preview authorization and real Upstash, NAT/TURN, cross-device play, repeated deployed matches, and room-budget checks remain open for M5. Gamepad support has been exercised with virtual standard-profile controllers. Physical device testing remains open. Character customization and the later M6–M7 modes remain roadmap work.
