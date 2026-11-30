'use client';

import style from './party.module.css';

import {
  MAX_CATEGORY_POINTS,
  SCORE,
  scoreCategories,
  type ScoreRules,
} from './match';
import { categoryCopy } from './party-copy';

export default function ScoringRules({
  value,
  onChange,
}: {
  value?: ScoreRules;
  onChange: (rules: ScoreRules) => void;
}) {
  return (
    <details className={style.scoreRules}>
      <summary>Scoring rules</summary>
      <div className={style.scoreSettings}>
        {scoreCategories.map((category) => (
          <div className={style.scoreSetting} key={category}>
            <span>{categoryCopy[category]}</span>
            <input
              aria-label={`Points · ${categoryCopy[category]}`}
              type='number'
              min={0}
              max={MAX_CATEGORY_POINTS}
              value={value?.points?.[category] ?? SCORE[category]}
              onChange={(event) => {
                const points = Math.max(
                  0,
                  Math.min(
                    MAX_CATEGORY_POINTS,
                    Math.round(Number(event.target.value) || 0),
                  ),
                );
                onChange({
                  ...value,
                  points: { ...value?.points, [category]: points },
                });
              }}
            />
            <select
              aria-label={`When awarded · ${categoryCopy[category]}`}
              value={value?.gates?.[category] ?? 'mixedOnly'}
              onChange={(event) =>
                onChange({
                  ...value,
                  gates: {
                    ...value?.gates,
                    [category]:
                      event.target.value === 'always' ? 'always' : 'mixedOnly',
                  },
                })
              }
            >
              <option value='mixedOnly'>Mixed results only</option>
              <option value='always'>Always</option>
            </select>
          </div>
        ))}
      </div>
      <label className={style.check}>
        <input
          type='checkbox'
          checked={value?.postmortem !== false}
          onChange={(event) =>
            onChange({ ...value, postmortem: event.target.checked })
          }
        />
        Count posthumous finishes
      </label>
      <label className={style.check}>
        <input
          type='checkbox'
          checked={Boolean(value?.corpseCoins)}
          disabled={value?.postmortem === false}
          onChange={(event) =>
            onChange({ ...value, corpseCoins: event.target.checked })
          }
        />
        Count coins on a posthumous finish
      </label>
      <label className={style.check}>
        <input
          type='checkbox'
          checked={Boolean(value?.corpseBounce)}
          disabled={value?.postmortem === false}
          onChange={(event) =>
            onChange({ ...value, corpseBounce: event.target.checked })
          }
        />
        Springs bounce fallen runners
      </label>
    </details>
  );
}
