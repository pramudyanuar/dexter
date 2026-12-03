import dynamic from 'next/dynamic';
import * as React from 'react';

function Unavailable({ onUnavailable }: { onUnavailable: () => void }) {
  React.useEffect(() => onUnavailable(), [onUnavailable]);
  return null;
}

const WorkshopViewport = dynamic(
  () => import('./WorkshopScene').catch(() => ({ default: Unavailable })),
  { ssr: false },
);

export default WorkshopViewport;
