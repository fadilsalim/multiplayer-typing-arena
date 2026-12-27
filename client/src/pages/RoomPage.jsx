import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Copy,
  Eye,
  FileText,
  Loader2,
  LogOut,
  RotateCcw,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext.jsx';
import { normalizeCode } from '../utils/format.js';
import LobbyView from '../components/LobbyView.jsx';
import RacingView from '../components/RacingView.jsx';
import CountdownOverlay from '../components/CountdownOverlay.jsx';
import FinishedView from '../components/FinishedView.jsx';

export default function RoomPage() {
  const { code: rawCode } = useParams();
  const navigate = useNavigate();
  const {
    playerName,
    setPlayerName,
    connectionStatus,
    isWakingUp,
    room,
    currentPlayer,
    countdown,
    joinRoom,
    leaveRoom,
  } = useArena();

  const normalizedCode = normalizeCode(rawCode);
  const isInThisRoom = Boolean(room && room.code === normalizedCode);

  const [joinName, setJoinName] = useState(playerName);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [roomInvalid, setRoomInvalid] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const handleDirectJoin = async (e) => {
    e.preventDefault();
    setJoinError('');
    setRoomInvalid(false);

    const trimmed = joinName.trim();
    if (!trimmed) {
      setJoinError('Please enter a display name to join.');
      return;
    }

    if (normalizedCode.length !== 6) {
      setRoomInvalid(true);
      setJoinError(`"${rawCode || ''}" is not a valid 6-character room code.`);
      return;
    }

    setPlayerName(trimmed);
    setJoinBusy(true);
    const res = await joinRoom({
      roomCode: normalizedCode,
      playerName: trimmed,
    });
    setJoinBusy(false);

    if (!res.ok) {
      setJoinError(res.error || 'Unable to join room.');
      if ((res.error || '').toLowerCase().includes('not found')) {
        setRoomInvalid(true);
      }
    }
  };

  const handleLeave = async () => {
    await leaveRoom();
    navigate('/');
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/room/${normalizedCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Invalid code format right in the URL
  if (!isInThisRoom && normalizedCode.length !== 6) {
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-16">
        <div className="w-full rounded-2xl border border-rose-500/30 bg-slate-900/80 p-8 text-center shadow-2xl backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-white">Invalid Room Code</h1>
          <p className="mt-2 text-sm text-slate-400">
            Room codes must be exactly 6 uppercase letters or numbers.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  // Not yet joined this room (direct link / refresh / reconnecting)
  if (!isInThisRoom) {
    if (connectionStatus !== 'connected') {
      return (
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-16">
          <div className="w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center shadow-2xl backdrop-blur-xl">
            <Loader2 className="mx-auto mb-4 h-9 w-9 animate-spin text-indigo-400" />
            <h1 className="text-lg font-bold text-white">
              {isWakingUp
                ? 'Waking up the game server…'
                : 'Connecting to room server…'}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {isWakingUp
                ? 'Free-tier Render servers can take 30–50 seconds to wake from sleep. You will be prompted to join automatically once online.'
                : `Preparing room ${normalizedCode}…`}
            </p>
          </div>
        </main>
      );
    }

    if (roomInvalid) {
      return (
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-16">
          <div className="w-full rounded-2xl border border-rose-500/30 bg-slate-900/80 p-8 text-center shadow-2xl backdrop-blur-xl">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-white">Room Not Found</h1>
            <p className="mt-2 text-sm text-slate-400">
              {joinError ||
                `Room ${normalizedCode} does not exist or has already closed.`}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setRoomInvalid(false);
                  setJoinError('');
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                Try Again
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Home
              </button>
            </div>
          </div>
        </main>
      );
    }

    // Quick Name Prompt for shareable direct links
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16">
        <form
          onSubmit={handleDirectJoin}
          className="w-full rounded-2xl border border-slate-800/90 bg-slate-900/80 p-7 shadow-2xl backdrop-blur-xl"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            Joining Room
          </p>
          <h1 className="mt-1 font-mono text-3xl font-extrabold tracking-[0.22em] text-white">
            {normalizedCode}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Enter your display name to join the lobby. If the race is already
            underway, you will join as a live spectator.
          </p>

          <label
            htmlFor="quick-join-name"
            className="mt-5 mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            Display Name
          </label>
          <input
            id="quick-join-name"
            type="text"
            maxLength={24}
            autoFocus
            placeholder="e.g. TypeRacer"
            value={joinName}
            onChange={(e) => {
              setJoinName(e.target.value);
              if (joinError) setJoinError('');
            }}
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-base font-medium text-white placeholder-slate-500 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />

          {joinError && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300">
              {joinError}
            </div>
          )}

          <button
            type="submit"
            disabled={joinBusy}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-violet-500 disabled:opacity-50"
          >
            {joinBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Joining Room…
              </>
            ) : (
              <>
                Join Room
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-3 w-full rounded-xl py-2 text-xs font-medium text-slate-400 transition hover:text-slate-200"
          >
            ← Back to Home
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
      {/* Compact Room Header Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 px-4 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Room
            </span>
            <span className="font-mono text-sm font-bold tracking-[0.18em] text-white">
              {room.code}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-indigo-500/40 hover:text-white"
          >
            {copiedCode ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                Copied Link
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy Link
              </>
            )}
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/70 px-2.5 py-1 text-xs font-semibold text-indigo-300">
            {room.mode === 'code' ? (
              <Code2 className="h-3.5 w-3.5" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
            {room.mode === 'code' ? 'Code' : 'English'}
          </span>

          {currentPlayer?.isSpectator && (
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/35 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-300">
              <Eye className="h-3 w-3" />
              Spectator
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleLeave}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Leave
        </button>
      </div>

      {/* Phase Views */}
      {room.status === 'lobby' && <LobbyView />}

      {(room.status === 'countdown' || room.status === 'racing') && (
        <>
          <RacingView />
          {room.status === 'countdown' && (
            <CountdownOverlay count={countdown ?? room.countdown ?? 3} />
          )}
        </>
      )}

      {room.status === 'finished' && <FinishedView onLeave={handleLeave} />}
    </main>
  );
}
