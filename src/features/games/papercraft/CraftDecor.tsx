import * as React from 'react';

const BUNTING_COLORS = [
  '#D94B4B',
  '#FFD666',
  '#2BAA92',
  '#FF8A61',
  '#8B5CCB',
  '#8CBF5A',
];

/** Handcrafted triangular paper bunting garland for arcade headers and banners. */
export function CraftBunting({
  className = '',
  count = 14,
}: {
  className?: string;
  count?: number;
}) {
  const width = count * 40;
  return (
    <svg
      viewBox={`0 0 ${width} 36`}
      preserveAspectRatio='none'
      aria-hidden='true'
      className={`pointer-events-none block w-full select-none ${className}`}
    >
      <path
        d={`M0 4 Q ${width / 2} 18 ${width} 4`}
        fill='none'
        stroke='#8B6A4A'
        strokeWidth='2.2'
      />
      {Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count;
        const cx = t * width;
        const cy = 4 + 4 * t * (1 - t) * 7;
        const tilt = (i % 2 === 0 ? -1 : 1) * 3;
        const fill = BUNTING_COLORS[i % BUNTING_COLORS.length];
        return (
          <g key={i} transform={`translate(${cx} ${cy}) rotate(${tilt})`}>
            <polygon points='-12,2 14,2 2,26' fill='rgba(59, 40, 27, 0.16)' />
            <polygon
              points='-13,0 13,0 0,24'
              fill={fill}
              stroke='#3B281B'
              strokeWidth='1.3'
              strokeLinejoin='round'
            />
            <line
              x1='-8'
              y1='4'
              x2='8'
              y2='4'
              stroke='rgba(255,248,234,0.45)'
              strokeWidth='1.2'
              strokeDasharray='2 2'
            />
          </g>
        );
      })}
    </svg>
  );
}

export type TapeTone =
  'yellow' | 'teal' | 'coral' | 'purple' | 'green' | 'brown';

const TAPE_CLASS: Record<TapeTone, string> = {
  yellow: 'paper-tape-yellow',
  teal: 'paper-tape-teal',
  coral: 'paper-tape-coral',
  purple: 'paper-tape-purple',
  green: 'paper-tape-green',
  brown: 'paper-tape-brown',
};

/** Washi/masking-tape section banner echoing the Papercraft Style Guide headers. */
export function CraftTape({
  children,
  tone = 'yellow',
  className = '',
}: {
  children: React.ReactNode;
  tone?: TapeTone;
  className?: string;
}) {
  return (
    <span className={`paper-tape ${TAPE_CLASS[tone]} ${className}`}>
      {children}
    </span>
  );
}

/** Custom paper-cut SVG icons (chunky folded silhouettes instead of thin stock strokes). */
export function CraftIcon({
  name,
  className = 'size-4',
}: {
  name:
    | 'crown'
    | 'gamepad'
    | 'users'
    | 'search'
    | 'arrow'
    | 'trophy'
    | 'star'
    | 'pinwheel'
    | 'sun'
    | 'moon';
  className?: string;
}) {
  switch (name) {
    case 'crown':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <path
            d='M3 18L5 7l5 4 2-6 2 6 5-4 2 11z'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='2'
            strokeLinejoin='round'
          />
          <rect
            x='4'
            y='18'
            width='16'
            height='3'
            rx='1'
            fill='#FF8A61'
            stroke='#3B281B'
            strokeWidth='1.8'
          />
        </svg>
      );
    case 'gamepad':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <rect
            x='2.5'
            y='6.5'
            width='19'
            height='12'
            rx='5'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='2'
          />
          <path
            d='M7.5 10v5M5 12.5h5'
            stroke='#3B281B'
            strokeWidth='2.2'
            strokeLinecap='round'
          />
          <circle cx='15.5' cy='11' r='1.5' fill='#D94B4B' />
          <circle cx='18' cy='13.5' r='1.5' fill='#2BAA92' />
        </svg>
      );
    case 'users':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <rect
            x='4'
            y='4'
            width='8'
            height='7'
            rx='2'
            fill='#FF8A61'
            stroke='#3B281B'
            strokeWidth='1.8'
          />
          <path
            d='M2.5 20c0-3.5 2.5-5.5 5.5-5.5s5.5 2 5.5 5.5'
            fill='#2BAA92'
            stroke='#3B281B'
            strokeWidth='1.8'
            strokeLinejoin='round'
          />
          <rect
            x='13.5'
            y='6'
            width='6.5'
            height='5.5'
            rx='1.5'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='1.8'
          />
          <path
            d='M13.5 20c.3-2.8 2-4.3 4.3-4.3 2 0 3.7 1.5 3.7 4.3'
            fill='#8B5CCB'
            stroke='#3B281B'
            strokeWidth='1.8'
            strokeLinejoin='round'
          />
        </svg>
      );
    case 'search':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <circle
            cx='10.5'
            cy='10.5'
            r='6.5'
            fill='#FFF8EA'
            stroke='#3B281B'
            strokeWidth='2.2'
          />
          <path
            d='M15.5 15.5L21 21'
            stroke='#8B6A4A'
            strokeWidth='3.2'
            strokeLinecap='round'
          />
          <path
            d='M15.5 15.5L21 21'
            stroke='#3B281B'
            strokeWidth='1.6'
            strokeLinecap='round'
          />
        </svg>
      );
    case 'arrow':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <path
            d='M6 12h11m-4.5-5l5.5 5-5.5 5'
            fill='none'
            stroke='currentColor'
            strokeWidth='2.6'
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </svg>
      );
    case 'trophy':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <path
            d='M6 4h12v5a6 6 0 0 1-12 0V4z'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='2'
            strokeLinejoin='round'
          />
          <path
            d='M6 6H3v2a3 3 0 0 0 3 3M18 6h3v2a3 3 0 0 1-3 3'
            fill='none'
            stroke='#3B281B'
            strokeWidth='2'
          />
          <path
            d='M12 15v4M8 20h8'
            stroke='#8B6A4A'
            strokeWidth='2.5'
            strokeLinecap='round'
          />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <polygon
            points='12,2.5 14.9,8.7 21.7,9.5 16.6,14.2 18,20.9 12,17.5 6,20.9 7.4,14.2 2.3,9.5 9.1,8.7'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='1.8'
            strokeLinejoin='round'
          />
        </svg>
      );
    case 'pinwheel':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <polygon
            points='12,12 12,3 18,8'
            fill='#D94B4B'
            stroke='#3B281B'
            strokeWidth='1.3'
            strokeLinejoin='round'
          />
          <polygon
            points='12,12 21,12 16,18'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='1.3'
            strokeLinejoin='round'
          />
          <polygon
            points='12,12 12,21 6,16'
            fill='#2BAA92'
            stroke='#3B281B'
            strokeWidth='1.3'
            strokeLinejoin='round'
          />
          <polygon
            points='12,12 3,12 8,6'
            fill='#FF8A61'
            stroke='#3B281B'
            strokeWidth='1.3'
            strokeLinejoin='round'
          />
          <circle
            cx='12'
            cy='12'
            r='2'
            fill='#FFF8EA'
            stroke='#3B281B'
            strokeWidth='1.3'
          />
        </svg>
      );
    case 'sun':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <g stroke='#FF8A61' strokeWidth='2.2' strokeLinecap='round'>
            <line x1='12' y1='2.5' x2='12' y2='5' />
            <line x1='12' y1='19' x2='12' y2='21.5' />
            <line x1='2.5' y1='12' x2='5' y2='12' />
            <line x1='19' y1='12' x2='21.5' y2='12' />
            <line x1='5.3' y1='5.3' x2='7.1' y2='7.1' />
            <line x1='16.9' y1='16.9' x2='18.7' y2='18.7' />
            <line x1='18.7' y1='5.3' x2='16.9' y2='7.1' />
            <line x1='7.1' y1='16.9' x2='5.3' y2='18.7' />
          </g>
          <circle
            cx='12'
            cy='12'
            r='5'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='1.8'
          />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox='0 0 24 24' aria-hidden='true' className={className}>
          <path
            d='M15.8 3.6a8.2 8.2 0 1 0 4.6 14.2 7 7 0 0 1-4.6-14.2Z'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='1.8'
            strokeLinejoin='round'
          />
          <polygon
            points='18,5 18.8,7 21,7.3 19.3,8.7 19.8,10.8 18,9.6 16.2,10.8 16.7,8.7 15,7.3 17.2,7'
            fill='#FF8A61'
            stroke='#3B281B'
            strokeWidth='1'
            strokeLinejoin='round'
          />
        </svg>
      );
  }
}

/** Ambient papercraft scenery tucked into the outside corners on wide screens. */
export function CraftDeskScenery({
  contentWidth,
  aboveFooter = false,
}: {
  contentWidth: '2xl' | '3xl' | '4xl' | '5xl' | '6xl' | '7xl';
  aboveFooter?: boolean;
}) {
  const visibility =
    contentWidth === '7xl'
      ? 'min-[100rem]:block'
      : contentWidth === '6xl'
        ? 'min-[90rem]:block'
        : 'xl:block';

  return (
    <div
      aria-hidden='true'
      className={`craft-desk-scenery pointer-events-none absolute inset-x-0 top-0 z-0 hidden select-none ${visibility} ${aboveFooter ? 'bottom-13' : 'bottom-0'}`}
      style={
        {
          '--craft-scenery-content-width': `var(--container-${contentWidth})`,
        } as React.CSSProperties
      }
    />
  );
}
