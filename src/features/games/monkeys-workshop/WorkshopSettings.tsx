import { Stepper } from '@/features/games/components/LobbyControls';
import {
  FAMILIES,
  FAMILY_IDS,
  MISSIONS,
  type WorkshopOptions,
} from '@/features/games/monkeys-workshop/shared';

export default function WorkshopSettings({
  value,
  onChange,
  disabled,
  mode,
  cleared,
}: {
  value: WorkshopOptions;
  onChange: (patch: Partial<WorkshopOptions>) => void;
  disabled: boolean;
  mode: string;
  cleared: number;
}) {
  const mission = MISSIONS[value.mission - 1];
  return (
    <fieldset disabled={disabled} className='my-3 grid gap-2'>
      <legend className='font-semibold'>Workshop settings</legend>
      <label className='flex min-h-11 items-center gap-2'>
        <input
          type='checkbox'
          checked={value.assist}
          onChange={(e) => onChange({ assist: e.target.checked })}
        />
        Assist mode · send fixed directions instead of voice
      </label>
      <label className='flex min-h-11 items-center gap-2'>
        <input
          type='checkbox'
          checked={value.rotate}
          onChange={(e) => onChange({ rotate: e.target.checked })}
        />
        Rotate roles on rematch
      </label>
      {mode !== 'practice' && !value.assist && (
        <label className='flex min-h-11 items-center gap-2'>
          <input
            type='checkbox'
            checked={value.maintenance}
            onChange={(e) => onChange({ maintenance: e.target.checked })}
          />
          Maintenance interruptions
        </label>
      )}
      {mode === 'campaign' && (
        <>
          <label className='flex items-center gap-2'>
            Mission
            <select
              className='min-h-11 rounded bg-surface text-ink'
              value={value.mission}
              onChange={(event) =>
                onChange({ mission: Number(event.target.value) })
              }
            >
              {MISSIONS.map((m, i) => (
                <option key={i} disabled={i > cleared} value={i + 1}>
                  Mission {i + 1} · {m.kinds.length} panels
                </option>
              ))}
            </select>
          </label>
          <p>{mission.kinds.map((kind) => FAMILIES[kind]).join(' · ')}</p>
        </>
      )}
      {mode === 'endless' && (
        <p>Start with two panels. Add one every two clears, up to six.</p>
      )}
      {mode === 'practice' && (
        <p>
          Try the opening panels with your team and no timer or strike limit.
        </p>
      )}
      {mode === 'custom' && (
        <>
          <Stepper
            label='Panels per case'
            value={value.count}
            min={1}
            max={6}
            disabled={disabled}
            onChange={(count) => onChange({ count })}
          />
          <Stepper
            label='Seconds'
            value={value.seconds}
            min={90}
            max={600}
            step={30}
            disabled={disabled}
            onChange={(seconds) => onChange({ seconds })}
          />
          <Stepper
            label='Difficulty'
            value={value.difficulty}
            min={1}
            max={3}
            disabled={disabled}
            onChange={(difficulty) => onChange({ difficulty })}
          />
          <Stepper
            label='Strike limit'
            value={value.strikes}
            min={1}
            max={8}
            disabled={disabled}
            onChange={(strikes) => onChange({ strikes })}
          />
          {value.seconds < value.count * 45 && (
            <p>The time limit may be tight for this many panels.</p>
          )}
          <div className='grid grid-cols-2 gap-2'>
            {FAMILY_IDS.map((kind) => {
              const selected = value.kinds.includes(kind);
              return (
                <label className='flex min-h-11 items-center gap-2' key={kind}>
                  <input
                    type='checkbox'
                    checked={selected}
                    disabled={selected && value.kinds.length === 1}
                    onChange={() =>
                      onChange({
                        kinds: selected
                          ? value.kinds.filter((id) => id !== kind)
                          : [...value.kinds, kind],
                      })
                    }
                  />
                  {FAMILIES[kind]}
                </label>
              );
            })}
          </div>
        </>
      )}
    </fieldset>
  );
}
