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

/**
 * Ambient handcrafted papercraft diorama scenery tucked cleanly into the left
 * and right margins of wide viewports so the craft desk feels alive edge to edge.
 */
export function CraftDeskScenery({
  ultraWideOnly = false,
}: {
  ultraWideOnly?: boolean;
}) {
  return (
    <div
      aria-hidden='true'
      className={`craft-desk-scenery pointer-events-none fixed inset-0 z-0 hidden overflow-hidden opacity-55 select-none ${
        ultraWideOnly ? 'min-[1680px]:block' : 'xl:block'
      }`}
    >
      {/* Left diorama wing */}
      <svg
        viewBox='0 0 220 900'
        preserveAspectRatio='xMinYMax meet'
        className='absolute bottom-0 left-0 h-full max-h-[54rem] w-44 2xl:w-56'
      >
        {/* Hanging string + cut-paper cloud */}
        <line
          x1='74'
          y1='0'
          x2='74'
          y2='115'
          stroke='#8B6A4A'
          strokeWidth='1.4'
          strokeOpacity='0.45'
        />
        <g transform='translate(74 128)'>
          <path
            d='M-44 12 H44 Q52 12 49 2 Q46 -12 28 -10 Q22 -28 0 -24 Q-20 -26 -24 -8 Q-48 -8 -50 4 Q-50 12 -44 12 Z'
            fill='rgba(59,40,27,0.12)'
            transform='translate(3 5)'
          />
          <path
            d='M-44 12 H44 Q52 12 49 2 Q46 -12 28 -10 Q22 -28 0 -24 Q-20 -26 -24 -8 Q-48 -8 -50 4 Q-50 12 -44 12 Z'
            fill='#FFF8EA'
            stroke='#8B6A4A'
            strokeWidth='1.6'
          />
        </g>

        {/* Top-left corner washi tape */}
        <polygon
          points='-8,210 68,185 74,205 -2,232'
          fill='#FFD666'
          fillOpacity='0.68'
          stroke='#8B6A4A'
          strokeOpacity='0.35'
          strokeWidth='1.2'
        />

        {/* Mid-left origami star hanging on thread */}
        <line
          x1='38'
          y1='215'
          x2='38'
          y2='335'
          stroke='#8B6A4A'
          strokeWidth='1.2'
          strokeOpacity='0.4'
        />
        <polygon
          points='38,318 43,332 58,333 46,342 50,356 38,348 26,356 30,342 18,333 33,332'
          fill='#FF8A61'
          stroke='#3B281B'
          strokeWidth='1.6'
          strokeLinejoin='round'
        />

        {/* Layered bottom-left cut-paper hill, cardboard pine tree & pinwheel */}
        <path
          d='M-10 900 V695 Q68 650 148 730 Q188 770 212 900 Z'
          fill='#A4CF74'
          stroke='#5C8A34'
          strokeWidth='1.6'
        />
        <path
          d='M-10 900 V760 Q58 725 128 795 Q162 830 182 900 Z'
          fill='#8CBF5A'
          stroke='#3B281B'
          strokeWidth='1.6'
        />
        {/* Folded cardboard pine tree */}
        <rect
          x='46'
          y='720'
          width='14'
          height='56'
          fill='#8B6A4A'
          stroke='#3B281B'
          strokeWidth='1.6'
        />
        <polygon
          points='53,618 92,690 14,690'
          fill='#2BAA92'
          stroke='#3B281B'
          strokeWidth='1.8'
          strokeLinejoin='round'
        />
        <polygon
          points='53,654 98,730 8,730'
          fill='#1F7D6B'
          stroke='#3B281B'
          strokeWidth='1.8'
          strokeLinejoin='round'
        />
        {/* Spinning-style paper pinwheel */}
        <rect x='116' y='746' width='4' height='58' fill='#8B6A4A' />
        <g transform='translate(118 746) rotate(-12)'>
          <polygon
            points='0,0 0,-22 14,-12'
            fill='#D94B4B'
            stroke='#3B281B'
            strokeWidth='1.3'
          />
          <polygon
            points='0,0 22,0 12,14'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='1.3'
          />
          <polygon
            points='0,0 0,22 -14,12'
            fill='#2BAA92'
            stroke='#3B281B'
            strokeWidth='1.3'
          />
          <polygon
            points='0,0 -22,0 -12,-14'
            fill='#FF8A61'
            stroke='#3B281B'
            strokeWidth='1.3'
          />
          <circle
            cx='0'
            cy='0'
            r='3.5'
            fill='#FFF8EA'
            stroke='#3B281B'
            strokeWidth='1.3'
          />
        </g>
        {/* Cardboard ground strip */}
        <rect
          x='0'
          y='864'
          width='175'
          height='36'
          fill='#8B6A4A'
          stroke='#3B281B'
          strokeWidth='1.6'
        />
      </svg>

      {/* Right diorama wing */}
      <svg
        viewBox='0 0 220 900'
        preserveAspectRatio='xMaxYMax meet'
        className='absolute right-0 bottom-0 h-full max-h-[54rem] w-44 2xl:w-56'
      >
        {/* Corner bunting ribbon */}
        <path
          d='M70 0 Q145 55 225 32'
          fill='none'
          stroke='#8B6A4A'
          strokeWidth='1.8'
        />
        <polygon
          points='92,16 112,26 98,42'
          fill='#D94B4B'
          stroke='#3B281B'
          strokeWidth='1.3'
        />
        <polygon
          points='126,32 148,38 134,56'
          fill='#FFD666'
          stroke='#3B281B'
          strokeWidth='1.3'
        />
        <polygon
          points='162,40 184,40 174,60'
          fill='#2BAA92'
          stroke='#3B281B'
          strokeWidth='1.3'
        />
        <polygon
          points='196,38 216,34 210,56'
          fill='#8B5CCB'
          stroke='#3B281B'
          strokeWidth='1.3'
        />

        {/* Hanging cut-paper cloud */}
        <line
          x1='148'
          y1='42'
          x2='148'
          y2='165'
          stroke='#8B6A4A'
          strokeWidth='1.4'
          strokeOpacity='0.45'
        />
        <g transform='translate(148 178) scale(0.92)'>
          <path
            d='M-44 12 H44 Q52 12 49 2 Q46 -12 28 -10 Q22 -28 0 -24 Q-20 -26 -24 -8 Q-48 -8 -50 4 Q-50 12 -44 12 Z'
            fill='rgba(59,40,27,0.12)'
            transform='translate(3 5)'
          />
          <path
            d='M-44 12 H44 Q52 12 49 2 Q46 -12 28 -10 Q22 -28 0 -24 Q-20 -26 -24 -8 Q-48 -8 -50 4 Q-50 12 -44 12 Z'
            fill='#FFF8EA'
            stroke='#8B6A4A'
            strokeWidth='1.6'
          />
        </g>

        {/* Layered bottom-right hill & miniature cardboard windmill */}
        <path
          d='M230 900 V680 Q152 640 74 725 Q34 770 10 900 Z'
          fill='#A4CF74'
          stroke='#5C8A34'
          strokeWidth='1.6'
        />
        <path
          d='M230 900 V752 Q165 718 96 792 Q62 830 42 900 Z'
          fill='#8CBF5A'
          stroke='#3B281B'
          strokeWidth='1.6'
        />
        {/* Folded cardboard windmill */}
        <polygon
          points='124,784 136,682 174,682 186,784'
          fill='#EAD5AD'
          stroke='#3B281B'
          strokeWidth='1.8'
        />
        <polygon
          points='128,682 155,644 182,682'
          fill='#D94B4B'
          stroke='#3B281B'
          strokeWidth='1.8'
        />
        <rect
          x='146'
          y='736'
          width='18'
          height='26'
          rx='8'
          fill='#2BAA92'
          stroke='#3B281B'
          strokeWidth='1.5'
        />
        <g transform='translate(155 688) rotate(22)'>
          <polygon
            points='0,0 0,-42 12,-28'
            fill='#FFD666'
            stroke='#3B281B'
            strokeWidth='1.4'
          />
          <polygon
            points='0,0 42,0 28,12'
            fill='#FF8A61'
            stroke='#3B281B'
            strokeWidth='1.4'
          />
          <polygon
            points='0,0 0,42 -12,28'
            fill='#2BAA92'
            stroke='#3B281B'
            strokeWidth='1.4'
          />
          <polygon
            points='0,0 -42,0 -28,-12'
            fill='#D94B4B'
            stroke='#3B281B'
            strokeWidth='1.4'
          />
          <circle
            cx='0'
            cy='0'
            r='5'
            fill='#FFF8EA'
            stroke='#3B281B'
            strokeWidth='1.4'
          />
        </g>
        {/* Cardboard ground strip */}
        <rect
          x='45'
          y='864'
          width='175'
          height='36'
          fill='#8B6A4A'
          stroke='#3B281B'
          strokeWidth='1.6'
        />
      </svg>
    </div>
  );
}
