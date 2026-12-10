import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';

import { advanceEmote, gestureWeight, handPose } from '../gestures';
import { EMOTES, type Signal } from '../shared';
import WorkshopStage from '../WorkshopStage';
import { WorkshopBook, WorkshopSignals } from '../WorkshopTools';

jest.mock('../WorkshopViewport', () => ({
  __esModule: true,
  default: () => <canvas aria-label='First-person view' tabIndex={0} />,
}));

it('commits the selected V8 gesture on E release and cancels with no selection', () => {
  const send = jest.fn();
  render(
    <WorkshopStage
      role='blind'
      active={0}
      labels={[]}
      layout={[]}
      bookOpen={false}
      setBookOpen={jest.fn()}
      focus={jest.fn()}
      operate={jest.fn()}
      channels={[{ label: 'Emotes', signs: ['Point', '1'], send }]}
      signals={[]}
      reduced
      phase='playing'
      talking={false}
      onUnavailable={jest.fn()}
    />,
  );
  const canvas = screen.getByLabelText('First-person view');
  fireEvent.keyDown(canvas, { key: 'e' });
  fireEvent.keyUp(canvas, { key: 'e' });
  expect(send).not.toHaveBeenCalled();
  fireEvent.keyDown(canvas, { key: 'e' });
  fireEvent.click(screen.getByRole('button', { name: 'Point' }));
  expect(send).not.toHaveBeenCalled();
  fireEvent.keyUp(canvas, { key: 'e' });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith('Point');
});

it('supports Manual shortcuts on the canvas and leaves the panel selector alone', () => {
  function Scene() {
    const [active, setActive] = React.useState(0);
    const [bookOpen, setBookOpen] = React.useState(false);
    return (
      <WorkshopStage
        role='mute'
        active={active}
        labels={['Panel 1', 'Panel 2']}
        layout={[]}
        rules={[`Instruction ${active + 1}`]}
        bookOpen={bookOpen}
        setBookOpen={setBookOpen}
        focus={setActive}
        operate={jest.fn()}
        channels={[
          { label: 'Gestures to Eyes', signs: ['Point'], send: jest.fn() },
        ]}
        signals={[]}
        reduced
        phase='playing'
        talking={false}
        onUnavailable={jest.fn()}
      />
    );
  }

  render(<Scene />);
  const canvas = screen.getByLabelText('First-person view');
  fireEvent.keyDown(canvas, { key: 'f' });
  expect(
    screen.getByRole('combobox', { name: 'Go to rulebook section' }),
  ).toHaveValue('0');
  fireEvent.keyDown(canvas, { key: 'd' });
  const picker = screen.getByRole('combobox', {
    name: 'Go to rulebook section',
  });
  expect(picker).toHaveValue('1');
  fireEvent.keyDown(picker, { key: 'a' });
  expect(picker).toHaveValue('1');
  fireEvent.keyDown(canvas, { key: 'a' });
  expect(picker).toHaveValue('0');
  fireEvent.keyDown(canvas, { key: 'f' });
  expect(screen.queryByRole('combobox')).toBeNull();
  const wheel = screen.getByRole('button', { name: 'Gestures' });
  fireEvent.keyDown(canvas, { key: 'g' });
  expect(wheel).toHaveAttribute('aria-expanded', 'true');
  fireEvent.keyDown(canvas, { key: 'Escape' });
  expect(wheel).toHaveAttribute('aria-expanded', 'false');
});

it('keeps rules hidden until the book opens and turns pages from the keyboard', () => {
  function Book() {
    const [open, setOpen] = React.useState(false);
    const [active, setActive] = React.useState(0);
    return (
      <WorkshopBook
        active={active}
        titles={['Panel 1', 'Panel 2']}
        rules={[`Sun rule ${active + 1}`, `Moon rule ${active + 1}`]}
        open={open}
        setOpen={setOpen}
        turnTo={setActive}
      />
    );
  }
  render(<Book />);
  const trigger = screen.getByRole('button', { name: 'Open rulebook' });
  expect(screen.queryByRole('heading', { name: 'Panel 1' })).toBeNull();
  fireEvent.click(trigger);
  expect(screen.getByRole('heading', { name: 'Panel 1' })).toBeVisible();
  const next = screen.getByRole('button', { name: 'Next page' });
  fireEvent.keyDown(next, { key: 'ArrowRight' });
  expect(screen.getByRole('status')).toHaveTextContent('Page 2 / 2');
  expect(screen.getByRole('heading', { name: 'Panel 2' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'Panel 1' })).toBeNull();
  expect(screen.getByRole('article')).toHaveTextContent(
    'When the panel shows Sun: Sun rule 2 When the panel shows Moon: Moon rule 2',
  );
  fireEvent.keyDown(next, { key: 'Escape' });
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole('heading', { name: 'Panel 2' })).toBeNull();
});

it('exposes only available gestures and confirms the most recent send', () => {
  const send = jest.fn();
  const picker = (last?: string) => (
    <WorkshopSignals
      title='Send a gesture'
      signs={['Yes', 'Right', '12']}
      last={last}
      send={send}
    />
  );
  const { rerender } = render(picker());
  fireEvent.click(screen.getByRole('button', { name: 'Send a gesture' }));
  expect(screen.queryByRole('button', { name: 'No' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Direction' }));
  fireEvent.click(screen.getByRole('button', { name: 'Right' }));
  expect(send).toHaveBeenCalledWith('Right');
  rerender(picker('Right'));
  expect(screen.getByRole('button', { name: 'Right' })).toHaveAttribute(
    'data-selected',
    'true',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Number' }));
  expect(screen.getByRole('button', { name: '12' })).toBeVisible();
});

it('distinguishes gesture shapes and holds a readable reduced-motion pose', () => {
  expect(handPose('Rotate left').kind).toBe('left');
  expect(handPose('Confirm').kind).toBe('thumbs-up');
  expect(handPose('12')).toEqual({ kind: 'count', count: 12 });
  expect(gestureWeight(0, false)).toBe(0);
  expect(gestureWeight(0.08, false)).toBeCloseTo(0.5);
  expect(gestureWeight(0.5, false)).toBe(1);
  expect(gestureWeight(0.92, false)).toBeCloseTo(0.5);
  expect(gestureWeight(0.01, true)).toBe(1);
  expect(gestureWeight(1, true)).toBe(0);
});

it.each(EMOTES)(
  'keeps %s visible until the player lowers their hands',
  (sign) => {
    const signal: Signal = {
      seq: 1,
      from: 'mute',
      to: 'deaf',
      sign,
      module: 0,
      startedAt: 1000,
    };
    const raising = advanceEmote(undefined, signal, 0.14, false);
    expect(raising?.weight).toBeCloseTo(0.5);
    const held = advanceEmote(raising, signal, 10, false);
    expect(held).toMatchObject({ age: 10, weight: 1 });
    const changed = advanceEmote(
      held,
      { ...signal, seq: 2, sign: 'Repeat' },
      0.016,
      false,
    );
    expect(changed).toMatchObject({
      signal: { sign: 'Repeat' },
      age: 0,
      weight: 1,
    });
    const lowering = advanceEmote(changed, undefined, 0.12, false);
    expect(lowering?.weight).toBeCloseTo(0.5);
    expect(advanceEmote(lowering, undefined, 0.13, false)).toBeUndefined();
    expect(advanceEmote(undefined, signal, 0, true)?.weight).toBe(1);
    expect(advanceEmote(held, undefined, 0, true)).toBeUndefined();
  },
);

it('lets the sender lower a pose without translating a teammate pose', () => {
  const lowerEmote = jest.fn();
  const remote: Signal = {
    seq: 1,
    from: 'mute',
    to: 'deaf',
    sign: 'Repeat',
    module: 0,
    startedAt: 1000,
  };
  render(
    <WorkshopStage
      role='deaf'
      active={0}
      labels={[]}
      layout={[]}
      bookOpen={false}
      setBookOpen={jest.fn()}
      focus={jest.fn()}
      operate={jest.fn()}
      channels={[{ label: 'Emotes', signs: EMOTES, send: jest.fn() }]}
      lowerEmote={lowerEmote}
      signals={[remote]}
      reduced
      phase='playing'
      talking={false}
      onUnavailable={jest.fn()}
    />,
  );
  expect(screen.queryByText('Repeat')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Recent gestures' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Lower hands' }));
  expect(lowerEmote).toHaveBeenCalledTimes(1);
});
