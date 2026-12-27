export default function CountdownOverlay({ count }) {
  const displayValue = typeof count === 'number' && count > 0 ? count : 3;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/75 backdrop-blur-sm">
      <div className="flex flex-col items-center">
        <span className="mb-4 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-4 py-1 text-xs font-bold uppercase tracking-[0.25em] text-indigo-300">
          Get Ready
        </span>
        <div
          key={displayValue}
          className="animate-countdown-pop flex h-40 w-40 items-center justify-center rounded-full border-2 border-indigo-400/50 bg-slate-900/90 shadow-[0_0_80px_rgba(99,102,241,0.45)]"
        >
          <span className="font-mono text-8xl font-extrabold text-white drop-shadow-[0_0_24px_rgba(129,140,248,0.65)]">
            {displayValue}
          </span>
        </div>
        <p className="mt-6 text-sm font-medium text-slate-300">
          Race starts on synced server clock…
        </p>
      </div>
    </div>
  );
}
