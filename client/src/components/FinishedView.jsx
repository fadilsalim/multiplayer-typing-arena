import { useState } from 'react';
import {
  Award,
  Loader2,
  LogOut,
  RotateCcw,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext.jsx';
import { formatLanguageLabel, formatTimeMs } from '../utils/format.js';

function RankBadge({ rank, dnf }) {
  if (dnf || rank === null || rank === undefined) {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 font-mono text-xs font-bold text-rose-300">
        DNF
      </span>
    );
  }

  if (rank === 1) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
        <Trophy className="h-3.5 w-3.5" />
        #1
      </span>
    );
  }

  if (rank === 2) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-300/30 bg-slate-300/10 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-200">
        <Award className="h-3.5 w-3.5" />
        #2
      </span>
    );
  }

  if (rank === 3) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/35 bg-orange-400/15 px-2.5 py-0.5 font-mono text-xs font-bold text-orange-300">
        <Award className="h-3.5 w-3.5" />
        #3
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-300">
      #{rank}
    </span>
  );
}

export default function FinishedView({ onLeave }) {
  const { room, socketId, isHost, requestRematch } = useArena();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!room) return null;

  const leaderboard = room.leaderboard || [];
  const spectatorsCount = room.players.filter(
    (p) => p.isSpectator && !p.disconnected
  ).length;
  const winner = leaderboard.find((entry) => entry.rank === 1 && !entry.dnf);

  const handleRematch = async () => {
    setError('');
    setBusy(true);
    const res = await requestRematch();
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Could not start rematch.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-6 text-center shadow-xl backdrop-blur-xl sm:p-8">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/20 to-indigo-500/20 ring-1 ring-amber-400/30">
          <Trophy className="h-7 w-7 text-amber-300" />
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Race Finished!
        </h2>
        {winner ? (
          <p className="mt-2 text-sm text-slate-300">
            Winner:{' '}
            <span className="font-bold text-white">{winner.name}</span> with{' '}
            <span className="font-mono font-semibold text-indigo-300">
              {winner.netWpm ?? winner.wpm} Net WPM
            </span>{' '}
            in{' '}
            <span className="font-mono font-semibold text-emerald-300">
              {formatTimeMs(winner.finishTimeMs)}
            </span>
          </p>
        ) : (
          <p className="mt-2 text-sm text-slate-400">
            No racers completed the passage.
          </p>
        )}

        {room.passage && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1 text-xs text-slate-400">
            <span>{room.passage.title}</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-indigo-300">
              {formatLanguageLabel(room.passage.language)}
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-xl backdrop-blur-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3.5">Rank</th>
                <th className="px-5 py-3.5">Player</th>
                <th className="px-5 py-3.5 text-right">Raw WPM</th>
                <th className="px-5 py-3.5 text-right">Accuracy</th>
                <th className="px-5 py-3.5 text-right">Net WPM</th>
                <th className="px-5 py-3.5 text-right">Official Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {leaderboard.map((entry) => {
                const isMe = entry.playerId === socketId;
                return (
                  <tr
                    key={entry.playerId}
                    className={`transition ${
                      isMe
                        ? 'bg-indigo-500/10 hover:bg-indigo-500/15'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="px-5 py-4">
                      <RankBadge rank={entry.rank} dnf={entry.dnf} />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/15"
                          style={{ backgroundColor: entry.color }}
                        />
                        <span className="font-semibold text-white">
                          {entry.name}
                        </span>
                        {isMe && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                            You
                          </span>
                        )}
                        {entry.disconnected && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                            <WifiOff className="h-2.5 w-2.5" />
                            Left
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right font-mono font-medium text-slate-300">
                      {entry.dnf ? '—' : (entry.rawWpm ?? entry.wpm)}
                    </td>
                    <td className="px-5 py-4 text-right font-mono font-semibold text-emerald-300">
                      {entry.dnf
                        ? '—'
                        : `${Number(entry.accuracy).toFixed(
                            Number.isInteger(entry.accuracy) ? 0 : 1
                          )}%`}
                    </td>
                    <td className="px-5 py-4 text-right font-mono font-semibold text-indigo-300">
                      {entry.dnf ? '—' : (entry.netWpm ?? entry.wpm)}
                    </td>
                    <td className="px-5 py-4 text-right font-mono font-bold text-white">
                      {entry.dnf ? 'DNF' : formatTimeMs(entry.finishTimeMs)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-slate-950/40 px-5 py-4">
          <div className="text-xs text-slate-400">
            {isHost
              ? spectatorsCount > 0
                ? `Starting a rematch will promote ${spectatorsCount} spectator${
                    spectatorsCount === 1 ? '' : 's'
                  } into the next race.`
                : 'Reset back to lobby with a brand-new passage.'
              : 'Waiting for the host to start a rematch…'}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <LogOut className="h-4 w-4" />
              Leave Room
            </button>

            {isHost && (
              <button
                type="button"
                disabled={busy}
                onClick={handleRematch}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-violet-500 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="h-4 w-4" />
                )}
                Rematch
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
