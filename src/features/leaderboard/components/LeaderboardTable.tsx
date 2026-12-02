import { LeaderboardEntry, scoreUnit } from '@/features/leaderboard/types';

export default function LeaderboardTable({
  game,
  entries,
  showMeta = true,
  showVerification = false,
}: {
  game: string;
  entries: LeaderboardEntry[];
  showMeta?: boolean;
  showVerification?: boolean;
}) {
  const unit = scoreUnit(game);
  return (
    <table className='w-full text-left text-sm'>
      <thead className='border-b-2 border-line-strong bg-surface text-xs font-extrabold text-ink'>
        <tr>
          <th className='w-16 px-4 py-2.5'>Rank</th>
          <th className='px-4 py-2.5'>Pemain</th>
          {showMeta && <th className='px-4 py-2.5'>Catatan</th>}
          <th className='px-4 py-2.5 text-right capitalize'>{unit}</th>
        </tr>
      </thead>
      <tbody className='divide-y divide-line'>
        {entries.map((entry, idx) => (
          <tr key={entry.id} className='hover:bg-[#FFD666]/25'>
            <td className='px-4 py-2.5 font-mono text-xs'>
              {idx === 0 ? (
                <span className='inline-block rounded-md border border-[#3B281B] bg-[#FFD666] px-1.5 py-0.5 font-black text-[#3B281B]'>
                  #1
                </span>
              ) : idx === 1 ? (
                <span className='inline-block rounded-md border border-line-strong bg-surface px-1.5 py-0.5 font-bold text-ink'>
                  #2
                </span>
              ) : idx === 2 ? (
                <span className='inline-block rounded-md border border-[#3B281B] bg-[#FF8A61] px-1.5 py-0.5 font-bold text-[#3B281B]'>
                  #3
                </span>
              ) : (
                <span className='font-semibold text-mute'>#{idx + 1}</span>
              )}
            </td>
            <td className='px-4 py-2.5 font-medium text-ink'>
              {entry.name}
              {game === '2048' && entry.usedUndo && (
                <span className='ml-2 inline-block rounded-full border border-line-strong px-2 py-0.5 text-xs font-normal text-mute'>
                  Undo
                </span>
              )}
              {showVerification && !entry.verified && (
                <span className='block text-xs font-normal text-mute'>
                  Skor lama · belum diverifikasi
                </span>
              )}
            </td>
            {showMeta && (
              <td className='px-4 py-2.5 text-xs text-[var(--mute)]'>
                {entry.meta ?? '-'}
              </td>
            )}
            <td className='px-4 py-2.5 text-right font-mono font-semibold text-accent'>
              {entry.score.toLocaleString('id-ID')}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
