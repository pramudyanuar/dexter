import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';

import { gestureWeight, handPose } from '../gestures';
import { WorkshopBook, WorkshopSignals } from '../WorkshopTools';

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
