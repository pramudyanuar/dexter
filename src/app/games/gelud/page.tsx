'use client';

import * as React from 'react';

import useMounted from '@/hooks/useMounted';

import Confetti from '@/features/games/components/Confetti';
import GameShell from '@/features/games/components/GameShell';
import useGeludPeer from '@/features/games/components/gelud/useGeludPeer';
import {
  ARENA_H,
  ARENA_W,
  computeAiInput,
  createGeludState,
  Fighter,
  FighterInput,
  GeludEvents,
  GeludRoomState,
  GeludState,
  GROUND_Y,
  stepGelud,
} from '@/features/games/logic/gelud';
import {
  drawBunting,
  drawCorrugatedBlock,
  drawCutPaperRect,
  drawOrigamiStar,
  drawPaperCharacterHead,
  drawPaperCloud,
  drawPinwheel,
  overlayPaperGrain,
  PAPER,
} from '@/features/games/papercraft/palette';
import { newToken } from '@/features/rooms/codes';
import RoomChat from '@/features/rooms/components/RoomChat';
import RoomGate, { Rematch } from '@/features/rooms/components/RoomGate';
import { useRoom } from '@/features/rooms/useRoom';

function playGeludSfx(
  ctxRef: React.MutableRefObject<AudioContext | null>,
  muted: boolean,
  events: GeludEvents,
) {
  if (muted) return;
  if (!events.hit && !events.blocked && !events.special && !events.ko) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ac = ctxRef.current;
    if (ac.state === 'suspended') void ac.resume();

    const tone = (
      f1: number,
      f2: number,
      dur: number,
      type: OscillatorType,
      vol: number,
    ) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, ac.currentTime);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(30, f2),
        ac.currentTime + dur,
      );
      gain.gain.setValueAtTime(vol, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    };

    if (events.hit) tone(190, 65, 0.12, 'sawtooth', 0.15);
    if (events.blocked) tone(420, 260, 0.08, 'triangle', 0.1);
    if (events.special) tone(540, 140, 0.25, 'square', 0.12);
    if (events.ko) tone(140, 38, 0.45, 'sawtooth', 0.2);
  } catch {
    // ignore audio restrictions
  }
}

function drawFighter(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  primary: string,
  accent: string,
  time: number,
) {
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.facing, 1);

  if (f.action === 'ko') {
    ctx.rotate(-Math.PI / 2.2);
    ctx.translate(22, 0);
  }

  // Warm paper contact shadow
  if (f.action !== 'ko') {
    ctx.fillStyle = PAPER.shadow;
    ctx.beginPath();
    ctx.ellipse(0, 4, 28, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const flash = f.action === 'hit';
  const bodyColor = flash ? PAPER.sheet : primary;
  const trimColor = flash ? PAPER.yellow : accent;
  const bob = f.action === 'idle' ? Math.sin(time * 5 + f.x) * 2.2 : 0;

  // Flowing paper scarf / headband tail (secondary motion)
  ctx.save();
  ctx.fillStyle = trimColor;
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, -76 + bob);
  ctx.quadraticCurveTo(
    -30,
    -74 + Math.sin(time * 8) * 6,
    -42,
    -64 + Math.cos(time * 8) * 5,
  );
  ctx.lineTo(-34, -56);
  ctx.quadraticCurveTo(-22, -64, -12, -66 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Chunky cardboard legs
  const drawLimb = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
  ) => {
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  drawLimb(-8, -32 + bob, -15, -2, PAPER.brown);
  if (f.action === 'kick' || f.action === 'special') {
    drawLimb(8, -32 + bob, 46, -26 + bob, bodyColor);
  } else {
    drawLimb(8, -32 + bob, 15, -2, PAPER.brown);
  }

  // Layered felt tunic torso with stitched belt
  drawCutPaperRect(ctx, -18, -70 + bob, 36, 42, 6, bodyColor, {
    stroke: PAPER.ink,
    lineWidth: 2.2,
    shadowOffset: 2,
    crease: true,
  });
  ctx.fillStyle = trimColor;
  ctx.fillRect(-18, -42 + bob, 36, 8);
  ctx.strokeStyle = PAPER.ink;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(-18, -42 + bob, 36, 8);

  // Oversized expressive papercraft head
  const expr =
    f.action === 'ko'
      ? 'ko'
      : f.action === 'hit'
        ? 'hurt'
        : f.action === 'punch' || f.action === 'kick' || f.action === 'special'
          ? 'fierce'
          : 'happy';
  drawPaperCharacterHead(ctx, {
    x: 0,
    y: -90 + bob,
    size: 40,
    skin: flash ? PAPER.sheet : PAPER.cream,
    hatColor: bodyColor,
    trimColor,
    expression: expr,
    facing: 1,
  });

  // Chunky cardboard striking arm
  if (f.action === 'punch' || f.action === 'special') {
    drawLimb(8, -58 + bob, 48, -58 + bob, PAPER.kraft);
    drawOrigamiStar(ctx, 50, -58 + bob, 11, PAPER.yellow, time * 8);
  } else if (f.action === 'block') {
    drawLimb(10, -60 + bob, 20, -76 + bob, PAPER.kraft);
  } else {
    drawLimb(8, -58 + bob, 23, -48 + bob, PAPER.kraft);
  }

  // Special origami star blast
  if (f.action === 'special') {
    drawOrigamiStar(ctx, 48, -56 + bob, 24, PAPER.coral, time * 10, 7);
    drawOrigamiStar(ctx, 48, -56 + bob, 14, PAPER.yellow, -time * 12, 5);
  }

  // Folded teal paper fan shield when blocking
  if (f.action === 'block') {
    ctx.fillStyle = 'rgba(43, 170, 146, 0.35)';
    ctx.strokeStyle = PAPER.tealDeep;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(16, -58 + bob, 36, -Math.PI / 2.4, Math.PI / 2.4);
    ctx.stroke();
  }

  ctx.restore();
}

function renderGelud(ctx: CanvasRenderingContext2D, state: GeludState) {
  const time = performance.now() / 1000;
  ctx.save();
  const cw = ctx.canvas?.width ?? 0;
  const ch = ctx.canvas?.height ?? 0;
  if (cw > 0 && ch > 0 && (cw !== ARENA_W || ch !== ARENA_H)) {
    ctx.scale(cw / ARENA_W, ch / ARENA_H);
  }

  // Sunlit pastel papercraft sky
  const bg = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  bg.addColorStop(0, PAPER.skyTop);
  bg.addColorStop(1, PAPER.cream);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, ARENA_W, GROUND_Y);

  // Suspended cut-paper clouds
  drawPaperCloud(ctx, 130, 68, 1.15, true);
  drawPaperCloud(ctx, 410, 52, 0.9, true);
  drawPaperCloud(ctx, 670, 74, 1.1, true);

  // Distant layered cut-paper hills
  ctx.fillStyle = '#A8D27C';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(180, GROUND_Y - 125, 390, GROUND_Y - 62);
  ctx.quadraticCurveTo(610, GROUND_Y - 140, ARENA_W, GROUND_Y - 58);
  ctx.lineTo(ARENA_W, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  // Folded cardboard dojo/pagoda silhouettes in midground
  for (const bx of [88, 620]) {
    drawCutPaperRect(ctx, bx, GROUND_Y - 96, 86, 96, 3, PAPER.kraft, {
      stroke: PAPER.brownDeep,
      lineWidth: 1.5,
      shadowOffset: 3,
    });
    ctx.fillStyle = PAPER.coral;
    ctx.strokeStyle = PAPER.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx - 12, GROUND_Y - 94);
    ctx.lineTo(bx + 43, GROUND_Y - 134);
    ctx.lineTo(bx + 98, GROUND_Y - 94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PAPER.yellow;
    ctx.fillRect(bx + 30, GROUND_Y - 62, 26, 30);
    ctx.strokeRect(bx + 30, GROUND_Y - 62, 26, 30);
  }

  drawPinwheel(ctx, 240, GROUND_Y - 56, 18, time * 1.8, 56);
  drawPinwheel(ctx, 555, GROUND_Y - 52, 16, -time * 1.5, 52);

  // Swaying colorful paper bunting across the arena
  drawBunting(ctx, 20, 16, ARENA_W - 20, 16, 26, 13, time);

  // Corrugated cardboard dojo floor topped with green cut-paper grass
  drawCorrugatedBlock(ctx, 0, GROUND_Y, ARENA_W, ARENA_H - GROUND_Y, {
    faceColor: PAPER.brown,
    fluteHeight: 10,
    grass: true,
  });

  drawFighter(ctx, state.fighters[0], PAPER.teal, PAPER.yellow, time);
  drawFighter(ctx, state.fighters[1], PAPER.red, PAPER.purple, time);

  // Origami star impact sparks
  for (const s of state.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, s.life * 3.5));
    drawOrigamiStar(ctx, s.x, s.y, 7.5, s.color, s.life * 12, 4);
    ctx.restore();
  }

  overlayPaperGrain(ctx, 0, 0, ARENA_W, ARENA_H, 0.45);

  if (state.banner && state.phase !== 'match-over') {
    drawCutPaperRect(ctx, ARENA_W / 2 - 170, 136, 340, 62, 10, PAPER.yellow, {
      stroke: PAPER.ink,
      lineWidth: 2.5,
      thickness: 4,
      thicknessColor: PAPER.brownDeep,
    });
    ctx.fillStyle = PAPER.ink;
    ctx.font = '900 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.banner, ARENA_W / 2, 168);
  }

  ctx.restore();
}

const emptyInput = (): FighterInput => ({
  left: false,
  right: false,
  jump: false,
  block: false,
  punch: false,
  kick: false,
  special: false,
});

function GeludHud({ hud }: { hud: GeludState }) {
  const [p1, p2] = hud.fighters;
  return (
    <div className='grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl border border-line bg-surface/60 px-3.5 py-2.5'>
      <div>
        <div className='mb-1 flex items-center justify-between text-xs'>
          <span className='truncate font-bold text-info'>{p1.name}</span>
          <span className='font-mono text-[11px] text-[var(--mute)]'>
            {'●'.repeat(p1.roundsWon)}
            {'○'.repeat(Math.max(0, 2 - p1.roundsWon))}
          </span>
        </div>
        <div className='h-3 overflow-hidden rounded-full bg-paper'>
          <div
            className='h-full bg-info transition-[width] duration-75'
            style={{ width: `${p1.hp}%` }}
          />
        </div>
        <div className='mt-1 h-1.5 overflow-hidden rounded-full bg-paper'>
          <div
            className='h-full bg-hash transition-[width] duration-75'
            style={{ width: `${p1.superMeter}%` }}
          />
        </div>
      </div>

      <div className='text-center'>
        <p className='text-[10px] text-[var(--mute)] uppercase'>
          Ronde {hud.round}
        </p>
        <p className='font-mono text-xl font-black text-ink'>
          {Math.ceil(hud.timer)}
        </p>
      </div>

      <div>
        <div className='mb-1 flex items-center justify-between text-xs'>
          <span className='font-mono text-[11px] text-[var(--mute)]'>
            {'○'.repeat(Math.max(0, 2 - p2.roundsWon))}
            {'●'.repeat(p2.roundsWon)}
          </span>
          <span className='truncate font-bold text-err'>{p2.name}</span>
        </div>
        <div className='h-3 overflow-hidden rounded-full bg-paper'>
          <div
            className='ml-auto h-full bg-err transition-[width] duration-75'
            style={{ width: `${p2.hp}%` }}
          />
        </div>
        <div className='mt-1 h-1.5 overflow-hidden rounded-full bg-paper'>
          <div
            className='ml-auto h-full bg-hash transition-[width] duration-75'
            style={{ width: `${p2.superMeter}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function TouchControls({
  touchRef,
  superMeter,
}: {
  touchRef: React.MutableRefObject<FighterInput>;
  superMeter: number;
}) {
  return (
    <div className='grid touch-none grid-cols-12 gap-2 select-none md:hidden'>
      {(
        [
          ['left', '◀ Kiri', 'col-span-4 border border-line bg-surface'],
          ['jump', '▲ Lompat', 'col-span-4 border border-line bg-surface'],
          ['right', 'Kanan ▶', 'col-span-4 border border-line bg-surface'],
          ['block', 'Blok', 'col-span-3 border border-line bg-surface'],
          ['punch', 'Pukul', 'col-span-3 bg-info text-white'],
          ['kick', 'Tendang', 'col-span-3 bg-err text-white'],
          ['special', 'Jurus', 'col-span-3 border border-hash text-hash'],
        ] as const
      ).map(([input, label, style]) => {
        const release = () => (touchRef.current[input] = false);
        const unavailable = input === 'special' && superMeter < 50;
        return (
          <button
            key={input}
            type='button'
            aria-disabled={unavailable}
            onPointerDown={() => {
              if (!unavailable) touchRef.current[input] = true;
            }}
            onPointerUp={release}
            onPointerLeave={release}
            onPointerCancel={release}
            className={`${style} min-h-11 rounded-lg text-sm font-bold active:opacity-80 aria-disabled:opacity-50`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function OnlineArena({
  code,
  token,
  you,
  names,
  match,
  roomWinner,
  hostReloaded,
  reported,
  onHostStart,
  onReportWinner,
  rematchControl,
}: {
  code: string;
  token: string;
  you: number;
  names: (string | null)[];
  match: number;
  roomWinner: 0 | 1 | null;
  hostReloaded?: true;
  reported: boolean;
  onHostStart: (run: string, signal: AbortSignal) => Promise<void>;
  onReportWinner: (winner: 0 | 1, signal: AbortSignal) => Promise<void>;
  rematchControl: React.ReactNode;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const audioRef = React.useRef<AudioContext | null>(null);
  const keysRef = React.useRef<Set<string>>(new Set());
  const touchRef = React.useRef<FighterInput>(emptyInput());
  const remoteInputRef = React.useRef<FighterInput>(emptyInput());
  const hostRun = React.useRef<string | null>(null);
  const [hostReady, setHostReady] = React.useState(you !== 0);
  const [startError, setStartError] = React.useState('');
  const [startAttempt, setStartAttempt] = React.useState(0);
  const [reportError, setReportError] = React.useState(false);
  const roomOver = roomWinner !== null || hostReloaded === true;
  const startHost = React.useEffectEvent(onHostStart);
  const reportWinner = React.useEffectEvent(onReportWinner);

  const initialOnline = React.useCallback((): GeludState => {
    const base = createGeludState('2p');
    base.fighters[0].name = names[0] ?? 'Pemain 1';
    base.fighters[1].name = names[1] ?? 'Pemain 2';
    return base;
  }, [names]);

  const stateRef = React.useRef<GeludState>(initialOnline());
  const [hud, setHud] = React.useState<GeludState>(() => initialOnline());
  const [muted, setMuted] = React.useState(false);
  const localWinner = hud.phase === 'match-over' ? hud.winner : null;
  const winner = roomWinner ?? localWinner;

  const { connected, timedOut, supported, send, retry } = useGeludPeer({
    code,
    token,
    you,
    match,
    active: !roomOver,
    onMessage: (raw) => {
      try {
        const msg = JSON.parse(raw) as
          | { type: 'input'; input: FighterInput }
          | { type: 'state'; state: GeludState; events: GeludEvents };
        if (you === 0 && msg.type === 'input') {
          remoteInputRef.current = msg.input;
        } else if (you === 1 && msg.type === 'state') {
          stateRef.current = msg.state;
          setHud(msg.state);
          playGeludSfx(audioRef, muted, msg.events);
          const ctx = canvasRef.current?.getContext('2d');
          if (ctx) renderGelud(ctx, msg.state);
        }
      } catch {
        // ignore malformed packet
      }
    },
  });

  React.useEffect(() => {
    if (hostReady || !connected || roomOver) return;
    const controller = new AbortController();
    const run = (hostRun.current ??= newToken());
    void startHost(
      run,
      AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
    )
      .then(() => {
        if (!controller.signal.aborted) {
          setStartError('');
          setHostReady(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setStartError('Gagal memulai pertandingan.');
      });
    return () => controller.abort();
  }, [connected, hostReady, roomOver, startAttempt]);

  React.useEffect(() => {
    if (localWinner === null || roomOver || reported) return;
    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout>;
    const submit = async () => {
      try {
        await reportWinner(
          localWinner,
          AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        );
      } catch {
        if (controller.signal.aborted) return;
        setReportError(true);
        retryTimer = setTimeout(submit, 3000);
      }
    };
    void submit();
    return () => {
      controller.abort();
      clearTimeout(retryTimer);
    };
  }, [localWinner, roomOver, reported]);

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)
      ) {
        e.preventDefault();
      }
      keysRef.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  React.useEffect(() => {
    if (!connected) remoteInputRef.current = emptyInput();
    let raf = 0;
    let last = performance.now();
    let hudTimer = 0;
    let netTimer = 0;

    const readLocalInput = (): FighterInput => {
      const k = keysRef.current;
      const t = touchRef.current;
      return {
        left: k.has('a') || k.has('arrowleft') || t.left,
        right: k.has('d') || k.has('arrowright') || t.right,
        jump: k.has('w') || k.has('arrowup') || t.jump,
        block: k.has('s') || k.has('arrowdown') || t.block,
        punch: k.has('f') || k.has(' ') || k.has('k') || t.punch,
        kick: k.has('g') || k.has('l') || t.kick,
        special: k.has('h') || k.has(';') || t.special,
      };
    };

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;

      if (you === 0) {
        if (connected && hostReady && !roomOver) {
          const p1 = readLocalInput();
          const p2 = remoteInputRef.current;
          const res = stepGelud(stateRef.current, [p1, p2], dt, now / 1000);
          stateRef.current = res.state;
          playGeludSfx(audioRef, muted, res.events);

          netTimer += dt;
          if (netTimer >= 0.032 || res.state.phase !== 'fight') {
            netTimer = 0;
            send({ type: 'state', state: res.state, events: res.events });
          }

          hudTimer += dt;
          if (hudTimer >= 0.06 || res.state.phase !== 'fight') {
            hudTimer = 0;
            setHud(res.state);
          }
        }
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx) renderGelud(ctx, stateRef.current);
      } else {
        if (connected) {
          netTimer += dt;
          if (netTimer >= 0.032) {
            netTimer = 0;
            send({ type: 'input', input: readLocalInput() });
          }
        }
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx) renderGelud(ctx, stateRef.current);
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [you, connected, hostReady, roomOver, muted, send]);

  const myFighter = hud.fighters[you] ?? hud.fighters[0];

  return (
    <div className='mx-auto flex w-full max-w-4xl flex-col gap-3'>
      {roomWinner === you && <Confetti />}

      <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface/60 px-3.5 py-2 text-xs'>
        <span
          role='status'
          className={connected ? 'text-accent' : 'text-[var(--mute)]'}
        >
          {roomOver
            ? 'Pertandingan selesai'
            : startError ||
              (connected && hostReady
                ? 'Terhubung ke lawan'
                : connected
                  ? 'Menyiapkan pertandingan…'
                  : !supported
                    ? 'Browser ini tidak mendukung WebRTC.'
                    : timedOut
                      ? 'Koneksi belum berhasil. Coba sambung ulang.'
                      : 'Menghubungkan ke lawan…')}
        </span>
        {supported && timedOut && !roomOver && (
          <button
            type='button'
            onClick={retry}
            className='min-h-11 rounded-lg border border-line-strong px-3 hover:text-ink'
          >
            Sambung ulang
          </button>
        )}
        {startError && connected && !roomOver && (
          <button
            type='button'
            onClick={() => {
              setStartError('');
              setStartAttempt((count) => count + 1);
            }}
            className='min-h-11 rounded-lg border border-line-strong px-3 hover:text-ink'
          >
            Coba lagi
          </button>
        )}
        <button
          type='button'
          onClick={() => setMuted((v) => !v)}
          className='rounded-lg border border-line-strong px-2.5 py-1 text-[var(--mute)] hover:text-ink'
        >
          {muted ? 'Suara: Off' : 'Suara: On'}
        </button>
      </div>

      <GeludHud hud={hud} />

      <div className='relative overflow-hidden rounded-xl border-2 border-line-strong bg-black shadow-2xl'>
        <canvas
          ref={canvasRef}
          width={ARENA_W * 2}
          height={ARENA_H * 2}
          className='aspect-[800/420] w-full'
        />
        {!connected && supported && !roomOver && winner === null && (
          <div className='a-fade absolute inset-0 flex items-center justify-center bg-black/70 px-4 text-center text-sm text-mute'>
            {timedOut
              ? 'Arena dijeda. Sambung ulang untuk melanjutkan.'
              : 'Menyiapkan koneksi arena real-time…'}
          </div>
        )}
        {(winner !== null || roomOver) && (
          <div className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75 p-4 text-center'>
            <h2 className='text-xl font-black tracking-wider text-accent uppercase sm:text-2xl'>
              {hostReloaded
                ? 'Host memuat ulang halaman. Pertandingan berakhir.'
                : winner === you
                  ? 'Kamu menang!'
                  : 'Kamu kalah'}
            </h2>
            {roomOver ? (
              rematchControl
            ) : (
              <p role='status' className='text-sm text-mute'>
                {reported
                  ? 'Menunggu hasil dari perangkat lawan…'
                  : reportError
                    ? 'Gagal menyimpan hasil. Mencoba lagi…'
                    : 'Menyimpan hasil…'}
              </p>
            )}
          </div>
        )}
      </div>

      <TouchControls touchRef={touchRef} superMeter={myFighter.superMeter} />

      <p className='text-center text-xs text-[var(--mute)]'>
        Kontrol: <strong className='text-ink'>A/D</strong> atau{' '}
        <strong className='text-ink'>←/→</strong> gerak,{' '}
        <strong className='text-ink'>W/↑</strong> lompat,{' '}
        <strong className='text-ink'>S/↓</strong> blok,{' '}
        <strong className='text-ink'>F/Spasi</strong> pukul,{' '}
        <strong className='text-ink'>G</strong> tendang,{' '}
        <strong className='text-ink'>H</strong> jurus.
      </p>
    </div>
  );
}

function LocalGelud({
  mode,
  onSwitchTab,
}: {
  mode: 'ai' | '2p';
  onSwitchTab: (tab: 'online' | 'ai' | '2p') => void;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const audioRef = React.useRef<AudioContext | null>(null);
  const stateRef = React.useRef<GeludState>(createGeludState(mode));
  const keysRef = React.useRef<Set<string>>(new Set());
  const touchRef = React.useRef<FighterInput>(emptyInput());

  const [hud, setHud] = React.useState<GeludState>(() =>
    createGeludState(mode),
  );
  const [muted, setMuted] = React.useState(false);

  const reset = React.useCallback(
    (nextMode: 'ai' | '2p' = mode) => {
      stateRef.current = createGeludState(nextMode);
      setHud(stateRef.current);
    },
    [mode],
  );

  React.useEffect(() => {
    reset(mode);
  }, [mode, reset]);

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)
      ) {
        e.preventDefault();
      }
      keysRef.current.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  React.useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hudTimer = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;

      const k = keysRef.current;
      const t = touchRef.current;

      const p1: FighterInput = {
        left: k.has('a') || t.left,
        right: k.has('d') || t.right,
        jump: k.has('w') || t.jump,
        block: k.has('s') || t.block,
        punch: k.has('f') || k.has(' ') || t.punch,
        kick: k.has('g') || t.kick,
        special: k.has('h') || t.special,
      };

      const p2: FighterInput =
        stateRef.current.mode === 'ai'
          ? computeAiInput(
              stateRef.current.fighters[1],
              stateRef.current.fighters[0],
              now / 1000,
            )
          : {
              left: k.has('arrowleft'),
              right: k.has('arrowright'),
              jump: k.has('arrowup'),
              block: k.has('arrowdown'),
              punch: k.has('k'),
              kick: k.has('l'),
              special: k.has(';'),
            };

      const res = stepGelud(stateRef.current, [p1, p2], dt, now / 1000);
      stateRef.current = res.state;
      playGeludSfx(audioRef, muted, res.events);

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) renderGelud(ctx, stateRef.current);

      hudTimer += dt;
      if (hudTimer >= 0.06 || res.state.phase !== 'fight') {
        hudTimer = 0;
        setHud(res.state);
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [muted]);

  const p1 = hud.fighters[0];

  return (
    <div className='mx-auto flex w-full max-w-4xl flex-col gap-3'>
      <div className='flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface/60 px-3.5 py-2 text-xs'>
        <div className='flex flex-wrap items-center gap-1.5'>
          <button
            type='button'
            onClick={() => onSwitchTab('online')}
            className='rounded-lg px-3 py-1 font-medium text-[var(--mute)] transition hover:text-ink'
          >
            Mabar Online
          </button>
          <button
            type='button'
            onClick={() => onSwitchTab('ai')}
            className={`rounded-lg px-3 py-1 font-medium transition ${
              mode === 'ai'
                ? 'bg-ink text-paper'
                : 'text-[var(--mute)] hover:text-ink'
            }`}
          >
            1P vs AI
          </button>
          <button
            type='button'
            onClick={() => onSwitchTab('2p')}
            className={`rounded-lg px-3 py-1 font-medium transition ${
              mode === '2p'
                ? 'bg-ink text-paper'
                : 'text-[var(--mute)] hover:text-ink'
            }`}
          >
            2P (1 Keyboard)
          </button>
        </div>

        <div className='flex items-center gap-2'>
          <button
            type='button'
            onClick={() => setMuted((v) => !v)}
            className='rounded-lg border border-line-strong px-2.5 py-1 text-[var(--mute)] hover:text-ink'
          >
            {muted ? 'Suara: Off' : 'Suara: On'}
          </button>
          <button
            type='button'
            onClick={() => reset(mode)}
            className='rounded-lg border border-line-strong px-2.5 py-1 text-ink hover:border-[var(--mute)]'
          >
            Ulangi
          </button>
        </div>
      </div>

      <GeludHud hud={hud} />

      <div className='relative overflow-hidden rounded-xl border-2 border-line-strong bg-black shadow-2xl'>
        <canvas
          ref={canvasRef}
          width={ARENA_W * 2}
          height={ARENA_H * 2}
          className='aspect-[800/420] w-full'
        />

        {hud.phase === 'match-over' && (
          <div className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75 p-6 text-center'>
            <h2 className='text-2xl font-black tracking-wider text-accent uppercase'>
              {hud.banner}
            </h2>
            <button
              type='button'
              onClick={() => reset(mode)}
              className='rounded-lg bg-ink px-5 py-2 text-sm font-medium text-paper hover:opacity-90'
            >
              Main Lagi
            </button>
          </div>
        )}
      </div>

      <TouchControls touchRef={touchRef} superMeter={p1.superMeter} />

      <p className='text-center text-xs text-[var(--mute)]'>
        P1: <strong className='text-ink'>A/D</strong> gerak,{' '}
        <strong className='text-ink'>W</strong> lompat,{' '}
        <strong className='text-ink'>S</strong> blok,{' '}
        <strong className='text-ink'>F/Spasi</strong> pukul,{' '}
        <strong className='text-ink'>G</strong> tendang,{' '}
        <strong className='text-ink'>H</strong> jurus.
        {mode === '2p' && (
          <>
            {' '}
            · P2: <strong className='text-ink'>←/→/↑/↓</strong>,{' '}
            <strong className='text-ink'>K</strong> pukul,{' '}
            <strong className='text-ink'>L</strong> tendang,{' '}
            <strong className='text-ink'>;</strong> jurus.
          </>
        )}
      </p>
    </div>
  );
}

function GeludRouter() {
  const r = useRoom<GeludRoomState>('gelud');
  const [tab, setTab] = React.useState<'online' | 'ai' | '2p'>('online');

  if (!r.session && tab !== 'online') {
    return <LocalGelud mode={tab} onSwitchTab={setTab} />;
  }

  return (
    <div className='flex flex-col gap-3'>
      {!r.session && (
        <div className='mx-auto inline-flex items-center gap-1 rounded-full border border-line bg-surface/60 p-1 text-xs'>
          <button
            type='button'
            onClick={() => setTab('online')}
            className='rounded-full bg-ink px-3.5 py-1 font-medium text-paper'
          >
            Mabar Online
          </button>
          <button
            type='button'
            onClick={() => setTab('ai')}
            className='rounded-full px-3.5 py-1 font-medium text-[var(--mute)] hover:text-ink'
          >
            1P vs AI
          </button>
          <button
            type='button'
            onClick={() => setTab('2p')}
            className='rounded-full px-3.5 py-1 font-medium text-[var(--mute)] hover:text-ink'
          >
            2P (1 Keyboard)
          </button>
        </div>
      )}

      <RoomGate
        r={r}
        blurb='# Gelud online 2 pemain real-time! Buat room atau gabung pakai kode untuk duel 1v1 lewat koneksi peer-to-peer.'
      >
        {({ room, you }) => (
          <OnlineArena
            key={`${room.code}:${room.state.match ?? 0}`}
            code={r.session!.code}
            token={r.session!.token}
            you={you}
            names={room.names}
            match={room.state.match ?? 0}
            roomWinner={room.state.winner}
            hostReloaded={room.state.hostReloaded}
            reported={room.state.reports?.[you] != null}
            onHostStart={(hostRun, signal) =>
              r.moveOrThrow({ hostRun, match: room.state.match ?? 0 }, signal)
            }
            onReportWinner={(winner, signal) =>
              r.moveOrThrow({ winner, match: room.state.match ?? 0 }, signal)
            }
            rematchControl={<Rematch r={r} />}
          />
        )}
      </RoomGate>
    </div>
  );
}

export default function GeludPage() {
  const mounted = useMounted();

  return (
    <GameShell name='gelud' xwide>
      {mounted ? (
        <>
          <GeludRouter />
          <RoomChat game='gelud' />
        </>
      ) : null}
    </GameShell>
  );
}
