import { Stepper } from '@/features/games/components/LobbyControls';
import {
  AUTHORED_FAMILIES,
  FAMILIES,
  HAZARD_FAMILIES,
  type WorkshopOptions,
} from '@/features/games/monkeys-workshop/shared';

export default function WorkshopSettings({
  value,
  onChange,
  disabled,
  mode,
  v8 = false,
}: {
  value: WorkshopOptions;
  onChange: (patch: Partial<WorkshopOptions>) => void;
  disabled: boolean;
  mode: string;
  v8?: boolean;
}) {
  const hazards = value.hazards ?? [];
  const kinds = AUTHORED_FAMILIES.filter((kind) => value.kinds.includes(kind));
  return (
    <fieldset disabled={disabled} className='my-3 grid gap-2'>
      <legend className='font-semibold'>Workshop settings</legend>
      {!v8 && (
        <label className='flex min-h-11 items-center gap-2'>
          <input
            type='checkbox'
            checked={value.assist}
            onChange={(e) => onChange({ assist: e.target.checked })}
          />
          Assist mode · send fixed directions instead of voice
        </label>
      )}
      {!v8 && (
        <label className='flex min-h-11 items-center gap-2'>
          <input
            type='checkbox'
            checked={value.rotate}
            onChange={(e) => onChange({ rotate: e.target.checked })}
          />
          Rotate roles on rematch
        </label>
      )}
      {mode !== 'practice' && !value.assist && (
        <label className='flex min-h-11 items-center gap-2'>
          <input
            type='checkbox'
            checked={value.maintenance}
            onChange={(e) => onChange({ maintenance: e.target.checked })}
          />
          Cabin disruptions
        </label>
      )}
      {mode === 'endless' && (
        <p>Start with two panels. Longer runs add puzzles and CHAOS hazards.</p>
      )}
      {mode === 'practice' && (
        <p>
          Try the opening panels with your team and no timer or strike limit.
        </p>
      )}
      {mode === 'custom' && (
        <>
          <label className='flex min-h-11 items-center gap-2'>
            <input
              type='checkbox'
              checked={value.roleSwap ?? false}
              onChange={(e) => onChange({ roleSwap: e.target.checked })}
            />
            Role Swap
          </label>
          <label className='flex min-h-11 items-center gap-2'>
            Cabin
            <select
              value={value.cabin ?? 'minivan'}
              onChange={(e) =>
                onChange({
                  cabin: e.target.value === 'plane' ? 'plane' : 'minivan',
                })
              }
            >
              <option value='minivan'>Minivan</option>
              <option value='plane'>Plane</option>
            </select>
          </label>
          <Stepper
            label='Standard panels'
            value={value.count}
            min={1}
            max={6 - hazards.length}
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
            {AUTHORED_FAMILIES.map((kind) => {
              const selected = kinds.includes(kind);
              return (
                <label className='flex min-h-11 items-center gap-2' key={kind}>
                  <input
                    type='checkbox'
                    checked={selected}
                    disabled={selected && kinds.length === 1}
                    onChange={() =>
                      onChange({
                        kinds: selected
                          ? kinds.filter((id) => id !== kind)
                          : [...kinds, kind],
                      })
                    }
                  />
                  {FAMILIES[kind]}
                </label>
              );
            })}
          </div>
          <fieldset>
            <legend>CHAOS slots</legend>
            <div className='grid grid-cols-2 gap-2'>
              {HAZARD_FAMILIES.map((kind) => (
                <label className='flex min-h-11 items-center gap-2' key={kind}>
                  <input
                    type='checkbox'
                    checked={hazards.includes(kind)}
                    disabled={!hazards.includes(kind) && hazards.length === 2}
                    onChange={() =>
                      onChange({
                        hazards: hazards.includes(kind)
                          ? hazards.filter((id) => id !== kind)
                          : [...hazards, kind],
                      })
                    }
                  />
                  {FAMILIES[kind]}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
    </fieldset>
  );
}
