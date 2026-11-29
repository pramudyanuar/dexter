import type { Panel } from '@/features/games/monkeys-workshop/shared';

export type Operate = (action: string, index?: number, value?: number) => void;

export default function PanelControls({
  panel,
  busy,
  operate,
}: {
  panel: Panel;
  busy: boolean;
  operate: Operate;
}) {
  const { control, size, limit, values, selected, solved } = panel;
  const ids = Array.from({ length: size }, (_, i) => i);
  const locked = busy || solved;
  const relaySliders = control === 'relay' && values.length >= limit;
  if (
    control === 'dials' ||
    control === 'sliders' ||
    control === 'gears' ||
    control === 'rotor' ||
    relaySliders
  ) {
    const detents = relaySliders ? 4 : limit;
    const tracks = relaySliders ? [0, 1] : ids;
    return (
      <fieldset disabled={locked} className='grid gap-2'>
        <legend>
          {control === 'sliders' || relaySliders
            ? 'Set each slider'
            : 'Turn each wheel'}
        </legend>
        {tracks.map((i) => (
          <div className='flex flex-wrap items-center gap-2' key={i}>
            <span className='w-16'>Track {i + 1}</span>
            {Array.from({ length: detents }, (_, v) => (
              <button
                key={v}
                aria-pressed={values[(relaySliders ? limit : 0) + i] === v}
                aria-label={`Track ${i + 1}, detent ${v + 1}`}
                onClick={() => operate('set', i, v)}
              >
                {v + 1}
              </button>
            ))}
          </div>
        ))}
        <button onClick={() => operate('confirm')}>Confirm</button>
      </fieldset>
    );
  }
  if (control === 'maze' || control === 'cursor') {
    return (
      <fieldset disabled={locked}>
        <legend>
          {control === 'maze' ? 'Move the courier' : 'Move the cursor'}
        </legend>
        <p role='status'>
          Row {Math.floor(values[0] / limit) + 1}, column{' '}
          {(values[0] % limit) + 1}
        </p>
        <div
          className='my-2 grid max-w-sm gap-2'
          style={{ gridTemplateColumns: `repeat(${limit}, minmax(0, 1fr))` }}
          aria-hidden='true'
        >
          {ids.map((i) => (
            <span
              key={i}
              className={
                i === values[0]
                  ? 'text-center font-bold text-[#f6c95b]'
                  : 'text-center'
              }
            >
              {i === values[0] ? '●' : '·'}
            </span>
          ))}
        </div>
        <div className='flex flex-wrap gap-2'>
          {['Up', 'Right', 'Down', 'Left'].map((name, i) => (
            <button key={name} onClick={() => operate('move', i)}>
              {name}
            </button>
          ))}
          {control === 'cursor' && (
            <button onClick={() => operate('confirm')}>Confirm</button>
          )}
        </div>
      </fieldset>
    );
  }
  if (control === 'sort') {
    return (
      <fieldset disabled={locked}>
        <legend>Select a token, then place it in a slot</legend>
        <div className='my-2 flex flex-wrap gap-2'>
          {ids.map((i) => (
            <button
              key={i}
              disabled={values[i] >= 0}
              aria-pressed={selected === i}
              onClick={() => operate('select', i)}
            >
              Token {i + 1}
              {values[i] >= 0 ? ` · In slot ${values[i] + 1}` : ''}
            </button>
          ))}
        </div>
        <div className='flex flex-wrap gap-2'>
          {ids.map((i) => (
            <button
              key={i}
              disabled={selected === null || values.includes(i)}
              onClick={() => operate('place', i)}
            >
              Slot {i + 1}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }
  if (control === 'switches' || control === 'balance') {
    return (
      <fieldset disabled={locked}>
        <legend>
          {control === 'balance'
            ? 'Place blocks on the platform'
            : 'Set the switch bank'}
        </legend>
        <div className='my-2 flex flex-wrap gap-2'>
          {ids.map((i) => (
            <button
              key={i}
              aria-pressed={!!values[i]}
              onClick={() => operate('toggle', i)}
            >
              {control === 'balance' ? 'Block' : 'Switch'} {i + 1} ·{' '}
              {values[i] ? 'On' : 'Off'}
            </button>
          ))}
        </div>
        <button onClick={() => operate('confirm')}>Confirm</button>
      </fieldset>
    );
  }

  const confirmation = [
    'digits',
    'rhythm',
    'code',
    'swap',
    'order',
    'path',
  ].includes(control);
  const columns =
    control === 'grid' || control === 'swap'
      ? limit
      : control === 'ribbons'
        ? size
        : 3;
  const instruction =
    control === 'digits'
      ? 'Enter the number'
      : control === 'swap'
        ? 'Select two tiles to swap them'
        : control === 'path'
          ? 'Trace the route through adjacent nodes'
          : control === 'order'
            ? 'Select each token in order'
            : control === 'choice'
              ? 'Choose the missing tile'
              : 'Tap positions in order';
  return (
    <fieldset disabled={locked}>
      <legend>{instruction}</legend>
      <div
        className='my-2 grid max-w-sm gap-2'
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {ids.map((i) => (
          <button
            key={i}
            disabled={control === 'order' && values.includes(i)}
            aria-pressed={control === 'swap' ? selected === i : undefined}
            onClick={() => operate(control === 'swap' ? 'select' : 'tap', i)}
          >
            {control === 'digits'
              ? i
              : control === 'swap'
                ? values[i] + 1
                : i + 1}
          </button>
        ))}
      </div>
      <p role='status'>
        {control === 'digits'
          ? values.join('') || 'No digits entered'
          : control === 'path' ||
              control === 'order' ||
              control === 'rhythm' ||
              control === 'code'
            ? values.map((v) => v + 1).join(' → ') || 'No entries'
            : control === 'swap'
              ? 'Select two positions'
              : control === 'relay'
                ? 'Keypad stage'
                : `${values.length} accepted`}
      </p>
      <div className='mt-2 flex flex-wrap gap-2'>
        {!['relay', 'choice', 'swap'].includes(control) && (
          <button onClick={() => operate('clear')}>Clear</button>
        )}
        {confirmation && (
          <button
            disabled={
              control === 'order'
                ? values.length !== size
                : control === 'path'
                  ? values.length < 2
                  : !values.length
            }
            onClick={() => operate('confirm')}
          >
            Confirm
          </button>
        )}
      </div>
    </fieldset>
  );
}
