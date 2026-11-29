'use client';

import style from './party.module.css';

import { itemIds } from './items';
import { MAX_ITEM_WEIGHT, type Rules } from './match';
import { itemCopy } from './party-copy';

type Weights = Rules['itemWeights'];

export default function DraftPool({
  value,
  onChange,
}: {
  value: Weights;
  onChange: (weights: Weights) => void;
}) {
  return (
    <details className={`${style.scoreRules} ${style.draftPool}`}>
      <summary>Isi peti</summary>
      <p>Bobot lebih tinggi membuat bagian lebih sering muncul.</p>
      {itemIds.map((item) => (
        <label key={item}>
          <span>{itemCopy[item][0]}</span>
          <select
            value={value?.[item] ?? ''}
            onChange={(event) => {
              const next = { ...value };
              if (event.target.value === '') delete next[item];
              else next[item] = Number(event.target.value);
              onChange(Object.keys(next).length ? next : undefined);
            }}
          >
            <option value=''>Otomatis</option>
            <option value='0'>Nonaktif</option>
            {Array.from({ length: MAX_ITEM_WEIGHT }, (_, i) => i + 1).map(
              (weight) => (
                <option key={weight} value={weight}>
                  Bobot {weight}
                </option>
              ),
            )}
          </select>
        </label>
      ))}
    </details>
  );
}
