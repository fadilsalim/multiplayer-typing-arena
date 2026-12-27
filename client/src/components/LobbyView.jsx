import { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Crown,
  Eye,
  FileText,
  Loader2,
  Play,
  Users,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext.jsx';
import { formatLanguageLabel } from '../utils/format.js';

export default function LobbyView() {
  const { room, currentPlayer, isHost, toggleReady, setMode, startRace } =
    useArena();

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState(null);

  if (!room) return null;

  const activeRacers = room.players.filter(
    (p) => !p.isSpectator && !p.disconnected
  );
  const nonHostRacers = activeRacers.filter((p) => p.id !== room.hostId);
  const allGuestsReady =
    nonHostRacers.length === 0 || nonHostRacers.every((p) => p.isReady);
  const canStart = isHost && activeRacers.length >= 1 && allGuestsReady;

  const handleCopyInvite = async () => {
    const inviteUrl = `${window.location.origin}/room/${room.code}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(`Copy failed — share this link: ${inviteUrl}`);
    }
  };

  const handleModeChange = async (nextMode) => {
    if (!isHost || room.mode === nextMode) return;
    setError('');
    setBusyAction('mode');
    const res = await setMode(nextMode);
    setBusyAction(null);
    if (!res.ok) setError(res.error || 'Failed to switch mode.');
  };

  const handleToggleReady = async () => {
    setError('');
    setBusyAction('ready');
    const res = await toggleReady();
    setBusyAction(null);
    if (!res.ok) setError(res.error || 'Failed to toggle ready status.');
  };

  const handleStart = async () => {
    setError('');
    setBusyAction('start');
    const res = await startRace();
    setBusyAction(null);
    if (!res.ok) setError(res.error || 'Could not start race.');
  };

  return (
    <div className="space-y-6">
      {/* Room Code & Mode Controls */}
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/75 p-6 shadow-xl backdrop-blur-xl lg:col-span-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Shareable Room Code
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              <span className="font-mono text-4xl font-extrabold tracking-[0.22em] text-white sm:text-5xl">
                {room.code}
              </span>
              <button
                type="button"
                onClick={handleCopyInvite}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                  copied
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-indigo-500/50 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy Invite Link
                  </>
                )}
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Send the invite link to friends — anyone joining after the race
              starts enters live as a spectator and joins automatically on
              rematch.
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-900/75 p-6 shadow-xl backdrop-blur-xl lg:col-span-2">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Race Mode
              </p>
              {!isHost && (
                <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-400">
                  Host controlled
                </span>
              )}
            </div>

            {isHost ? (
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-1.5">
                <button
                  type="button"
                  disabled={busyAction === 'mode'}
                  onClick={() => handleModeChange('english')}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                    room.mode === 'english'
                      ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/25'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  English
                </button>
                <button
                  type="button"
                  disabled={busyAction === 'mode'}
                  onClick={() => handleModeChange('code')}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                    room.mode === 'code'
                      ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/25'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Code2 className="h-4 w-4" />
                  Code
                </button>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3">
                {room.mode === 'code' ? (
                  <Code2 className="h-5 w-5 text-indigo-400" />
                ) : (
                  <FileText className="h-5 w-5 text-emerald-400" />
                )}
                <span className="text-sm font-semibold text-white">
                  {room.mode === 'code' ? 'Code Mode' : 'English Mode'}
                </span>
              </div>
            )}
          </div>

          {room.passage && (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2 text-xs">
              <span className="truncate font-medium text-slate-300">
                Up next: {room.passage.title}
              </span>
              <span className="ml-2 shrink-0 rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300">
                {formatLanguageLabel(room.passage.language)}
              </span>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-300">
          {error}
        </div>
      )}

      {/* Player Roster */}
      <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-6 shadow-xl backdrop-blur-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-semibold text-white">
              Players in Lobby ({room.players.length})
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            {activeRacers.length === 1
              ? 'Solo test ready or invite friends'
              : `${nonHostRacers.filter((p) => p.isReady).length}/${nonHostRacers.length} guests ready`}
          </span>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2">
          {room.players.map((player) => {
            const isPlayerHost = player.id === room.hostId;
            const isMe = player.id === currentPlayer?.id;

            return (
              <li
                key={player.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/10"
                    style={{ backgroundColor: player.color }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-white">
                        {player.name}
                      </span>
                      {isMe && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                          You
                        </span>
                      )}
                      {isPlayerHost && (
                        <span
                          title="Host"
                          className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
                        >
                          <Crown className="h-2.5 w-2.5" />
                          Host
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-slate-500">
                      {player.color}
                    </p>
                  </div>
                </div>

                {player.isSpectator ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-xs font-semibold text-violet-300">
                    <Eye className="h-3 w-3" />
                    Spectator
                  </span>
                ) : isPlayerHost ? (
                  <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-semibold text-indigo-300">
                    {player.isReady ? 'Ready' : 'Host'}
                  </span>
                ) : player.isReady ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    <Check className="h-3 w-3" />
                    Ready
                  </span>
                ) : (
                  <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-semibold text-slate-400">
                    Not Ready
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        {/* Lobby Action Bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-5">
          <div className="text-xs text-slate-400">
            {isHost
              ? canStart
                ? activeRacers.length === 1
                  ? 'You can start solo right away or wait for more racers.'
                  : 'All players are ready — launch the countdown!'
                : 'Waiting for all guests to click Ready before starting.'
              : currentPlayer?.isReady
                ? 'You are ready! Waiting for the host to start the race.'
                : 'Click Ready when you are set to race.'}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {currentPlayer && !currentPlayer.isSpectator && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleToggleReady}
                className={`inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                  currentPlayer.isReady
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                }`}
              >
                {busyAction === 'ready' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {currentPlayer.isReady ? 'Unready' : 'Ready'}
              </button>
            )}

            {isHost && (
              <button
                type="button"
                disabled={!canStart || busyAction !== null}
                onClick={handleStart}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busyAction === 'start' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
                Start Race
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
