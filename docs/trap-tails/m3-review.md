# Trap Tails M3 review

Open `/games/trap-tails`, choose **Party online**, and create a private room. Guests can enter the six-character code or open the invite URL. The host starts the match after all occupied seats connect. Guests use **A/D** or the arrow keys to move, **W/Space/Up** to jump, and **Shift** to sprint. The separate same-keyboard Party and solo practice modes remain available.

## Architecture

- `net/admission.ts` validates room calls. `src/lib/trap-tails/rooms.ts` reuses Dexter's code alphabet, display-name cleaning, Redis REST helper and room errors. Seat tokens are hashed on the server. The invite URL contains the room code. Browser session storage retains the seat across a same-tab reload.
- Room data uses a separate `trap-tails:{app|preview}:<code>:` Redis namespace. Admission, roster lock, closure and coarse checkpoints use compare-and-set. Room records expire after two hours and SDP offers and answers expire after three minutes. Redis is required for production. Local development has an in-memory fallback.
- The host connects to each guest. SDP is sent after ICE gathering with a deadline. Only the addressed seat can see an answer. `net/rtc.ts` reuses Dexter's ICE settings and room client. Empty lobbies back off to a 6.8-second polling interval. Signaling polls stop during a stable match and resume on connection loss. The client can retry a failed connection.
- `net/online-match.ts` drives the existing 60 Hz controller. Reliable ordered messages carry draft and build actions, resets, phase and score state. The unordered channel with zero retransmits carries input, cursors, ping, and 20 Hz race snapshots. Guest inputs include a sequence, held-button mask, jump edge, and target-tick range. The host derives the seat from the connection.
- Guests predict their own movement and replay pending input when the host acknowledges a snapshot. They interpolate opponents from a 100 ms buffer and cap extrapolation at 100 ms. Snapshot board checksums and revisions trigger a reliable resync on mismatch. Dart positions are included in race snapshots. Redis checkpoints occur at countdown, result and victory. Simulation traffic stays on WebRTC.
- A guest can rejoin with the same seat. The host neutralizes stale input and marks a seat as DNF if its disconnect exceeds the 25-second grace in that race. Hiding or stalling the host pauses the match. Closing the host ends the session without transferring authority.

Protocol and deployment references were the [WebRTC channel options](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel), [ICE gathering states](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/iceGatheringState), [Vercel collaboration requirements](https://vercel.com/docs/deployments/troubleshoot-project-collaboration), and [Upstash plan limits](https://upstash.com/pricing/redis).

## Actual local verification

- On Windows, four isolated Chrome contexts created and joined a room, opened and claimed a shared draft, placed an item, finished countdown and raced. All clients received the same canonical board. Reloading one guest restored its seat and the live race. The host's hidden state paused the game for remote guests. Closing the host ended the guest session.
- The test injected delay, loss, and jitter before sending WebRTC messages. Both channels were observed, and packets arrived out of order with jitter. The table records one stimulus per profile. The motion column measures elapsed time from the guest keypress until an authoritative snapshot shows at least 0.15 unit of movement. It includes acceleration, snapshot cadence and test overhead. Local predicted input-to-render latency was not measured.

| Added nominal RTT | Configured packet loss | One-way jitter cap | In-app RTT sample | Motion in authoritative snapshot |
| ----------------: | ---------------------: | -----------------: | ----------------: | -------------------------------: |
|              0 ms |                     0% |               0 ms |              2 ms |                           103 ms |
|             80 ms |                     2% |               0 ms |             85 ms |                           165 ms |
|            150 ms |                     5% |              25 ms |            184 ms |                           204 ms |
|            250 ms |                     5% |              75 ms |            375 ms |                           316 ms |

- Reload reconnect took 4.85 seconds in that run. Previous runs measured 3.55–4.64 seconds.
- The recorded run made 35 room API calls and 73 storage-command equivalents using the development memory backend. There were zero during the stable injected-latency race windows. The reconnect accounted for 16 equivalents while the race continued. Counts come from the route's per-request command header. An EVAL counts as one REST command in that counter. This is a partial match with reconnect and closure, so it does not validate a ten-round project's quota.
- Ran the exact compare-and-set and admission counter Lua against isolated Redis 7.0.15. A stale revision failed, and the counter incremented while keeping its expiry. The automatic command review rejected launching the app with the temporary Redis connection variables. The browser run and Redis script checks are separate evidence.
- Local production build, strict lint, TypeScript, and 1,362 Jest tests passed. Targeted tests cover malformed packets, roster reconstruction, board drift, room capacity under concurrent joins, seat isolation, stale checkpoints, and timeout scoring.

Evidence includes the [four-seat room](qa/m3/room.webp), [guest view of the race](qa/m3/race.webp), and [host recording](qa/m3/online.webm).

## Release gate

The PR preview reports `Authorization required to deploy.` The Vercel CLI session is logged out. A deployed match, Wi-Fi/mobile cross-device matrix, restrictive NAT and TURN, and project quota/bandwidth remain unverified. The online path is a tested localhost prototype and the M3 deployment gate remains open.
