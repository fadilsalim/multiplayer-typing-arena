import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowRight,
  Code2,
  Eye,
  FileText,
  Gauge,
  Loader2,
  Plus,
  Users,
  Zap,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext.jsx';
import { normalizeCode } from '../utils/format.js';

export default function HomePage() {
  const navigate = useNavigate();
  const { playerName, setPlayerName, createRoom, joinRoom, connectionStatus } =
    useArena();

  const [mode, setMode] = useState('english');
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState(null); // 'create' | 'join' | null

  const trimmedName = playerName.trim();
  const isConnected = connectionStatus === 'connected';

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');

    if (!trimmedName) {
      setError('Please enter a display name first.');
      return;
    }

    setBusyAction('create');
    const res = await createRoom({ playerName: trimmedName, mode });
    setBusyAction(null);

    if (!res.ok) {
      setError(res.error || 'Could not create room.');
      return;
    }

    navigate(`/room/${res.roomCode}`);
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');

    if (!trimmedName) {
      setError('Please enter a display name first.');
      return;
    }

    const code = normalizeCode(roomCode);
    if (code.length !== 6) {
      setError('Enter a valid 6-character room code.');
      return;
    }

    setBusyAction('join');
    const res = await joinRoom({ roomCode: code, playerName: trimmedName });
    setBusyAction(null);

    if (!res.ok) {
      setError(res.error || 'Could not join room.');
      return;
    }

    navigate(`/room/${res.roomCode}`);
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-16">
      <div className="mb-10 text-center">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-300">
          <Zap className="h-3.5 w-3.5" />
          <span>Synced Races · Live Ghost Cursors · Code Mode</span>
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
          Race friends at the{' '}
          <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400 bg-clip-text text-transparent">
            speed of thought
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
          Create an instant private lobby, share the 6-character room code, and
          battle head-to-head on English passages or real JavaScript, Python,
          and C++ snippets.
        </p>
      </div>

      <section className="w-full max-w-2xl rounded-2xl border border-slate-800/90 bg-slate-900/75 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-8">
        <div className="mb-6">
          <label
            htmlFor="display-name"
            className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            Display Name
          </label>
          <input
            id="display-name"
            type="text"
            maxLength={24}
            autoFocus
            placeholder="e.g. KeyboardNinja"
            value={playerName}
            onChange={(e) => {
              setPlayerName(e.target.value);
              if (error) setError('');
            }}
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-base font-medium text-white placeholder-slate-500 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-300">
            {error}
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          {/* Create Room */}
          <form
            onSubmit={handleCreate}
            className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/50 p-5"
          >
            <div>
              <h2 className="text-base font-semibold text-white">Create a Room</h2>
              <p className="mt-1 text-xs text-slate-400">
                Host a fresh lobby and pick your race mode.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => setMode('english')}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                    mode === 'english'
                      ? 'bg-indigo-500 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setMode('code')}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition ${
                    mode === 'code'
                      ? 'bg-indigo-500 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Code
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busyAction !== null || !isConnected}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyAction === 'create' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating…
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Create Room
                </>
              )}
            </button>
          </form>

          {/* Join Room */}
          <form
            onSubmit={handleJoin}
            className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/50 p-5"
          >
            <div>
              <h2 className="text-base font-semibold text-white">Join with Code</h2>
              <p className="mt-1 text-xs text-slate-400">
                Enter a 6-character code. Mid-race joins spectate live.
              </p>

              <input
                type="text"
                inputMode="text"
                maxLength={6}
                placeholder="ABC123"
                value={roomCode}
                onChange={(e) => {
                  setRoomCode(normalizeCode(e.target.value));
                  if (error) setError('');
                }}
                className="mt-4 w-full rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2.5 text-center font-mono text-lg font-bold tracking-[0.28em] text-white uppercase placeholder-slate-600 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            <button
              type="submit"
              disabled={busyAction !== null || !isConnected}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyAction === 'join' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Joining…
                </>
              ) : (
                <>
                  Join Room
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </section>

      <div className="mt-10 grid w-full max-w-2xl grid-cols-1 gap-4 text-xs text-slate-400 sm:grid-cols-3">
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-800/70 bg-slate-900/40 px-4 py-3">
          <Users className="h-4 w-4 shrink-0 text-indigo-400" />
          <span>Distinct live ghost cursors for every racer</span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-800/70 bg-slate-900/40 px-4 py-3">
          <Gauge className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Server-authoritative finish times & WPM</span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-800/70 bg-slate-900/40 px-4 py-3">
          <Eye className="h-4 w-4 shrink-0 text-violet-400" />
          <span>Seamless spectator mode mid-race</span>
        </div>
      </div>
    </main>
  );
}
