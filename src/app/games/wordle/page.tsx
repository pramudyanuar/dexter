'use client';

import * as React from 'react';

import useStoredState from '@/hooks/useStoredState';

import Confetti from '@/features/games/components/Confetti';
import GameShell from '@/features/games/components/GameShell';
import WordDefinition from '@/features/games/components/WordDefinition';
import {
  evaluate,
  indonesianWords,
  keyboardStates,
  LetterState,
  loadWordList,
  MAX_GUESSES,
  WORD_LENGTH,
  WordleLang,
  WordList,
} from '@/features/games/logic/wordle';
import { CraftTape } from '@/features/games/papercraft/CraftDecor';

interface Game {
  answer: string;
  guesses: string[];
}

interface Stats {
  played: number;
  won: number;
  streak: number;
  best: number;
}

const NO_STATS: Stats = { played: 0, won: 0, streak: 0, best: 0 };
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

const TILE: Record<LetterState, string> = {
  correct:
    'bg-[#1A6E5E] border-[#3B281B] text-[#FFF8EA] shadow-[0_3px_0_var(--craft-brown-deep)]',
  present:
    'bg-[#FFD666] border-[#3B281B] text-[#3B281B] shadow-[0_3px_0_var(--craft-brown-deep)]',
  absent:
    'bg-surface border-line-strong text-mute shadow-[0_2px_0_var(--craft-edge)]',
};

const KEY = {
  ...TILE,
  absent: 'border-line-strong bg-[#57534E] text-white',
  unused: 'border-line-strong bg-card text-ink hover:bg-[#FFD666]/45',
  enter: 'border-[#3B281B] bg-[#FFD666] text-[#3B281B]',
};

const DARK_KEY: typeof KEY = {
  correct: 'border-[#0E3D30] bg-[#115341] text-white',
  present: 'border-[#513400] bg-[#764F06] text-white',
  absent: 'border-[#111318] bg-[#202329] text-white',
  unused: 'border-[#262930] bg-[#3F4650] text-white hover:bg-[#4C5560]',
  enter: 'border-[#30233F] bg-[#4C3D62] text-white hover:bg-[#5A4974]',
};

const KEY_LABEL: Record<LetterState, string> = {
  correct: 'posisi tepat',
  present: 'posisi berbeda',
  absent: 'tidak ada dalam kata',
};

const LANGS: { id: WordleLang; label: string }[] = [
  { id: 'id', label: 'Indonesia' },
  { id: 'en', label: 'English' },
];

function Wordle() {
  const [lang, setLang] = useStoredState<WordleLang>('wordle-lang', 'id');
  const [darkKeys, setDarkKeys] = useStoredState('wordle-dark-keys', false);
  // each language has its own game in progress and its own record; Indonesian
  // keeps the original keys so nothing saved earlier is lost
  const suffix = lang === 'id' ? '' : `-${lang}`;
  const [game, setGame] = useStoredState<Game | null>(
    `wordle-game${suffix}`,
    null,
    'tab',
  );
  const [stats, setStats] = useStoredState<Stats>(
    `wordle-stats${suffix}`,
    NO_STATS,
  );
  // Indonesian words are bundled; English ones are fetched the first time
  const [lists, setLists] = React.useState<
    Partial<Record<WordleLang, WordList>>
  >({ id: indonesianWords });
  const words = lists[lang];
  React.useEffect(() => {
    if (lists[lang]) return;
    let cancelled = false;
    loadWordList(lang).then((list) => {
      if (!cancelled) setLists((prev) => ({ ...prev, [lang]: list }));
    });
    return () => {
      cancelled = true;
    };
  }, [lang, lists]);
  const [current, setCurrent] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [shake, setShake] = React.useState(0);
  const flashTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (flashTimer.current !== null) clearTimeout(flashTimer.current);
    },
    [],
  );

  const guesses = React.useMemo(() => game?.guesses ?? [], [game]);
  const answer = game?.answer ?? '';
  const won = guesses.includes(answer) && answer !== '';
  const lost = !won && guesses.length >= MAX_GUESSES;
  const over = won || lost;
  const letters = keyboardStates(guesses, answer);
  const keyStyle = darkKeys ? DARK_KEY : KEY;

  const flash = (text: string) => {
    setShake((n) => n + 1);
    setMessage(text);
    if (flashTimer.current !== null) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => {
      setMessage('');
      flashTimer.current = null;
    }, 1600);
  };

  const submit = () => {
    if (over) return;
    if (current.length < WORD_LENGTH) return flash('Kurang huruf');
    if (!words) return flash('Memuat kamus…');
    if (!words.isValid(current)) return flash('Bukan kata dalam kamus');

    const secret = game?.answer ?? words.pick();
    const next = [...guesses, current];
    setGame({ answer: secret, guesses: next });
    setCurrent('');

    const isWin = current === secret;
    if (isWin || next.length >= MAX_GUESSES) {
      const streak = isWin ? stats.streak + 1 : 0;
      setStats({
        played: stats.played + 1,
        won: stats.won + (isWin ? 1 : 0),
        streak,
        best: Math.max(stats.best, streak),
      });
    }
  };

  const type = (letter: string) => {
    if (!over) setCurrent((c) => (c.length < WORD_LENGTH ? c + letter : c));
  };

  const handleKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('input, textarea, select, [contenteditable=true]'))
      return;
    if (e.key === 'Enter') {
      if (e.repeat || target?.closest('button, a[href]')) return;
      submit();
    } else if (e.key === 'Backspace') setCurrent((c) => c.slice(0, -1));
    else if (/^[a-z]$/i.test(e.key)) type(e.key.toLowerCase());
  };

  // re-bound on each render so it always sees the current state
  React.useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const rows = Array.from({ length: MAX_GUESSES }, (_, i) => {
    if (i < guesses.length) {
      const states = evaluate(guesses[i], answer);
      return guesses[i].split('').map((ch, j) => ({ ch, state: states[j] }));
    }
    const typed = i === guesses.length ? current : '';
    return Array.from({ length: WORD_LENGTH }, (_, j) => ({
      ch: typed[j] ?? '',
      state: undefined,
    }));
  });

  const playAgain = () => {
    setGame(null);
    setCurrent('');
  };

  return (
    <div className='mx-auto my-auto grid w-full max-w-6xl items-start gap-6 lg:grid-cols-[250px_minmax(0,460px)_270px] lg:justify-center'>
      {/* Left panel: title, language switcher & live stats */}
      <aside className='paper-panel order-1 flex flex-col gap-4 p-4'>
        <div>
          <CraftTape tone='teal' className='text-xs'>
            Tebak 5 Huruf
          </CraftTape>
          <h1 className='mt-2 text-3xl font-black tracking-tight text-ink'>
            Wordle
          </h1>
        </div>

        <div
          role='group'
          aria-label='Bahasa kata'
          className='grid grid-cols-2 gap-1.5 rounded-xl border-2 border-line-strong bg-surface p-1'
        >
          {LANGS.map((l) => (
            <button
              key={l.id}
              type='button'
              aria-pressed={lang === l.id}
              onClick={() => {
                setLang(l.id);
                setCurrent('');
              }}
              className={`min-h-10 rounded-lg px-2 py-1 text-sm font-extrabold transition-all ${
                lang === l.id
                  ? 'border border-[#3B281B] bg-[#FFD666] text-[#3B281B] shadow-[0_2px_0_var(--craft-brown-deep)]'
                  : 'text-mute hover:bg-card hover:text-ink'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div className='grid grid-cols-2 gap-2'>
          <div className='rounded-xl border-2 border-line bg-paper px-2.5 py-2 text-center'>
            <p className='text-[10px] font-bold text-mute uppercase'>Main</p>
            <p className='font-mono text-xl font-black text-ink'>
              {stats.played}
            </p>
          </div>
          <div className='rounded-xl border-2 border-line bg-paper px-2.5 py-2 text-center'>
            <p className='text-[10px] font-bold text-mute uppercase'>Menang</p>
            <p className='font-mono text-xl font-black text-accent'>
              {stats.won}
            </p>
          </div>
          <div className='rounded-xl border-2 border-line bg-paper px-2.5 py-2 text-center'>
            <p className='text-[10px] font-bold text-mute uppercase'>
              Beruntun
            </p>
            <p className='font-mono text-xl font-black text-ink'>
              {stats.streak}
            </p>
          </div>
          <div className='rounded-xl border-2 border-line bg-paper px-2.5 py-2 text-center'>
            <p className='text-[10px] font-bold text-mute uppercase'>Terbaik</p>
            <p className='font-mono text-xl font-black text-ink'>
              {stats.best}
            </p>
          </div>
        </div>
      </aside>

      {/* Center stage: cut-paper 6x5 board + tactile QWERTY keyboard */}
      <div className='order-2 flex w-full flex-col items-center'>
        <div
          role='grid'
          aria-label='Papan tebakan'
          className='paper-kraft grid w-full max-w-[22rem] gap-2 p-3'
        >
          {rows.map((row, i) => (
            <div
              key={i === guesses.length ? `typing-${shake}` : i}
              role='row'
              className={`grid grid-cols-5 gap-2 ${
                i === guesses.length && shake ? 'a-shake' : ''
              }`}
            >
              {row.map((tile, j) => (
                <div
                  key={`${j}-${tile.ch}`}
                  role='gridcell'
                  data-state={tile.state ?? (tile.ch ? 'typing' : 'empty')}
                  style={
                    tile.state && i === guesses.length - 1
                      ? { animationDelay: `${j * 0.15}s` }
                      : undefined
                  }
                  className={`flex aspect-square items-center justify-center rounded-lg border-2 text-2xl font-black uppercase transition-colors ${
                    tile.state
                      ? `${TILE[tile.state]} ${i === guesses.length - 1 ? 'a-flip' : ''}`
                      : tile.ch
                        ? 'a-pop border-ink bg-card text-ink shadow-[0_2px_0_#8B6A4A]'
                        : 'border-dashed border-line-strong/70 bg-card/70'
                  }`}
                >
                  {tile.ch}
                </div>
              ))}
            </div>
          ))}
        </div>

        {won && <Confetti />}

        <div className='mt-3 min-h-11 text-center text-sm' aria-live='polite'>
          {won && (
            <p className='font-bold text-accent'>
              Benar! Selesai dalam {guesses.length} tebakan.
            </p>
          )}
          {lost && (
            <p className='font-bold text-err'>
              Kalah. Jawabannya{' '}
              <span className='font-black uppercase'>{answer}</span>.
            </p>
          )}
          {!over && message && <p className='font-bold text-hash'>{message}</p>}
          {over && (
            <button
              type='button'
              onClick={playAgain}
              className='mt-1 text-info hover:underline'
            >
              main lagi
            </button>
          )}
        </div>

        <div
          role='group'
          aria-label='Keyboard Wordle'
          className='mt-2 w-full max-w-[28rem] space-y-1.5'
        >
          {KEY_ROWS.map((row, r) => (
            <div key={row} className='flex justify-center gap-1'>
              {r === 2 && (
                <button
                  type='button'
                  aria-label='Kirim tebakan'
                  onClick={submit}
                  className={`rounded-lg border-2 border-b-3 px-2.5 text-xs font-black ${keyStyle.enter}`}
                >
                  ↵
                </button>
              )}
              {row.split('').map((key) => (
                <button
                  key={key}
                  type='button'
                  aria-label={
                    letters[key]
                      ? `${key.toUpperCase()}, ${KEY_LABEL[letters[key]]}`
                      : key.toUpperCase()
                  }
                  onClick={() => type(key)}
                  className={`h-11 min-w-0 flex-1 rounded-lg border-2 border-b-3 text-sm font-extrabold uppercase transition-transform active:translate-y-0.5 ${keyStyle[letters[key] ?? 'unused']}`}
                >
                  {key}
                </button>
              ))}
              {r === 2 && (
                <button
                  type='button'
                  aria-label='Hapus'
                  onClick={() => setCurrent((c) => c.slice(0, -1))}
                  className={`rounded-lg border-2 border-b-3 px-2.5 text-xs font-black ${keyStyle.unused}`}
                >
                  ⌫
                </button>
              )}
            </div>
          ))}
        </div>
        <label className='mt-1 flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink'>
          <input
            type='checkbox'
            checked={darkKeys}
            onChange={(event) => setDarkKeys(event.target.checked)}
          />
          Keyboard gelap
        </label>
      </div>

      {/* Right panel: color legend, attempt counter & post-game dictionary */}
      <aside className='paper-panel order-3 flex flex-col gap-4 p-4'>
        <div>
          <CraftTape tone='yellow' className='text-xs'>
            Panduan Warna
          </CraftTape>
          <p className='mt-2 text-xs font-bold text-mute'>
            Percobaan {Math.min(guesses.length, MAX_GUESSES)} / {MAX_GUESSES}
          </p>
        </div>

        <ul className='space-y-2.5 text-xs text-ink'>
          <li className='flex items-center gap-2.5'>
            <span className='flex size-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#3B281B] bg-[#1A6E5E] font-black text-[#FFF8EA]'>
              R
            </span>
            <span>Huruf benar dan berada di posisi tepat.</span>
          </li>
          <li className='flex items-center gap-2.5'>
            <span className='flex size-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#3B281B] bg-[#FFD666] font-black text-[#3B281B]'>
              U
            </span>
            <span>Huruf ada di kata, tetapi beda posisi.</span>
          </li>
          <li className='flex items-center gap-2.5'>
            <span className='flex size-8 shrink-0 items-center justify-center rounded-lg border-2 border-line-strong bg-surface font-black text-mute'>
              K
            </span>
            <span>Huruf tidak ada di kata rahasia.</span>
          </li>
        </ul>

        {over && (
          <div className='border-t-2 border-dashed border-line pt-3'>
            <WordDefinition word={answer} lang={lang} />
          </div>
        )}
      </aside>
    </div>
  );
}

export default function WordlePage() {
  return (
    <GameShell name='wordle' xwide fit>
      <Wordle />
    </GameShell>
  );
}
