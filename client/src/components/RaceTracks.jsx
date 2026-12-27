import { CheckCircle2, Crown, WifiOff } from 'lucide-react';
import { formatTimeMs } from '../utils/format.js';

export default function RaceTracks({ players, hostId, myId }) {
  const racers = players.filter((p) => !p.isSpectator);

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-5 shadow-xl backdrop-blur-xl">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Live Race Tracks
        </h2>
        <span className="text-xs text-slate-500">
          {racers.filter((r) => r.finished).length}/{racers.length} finished
        </span>
      </div>

      <div className="space-y-3">
        {racers.map((player) => {
          const isMe = player.id === myId;
          const isHost = player.id === hostId;
          const pct = Math.min(100, Math.max(0, Number(player.progress) || 0));

          return (
            <div
              key={player.id}
              className={`rounded-xl border border-slate-800/80 bg-slate-950/60 px-4 py-3 transition ${
                player.disconnected ? 'opacity-55' : ''
              }`}
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/15"
                    style={{ backgroundColor: player.color }}
                  />
                  <span className="truncate text-sm font-semibold text-white">
                    {player.name}
                  </span>
                  {isMe && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                      You
                    </span>
                  )}
                  {isHost && (
                    <Crown
                      className="h-3.5 w-3.5 shrink-0 text-amber-400"
                      title="Host"
                    />
                  )}
                  {player.disconnected && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                      <WifiOff className="h-2.5 w-2.5" />
                      Disconnected
                    </span>
                  )}
                  {player.finished && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      #{player.rank} · {formatTimeMs(player.finishTimeMs)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 font-mono text-xs">
                  <span className="text-slate-300">
                    <strong className="text-white">{Math.round(pct)}%</strong>
                  </span>
                  <span className="text-indigo-300">
                    <strong>{Math.round(Number(player.wpm) || 0)}</strong> WPM
                  </span>
                  <span className="text-emerald-300">
                    <strong>{Math.round(Number(player.accuracy) || 100)}%</strong>{' '}
                    acc
                  </span>
                </div>
              </div>

              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full transition-[width] duration-150 ease-out"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: player.color,
                    boxShadow: player.disconnected
                      ? 'none'
                      : `0 0 12px ${player.color}66`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
