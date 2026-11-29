import type { Input } from './movement';

const axis = (value = 0) => (value > 0.38 ? 1 : value < -0.38 ? -1 : 0);
export const idlePad = {
  x: 0,
  y: 0,
  jump: false,
  back: false,
  alternate: false,
  sprint: false,
  pause: false,
};
export type PadInput = typeof idlePad;

export function getPads() {
  try {
    if (!document.hidden) return navigator.getGamepads?.() ?? [];
  } catch {
    // Embedded browsers may block access to controllers.
  }
  return [];
}

export function readPad(pad?: Gamepad | null): PadInput {
  if (!pad?.connected || pad.mapping !== 'standard') return idlePad;
  const pressed = (index: number) => Boolean(pad.buttons[index]?.pressed);
  const horizontal = Number(pressed(15)) - Number(pressed(14));
  const vertical = Number(pressed(12)) - Number(pressed(13));
  return {
    x: horizontal || axis(pad.axes[0]),
    y: vertical || -axis(pad.axes[1]),
    jump: pressed(0),
    back: pressed(1),
    alternate: pressed(2),
    sprint: pressed(5) || pressed(7),
    pause: pressed(9),
  };
}

export function moveInput(
  left: boolean,
  right: boolean,
  sprint: boolean,
  held: boolean,
  pressed: boolean,
  pad: PadInput,
): Input {
  return {
    direction: (Number(right || pad.x > 0) -
      Number(left || pad.x < 0)) as Input['direction'],
    sprint: sprint || pad.sprint,
    jumpHeld: held || pad.jump,
    jumpPressed: pressed,
  };
}
