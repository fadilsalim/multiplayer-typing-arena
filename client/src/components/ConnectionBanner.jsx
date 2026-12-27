import { Loader2, WifiOff } from 'lucide-react';
import { useArena } from '../context/ArenaContext.jsx';

export default function ConnectionBanner() {
  const { connectionStatus, isWakingUp } = useArena();

  if (connectionStatus === 'connected') {
    return null;
  }

  return (
    <div className="border-b border-amber-500/25 bg-amber-500/10 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-center gap-3 px-4 py-2.5 text-sm text-amber-200">
        {isWakingUp ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-300" />
        ) : (
          <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
        )}
        <p className="text-center font-medium">
          {isWakingUp
            ? 'Waking up the game server… Free-tier cold starts can take up to 30–50 seconds. Hanging tight!'
            : connectionStatus === 'reconnecting'
              ? 'Connection lost — reconnecting to the arena server…'
              : 'Connecting to the arena server…'}
        </p>
      </div>
    </div>
  );
}
