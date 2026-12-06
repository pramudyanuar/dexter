import { type Operate, type PanelAction, panelFace } from './panel-actions';
import type { Panel } from './shared';

export type { Operate } from './panel-actions';

export default function PanelControls({
  panel,
  busy,
  operate,
}: {
  panel: Panel;
  busy: boolean;
  operate: Operate;
}) {
  const { title, rows, rowLabels, commands, status, grid } = panelFace(panel);
  const renderButton = ({
    action,
    index,
    value,
    label,
    name,
    selected,
    disabled,
  }: PanelAction) => (
    <button
      key={[action, index, value].join('-')}
      type='button'
      disabled={disabled}
      aria-pressed={selected}
      onClick={() => operate(action, index, value)}
    >
      {name ?? label}
    </button>
  );
  return (
    <fieldset disabled={busy || panel.solved} className='grid gap-2'>
      <legend>{title}</legend>
      {panel.tactile && <p>{panel.tactile}</p>}
      {grid && (
        <div
          className='grid max-w-sm gap-2 text-center'
          aria-hidden='true'
          style={{
            gridTemplateColumns: 'repeat(' + grid.columns + ', minmax(0, 1fr))',
          }}
        >
          {Array.from({ length: grid.size }, (_, i) => (
            <span key={i}>{grid.position === i ? '●' : '·'}</span>
          ))}
        </div>
      )}
      {rows.map((row, i) => (
        <div className='flex flex-wrap items-center gap-2' key={i}>
          {rowLabels?.[i] && <span>{rowLabels[i]}</span>}
          {row.map(renderButton)}
        </div>
      ))}
      {status && <p role='status'>{status}</p>}
      {commands.length > 0 && (
        <div className='flex flex-wrap gap-2'>{commands.map(renderButton)}</div>
      )}
    </fieldset>
  );
}
