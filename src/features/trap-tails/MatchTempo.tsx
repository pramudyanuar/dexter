'use client';

import style from './party.module.css';

import { type Rules, SECONDS } from './match';

export type Tempo = Pick<Rules, 'buildSeconds' | 'raceSeconds' | 'movement'>;
const presets = [
  { name: 'Standard', buildSeconds: SECONDS.build, raceSeconds: SECONDS.race },
  { name: 'Quick rounds', buildSeconds: 15, raceSeconds: 30 },
  { name: 'Long rounds', buildSeconds: 40, raceSeconds: 60 },
];
const movementOptions = {
  gravity: 'Gravity',
  speed: 'Run speed',
  jump: 'Jump power',
} as const;

export default function MatchTempo({
  value,
  onChange,
}: {
  value: Tempo;
  onChange: (value: Tempo) => void;
}) {
  const buildSeconds = value.buildSeconds ?? SECONDS.build;
  const raceSeconds = value.raceSeconds ?? SECONDS.race;
  const preset = presets.find(
    ({ buildSeconds: build, raceSeconds: race }) =>
      build === buildSeconds && race === raceSeconds,
  );
  return (
    <>
      <details className={`${style.scoreRules} ${style.draftPool}`}>
        <summary>Round timers</summary>
        <label>
          Preset
          <select
            aria-label='Preset'
            value={preset?.name ?? ''}
            onChange={(event) => {
              const selected = presets.find(
                ({ name }) => name === event.target.value,
              );
              if (selected)
                onChange({
                  ...value,
                  buildSeconds: selected.buildSeconds,
                  raceSeconds: selected.raceSeconds,
                });
            }}
          >
            <option value='' disabled>
              Custom
            </option>
            {presets.map(({ name }) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Build time
          <select
            aria-label='Build time'
            value={buildSeconds}
            onChange={(event) =>
              onChange({
                ...value,
                buildSeconds: Number(event.target.value),
                raceSeconds,
              })
            }
          >
            {[10, 15, 20, 25, 30, 35, 40, 45].map((n) => (
              <option key={n} value={n}>
                {n} s
              </option>
            ))}
          </select>
        </label>
        <label>
          Race time
          <select
            aria-label='Race time'
            value={raceSeconds}
            onChange={(event) =>
              onChange({
                ...value,
                buildSeconds,
                raceSeconds: Number(event.target.value),
              })
            }
          >
            {[15, 30, 45, 60].map((n) => (
              <option key={n} value={n}>
                {n} s
              </option>
            ))}
          </select>
        </label>
      </details>
      <details className={`${style.scoreRules} ${style.draftPool}`}>
        <summary>Movement modifiers</summary>
        {(Object.keys(movementOptions) as (keyof typeof movementOptions)[]).map(
          (key) => (
            <label key={key}>
              {movementOptions[key]}
              <select
                aria-label={movementOptions[key]}
                value={value.movement?.[key] ?? 1}
                onChange={(event) =>
                  onChange({
                    ...value,
                    movement: {
                      ...value.movement,
                      [key]: Number(event.target.value),
                    },
                  })
                }
              >
                {[0.8, 1, 1.2].map((scale) => (
                  <option key={scale} value={scale}>
                    {Math.round(scale * 100)}%
                  </option>
                ))}
              </select>
            </label>
          ),
        )}
        <label className={style.check}>
          <input
            type='checkbox'
            checked={value.movement?.wallKicks !== false}
            onChange={(event) =>
              onChange({
                ...value,
                movement: {
                  ...value.movement,
                  wallKicks: event.target.checked,
                },
              })
            }
          />
          Allow wall kicks
        </label>
      </details>
    </>
  );
}
