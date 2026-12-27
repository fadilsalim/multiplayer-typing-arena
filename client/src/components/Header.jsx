import { Keyboard, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useArena } from '../context/ArenaContext.jsx';

export default function Header() {
  const navigate = useNavigate();
  const { connectionStatus, isWakingUp, room, leaveRoom } = useArena();

  const handleBrandClick = async () => {
    if (room) {
      await leaveRoom();
    }
    navigate('/');
  };

  const pillClasses =
    connectionStatus === 'connected'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
      : 'border-amber-500/30 bg-amber-500/10 text-amber-300';

  const statusLabel =
    connectionStatus === 'connected'
      ? 'Connected'
      : isWakingUp
        ? 'Waking server…'
        : connectionStatus === 'reconnecting'
          ? 'Reconnecting…'
          : 'Connecting…';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={handleBrandClick}
          className="group flex items-center gap-2.5 text-left transition hover:opacity-90 focus:outline-none"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/25 ring-1 ring-white/15">
            <Keyboard className="h-5 w-5 text-white" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-white">
              Type<span className="text-indigo-400">Arena</span>
            </span>
            <span className="hidden text-[11px] font-medium text-slate-400 sm:block">
              Real-Time Multiplayer Typing
            </span>
          </div>
        </button>

        <div
          className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${pillClasses}`}
        >
          {connectionStatus === 'connected' ? (
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
          ) : (
            <Loader2 className="h-3 w-3 animate-spin" />
          )}
          <span>{statusLabel}</span>
        </div>
      </div>
    </header>
  );
}
