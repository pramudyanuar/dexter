# Trap Tails M4 progress

Cloud Cannery uses a rooftop route with a moving lift and an elevated finish. Rain Barrel Yard uses a low route beside a vertical gap and a fixed fan. The yard currently uses the same 32 × 18 placement grid as Rusty Orchard and Cloud Cannery. The PRD specifies 28 × 19 for the yard.

Both courses are available in practice and local Party. The online host chooses the arena and the reliable state message carries the choice to guests. Each client's build overlay and placement check use the selected arena's start, finish, and immutable geometry.

Nori and Koko complete the fixed four-seat roster with Miso and Pip. All four use one movement controller and hitbox. Sound uses Dexter's synthesizer with a Trap Tails mute preference shared between practice and Party. The game plays cues for jumps, coins, results, crate reveal, countdown, and victory.

The branch includes current Dexter `main`. Trap Tails still uses Upstash for private room data and signaling through the existing Redis helper and namespace. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on Vercel for online Party. The deployed route requires Redis, and the development process can run with memory storage.

## Local verification

- Jest exercises complete routes through both new maps at 60 Hz, wire reconstruction for both arena IDs, the yard fan's immutable footprint, and all four rigs' atlas slices.
- Four local seats played a draft, placed parts, raced on Rain Barrel Yard, scored a no-finish round, and opened the next draft.
- Four Chrome contexts joined Cloud Cannery, shared the same built board, and recovered a guest seat after a reload in about 4.1 seconds. The localhost WebRTC run included injected delay, jitter, and loss. Stable race windows made zero room storage calls.
- Browser audio verification observed an oscillator at jump. Muting stopped audio and persisted across modes and reload without modifying Sekata's setting.

Screenshots show [Cloud Cannery](qa/m4/cannery.webp), [Rain Barrel Yard](qa/m4/barrel.webp), and the [four-runner roster](qa/m4/roster.webp).

## Pending release gates

Expanded trap behavior, the complete playable hub and scoring editor, postmortem scoring, physical gamepads, and M6–M7 modes remain incomplete. Preview authorization and real Upstash, NAT/TURN, cross-device play, match load, and room-budget checks remain open for M5.
