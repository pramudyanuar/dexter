'use client';

import * as React from 'react';

import useStoredState from '@/hooks/useStoredState';

import GameArt from '@/features/games/components/GameArt';
import GameShell from '@/features/games/components/GameShell';
import PlayingCard from '@/features/games/components/remo/PlayingCard';
import {
  ARCHIVE_BASE_POINTS,
  ARCHIVE_TARGETS,
  ARCHIVE_UPGRADES,
  archiveAward,
  archiveProofPoints,
  type ArchiveRun,
  type ArchiveUpgrade,
  canUpgradeArchive,
  CONTRACTS,
  redrawArchive,
  startArchive,
  submitArchive,
  upgradeArchive,
} from '@/features/games/logic/card-archive';
import { POKER_HANDS } from '@/features/games/logic/poker';
import { CraftTape } from '@/features/games/papercraft/CraftDecor';

const primary = 'paper-btn paper-btn-yellow text-sm';
const secondary = 'paper-btn paper-btn-cream text-sm';

function ScoreGuide() {
  return (
    <details open className='text-sm'>
      <summary className='cursor-pointer font-extrabold text-ink'>
        Cara main dan poin kartu
      </summary>
      <p className='mt-2 leading-relaxed text-mute'>
        Pilih 5 kartu untuk membentuk kombinasi poker. Sisihkan hingga 2 kartu
        lain sebagai bukti. Dua bukti yang cocok dengan kontrak memberi poin
        tambahan. Setelah kumpulan disimpan, kamu mendapat kartu baru jika ronde
        masih berjalan.
      </p>
      <dl className='mt-3 grid gap-1.5 border-t-2 border-dashed border-line pt-3'>
        {POKER_HANDS.map((name, i) => (
          <div
            key={name}
            className='flex items-center justify-between gap-2 rounded-lg bg-paper px-2.5 py-1'
          >
            <dt className='font-semibold text-ink'>{name}</dt>
            <dd className='font-mono font-black text-accent tabular-nums'>
              {ARCHIVE_BASE_POINTS[i]}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function ArchiveTable({
  run,
  onChange,
  onStart,
}: {
  run: ArchiveRun;
  onChange: (next: ArchiveRun) => void;
  onStart: () => void;
}) {
  const [mode, setMode] = React.useState<'scored' | 'proof'>('scored');
  const [selection, setSelection] = React.useState({
    scored: [] as string[],
    proof: [] as string[],
  });
  const { scored, proof } = selection;
  const target = ARCHIVE_TARGETS[run.round];
  const contract = CONTRACTS[run.contracts[run.round]];
  const preview = archiveAward(run, scored, proof);
  const next = (state: ArchiveRun) => {
    if (state === run) return;
    setSelection({ scored: [], proof: [] });
    setMode('scored');
    onChange(state);
  };
  const toggle = (card: string) => {
    const other = mode === 'scored' ? 'proof' : 'scored';
    setSelection((current) => {
      const chosen = current[mode];
      if (chosen.includes(card))
        return { ...current, [mode]: chosen.filter((id) => id !== card) };
      if (chosen.length >= (mode === 'scored' ? 5 : 2)) return current;
      return {
        ...current,
        [mode]: [...chosen, card],
        [other]: current[other].filter((id) => id !== card),
      };
    });
  };

  return (
    <section
      aria-label='Meja Arsip Kartu'
      className='paper-panel p-4 text-ink sm:p-6'
    >
      <header className='flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-line-strong pb-3'>
        <h2 className='font-semibold'>
          Ronde {run.round + 1} / {ARCHIVE_TARGETS.length}
        </h2>
        <p className='text-sm tabular-nums'>
          {run.points} / {target} poin
        </p>
        <progress
          aria-label='Kemajuan target ronde'
          className='h-2 w-full accent-[#e9bb71]'
          max={target}
          value={Math.min(run.points, target)}
        />
      </header>

      {run.phase === 'playing' ? (
        <>
          <div className='mt-4 flex flex-wrap items-start justify-between gap-3'>
            <div>
              <h3 className='text-sm font-black text-[#875C12]'>
                {contract.name} · +{archiveProofPoints(run)} poin
              </h3>
              <p className='mt-1 text-sm text-mute'>{contract.rule}</p>
            </div>
            <p className='text-xs font-bold text-mute'>
              {run.attempts} pengambilan tersisa · {run.redraws} kali tukar
            </p>
          </div>
          <div
            role='group'
            aria-label='Pilih tujuan kartu'
            className='mt-4 flex flex-wrap gap-2'
          >
            <button
              type='button'
              aria-pressed={mode === 'scored'}
              onClick={() => setMode('scored')}
              className={`${secondary} aria-pressed:border-[#3B281B] aria-pressed:bg-[#FFD666] aria-pressed:text-[#3B281B]`}
            >
              Kombinasi {scored.length}/5
            </button>
            <button
              type='button'
              aria-pressed={mode === 'proof'}
              onClick={() => setMode('proof')}
              className={`${secondary} aria-pressed:border-ink aria-pressed:bg-[#8B5CCB]/25`}
            >
              Bukti {proof.length}/2
            </button>
          </div>
          <div
            className='my-5 flex flex-wrap justify-center gap-x-2 gap-y-5 pt-2'
            role='group'
            aria-label='Kartu tersedia'
          >
            {run.cards.map((card) => {
              const inScored = scored.includes(card);
              const inProof = proof.includes(card);
              return (
                <div key={card} className='relative pb-4'>
                  <PlayingCard
                    id={card}
                    size='sm'
                    selected={mode === 'scored' ? inScored : inProof}
                    onClick={() => toggle(card)}
                  />
                  {(inScored || inProof) && (
                    <span
                      className={`pointer-events-none absolute inset-x-0 bottom-0 text-center text-[10px] font-extrabold ${inScored ? 'text-[#875C12]' : 'text-[#6D42AB]'}`}
                    >
                      {inScored ? 'Kombinasi' : 'Bukti'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <p className='mb-3 text-sm font-bold text-ink' aria-live='polite'>
            {preview
              ? `${POKER_HANDS[preview.category]} · ${preview.base + preview.bonus} poin${preview.bonus ? ` (+${preview.bonus} dari bukti)` : ''}`
              : run.last
                ? `Pengambilan tadi · +${run.last.base + run.last.bonus} poin`
                : 'Pilih 5 kartu untuk melihat nilai kombinasimu.'}
          </p>
          <div className='flex flex-wrap gap-2'>
            <button
              type='button'
              className={primary}
              disabled={!preview}
              onClick={() => next(submitArchive(run, scored, proof))}
            >
              Simpan kombinasi
            </button>
            <button
              type='button'
              className={secondary}
              disabled={
                !run.redraws ||
                scored.length < 1 ||
                scored.length > 3 ||
                scored.length > run.deck.length
              }
              onClick={() => next(redrawArchive(run, scored))}
              aria-describedby='archive-exchange-help'
            >
              Tukar kartu
            </button>
          </div>
          <p id='archive-exchange-help' className='mt-2 text-xs text-mute'>
            Untuk menukar, pilih 1–3 kartu di bagian Kombinasi.
          </p>
        </>
      ) : run.phase === 'upgrade' ? (
        <div className='mt-4'>
          <h3 className='font-bold text-ink'>
            Target tercapai. Pilih satu upgrade.
          </h3>
          <ul className='mt-3 grid gap-2 sm:grid-cols-3'>
            {(
              Object.entries(ARCHIVE_UPGRADES) as [
                ArchiveUpgrade,
                (typeof ARCHIVE_UPGRADES)[ArchiveUpgrade],
              ][]
            )
              .filter(([id]) => canUpgradeArchive(run, id))
              .map(([id, item]) => (
                <li key={id}>
                  <button
                    type='button'
                    className={`${secondary} h-full w-full flex-col items-start text-left`}
                    onClick={() => next(upgradeArchive(run, id))}
                  >
                    <span className='block font-black text-[#875C12]'>
                      {item.name}
                    </span>
                    <span className='mt-1 block text-xs font-normal text-mute'>
                      {item.description}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ) : (
        <div className='mt-4'>
          <p role='status' className='mb-3 text-sm'>
            {run.phase === 'won'
              ? 'Ekspedisi selesai. Kelima target berhasil dicapai!'
              : 'Ekspedisi berakhir. Kesempatan habis sebelum target tercapai.'}
          </p>
          <button type='button' className={primary} onClick={onStart}>
            Ekspedisi baru
          </button>
        </div>
      )}
    </section>
  );
}

export default function CardArchivePage() {
  const [run, setRun] = useStoredState<ArchiveRun | null>(
    'card-archive-run',
    null,
    'tab',
  );
  const start = () =>
    setRun(startArchive(crypto.getRandomValues(new Uint32Array(1))[0]));

  return (
    <GameShell name='card-archive' xwide fit fitSceneryWidth='6xl'>
      <div className='mx-auto my-auto grid w-full max-w-6xl items-start gap-6 pb-6 lg:grid-cols-[1.45fr_0.85fr]'>
        <div className='space-y-4'>
          {run ? (
            <>
              <header className='flex items-center justify-between gap-3'>
                <h1 className='text-3xl font-black tracking-tight text-ink'>
                  Arsip Kartu
                </h1>
                <CraftTape tone='teal' className='text-xs'>
                  Ekspedisi Aktif
                </CraftTape>
              </header>
              <ArchiveTable
                key={run.seed}
                run={run}
                onChange={setRun}
                onStart={start}
              />
            </>
          ) : (
            <section className='paper-panel overflow-hidden'>
              <div className='grid items-center md:grid-cols-[1.1fr_0.9fr]'>
                <div className='p-6 sm:p-8'>
                  <CraftTape tone='yellow' className='text-xs'>
                    Ekspedisi Poker Solo
                  </CraftTape>
                  <h1 className='mt-3 text-4xl font-black tracking-tight text-ink'>
                    Arsip Kartu
                  </h1>
                  <p className='mt-2.5 text-sm leading-relaxed text-mute sm:text-base'>
                    Susun koleksi poker dan sisihkan kartu sebagai bukti. Penuhi
                    lima target kontrak dalam satu ekspedisi.
                  </p>
                  <div className='mt-5'>
                    <button type='button' className={primary} onClick={start}>
                      Mulai ekspedisi
                    </button>
                  </div>
                </div>
                <div className='border-t-2 border-line-strong bg-paper p-4 md:border-t-0 md:border-l-2'>
                  <div className='aspect-[8/5] overflow-hidden rounded-xl border-2 border-line bg-paper'>
                    <GameArt id='card-archive' />
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        <aside className='paper-panel p-5'>
          <CraftTape tone='coral' className='text-xs'>
            Buku Catatan Poin
          </CraftTape>
          <div className='mt-3'>
            <ScoreGuide />
          </div>
        </aside>
      </div>
    </GameShell>
  );
}
