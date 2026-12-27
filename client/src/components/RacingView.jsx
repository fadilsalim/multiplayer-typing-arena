import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Code2,
  CornerDownLeft,
  Eye,
  FileText,
  Keyboard,
} from 'lucide-react';
import { useArena } from '../context/ArenaContext.jsx';
import { formatLanguageLabel, formatTimeMs } from '../utils/format.js';
import RaceTracks from './RaceTracks.jsx';

const PROGRESS_THROTTLE_MS = 120;

export default function RacingView() {
  const {
    room,
    currentPlayer,
    socketId,
    myFinishResult,
    emitProgress,
    finishRace,
  } = useArena();

  const passage = room?.passage;
  const text = passage?.text || '';
  const isCode = room?.mode === 'code';
  const isSpectator = Boolean(currentPlayer?.isSpectator);
  const isRacing = room?.status === 'racing';

  const [typed, setTyped] = useState('');
  const [totalKeystrokes, setTotalKeystrokes] = useState(0);
  const [correctKeystrokes, setCorrectKeystrokes] = useState(0);
  const [finishedLocal, setFinishedLocal] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);

  const typingBoxRef = useRef(null);
  const typedRef = useRef('');
  const totalKeysRef = useRef(0);
  const correctKeysRef = useRef(0);
  const finishedRef = useRef(false);
  const lastEmitRef = useRef(0);
  const pendingProgressRef = useRef(null);
  const throttleTimerRef = useRef(null);
  const localStartRef = useRef(null);

  const clearThrottle = useCallback(() => {
    if (throttleTimerRef.current) {
      clearTimeout(throttleTimerRef.current);
      throttleTimerRef.current = null;
    }
    pendingProgressRef.current = null;
  }, []);

  // Reset typing state whenever a new race passage starts
  useEffect(() => {
    clearThrottle();
    typedRef.current = '';
    totalKeysRef.current = 0;
    correctKeysRef.current = 0;
    finishedRef.current = false;
    lastEmitRef.current = 0;
    localStartRef.current = room?.startTime || null;
    setTyped('');
    setTotalKeystrokes(0);
    setCorrectKeystrokes(0);
    setFinishedLocal(false);
    setElapsedMs(0);
  }, [room?.code, room?.startTime, passage?.id, clearThrottle]);

  // Clear throttle on unmount
  useEffect(() => clearThrottle, [clearThrottle]);

  // Focus typing area automatically when race begins
  useEffect(() => {
    if (isRacing && !isSpectator && !finishedLocal) {
      if (!localStartRef.current) {
        localStartRef.current = room?.startTime || Date.now();
      }
      typingBoxRef.current?.focus({ preventScroll: true });
      setIsFocused(true);
    }
  }, [isRacing, isSpectator, finishedLocal, room?.startTime]);

  // Lightweight live timer for WPM display
  useEffect(() => {
    if (!isRacing || finishedLocal || isSpectator) return undefined;
    const interval = setInterval(() => {
      const origin = room?.startTime || localStartRef.current || Date.now();
      setElapsedMs(Math.max(0, Date.now() - origin));
    }, 250);
    return () => clearInterval(interval);
  }, [isRacing, finishedLocal, isSpectator, room?.startTime]);

  const computeStats = useCallback(
    (nextTyped, nextTotalKeys, nextCorrectKeys) => {
      // Count matching prefix length for live cursor/progress
      let correctChars = 0;
      for (let i = 0; i < nextTyped.length; i += 1) {
        if (nextTyped[i] === text[i]) {
          correctChars += 1;
        }
      }

      const origin = room?.startTime || localStartRef.current || Date.now();
      const elapsedMinutes = Math.max(Date.now() - origin, 1000) / 60000;
      const wpm = Math.max(0, Math.round(correctChars / 5 / elapsedMinutes));

      const accuracy =
        nextTotalKeys > 0
          ? Number(((nextCorrectKeys / nextTotalKeys) * 100).toFixed(2))
          : 100;

      const progress =
        text.length > 0
          ? Number(
              Math.min(100, (nextTyped.length / text.length) * 100).toFixed(2)
            )
          : 0;

      return {
        cursorIndex: nextTyped.length,
        progress,
        wpm,
        accuracy,
      };
    },
    [room?.startTime, text]
  );

  const scheduleProgressEmit = useCallback(
    (payload) => {
      const now = Date.now();
      const elapsedSinceLast = now - lastEmitRef.current;

      if (elapsedSinceLast >= PROGRESS_THROTTLE_MS) {
        if (throttleTimerRef.current) {
          clearTimeout(throttleTimerRef.current);
          throttleTimerRef.current = null;
        }
        pendingProgressRef.current = null;
        lastEmitRef.current = now;
        emitProgress(payload);
        return;
      }

      pendingProgressRef.current = payload;
      if (!throttleTimerRef.current) {
        const waitMs = Math.max(10, PROGRESS_THROTTLE_MS - elapsedSinceLast);
        throttleTimerRef.current = setTimeout(() => {
          throttleTimerRef.current = null;
          if (pendingProgressRef.current && !finishedRef.current) {
            lastEmitRef.current = Date.now();
            emitProgress(pendingProgressRef.current);
            pendingProgressRef.current = null;
          }
        }, waitMs);
      }
    },
    [emitProgress]
  );

  const applyNextTyped = useCallback(
    (nextTyped, addedTotalKeys = 0, addedCorrectKeys = 0) => {
      if (finishedRef.current || !isRacing || isSpectator) return;

      const clamped = nextTyped.slice(0, text.length);
      const nextTotal = totalKeysRef.current + addedTotalKeys;
      const nextCorrect = correctKeysRef.current + addedCorrectKeys;

      typedRef.current = clamped;
      totalKeysRef.current = nextTotal;
      correctKeysRef.current = nextCorrect;

      setTyped(clamped);
      setTotalKeystrokes(nextTotal);
      setCorrectKeystrokes(nextCorrect);

      const stats = computeStats(clamped, nextTotal, nextCorrect);

      // Exact completion -> cancel pending throttle and finish immediately
      if (text.length > 0 && clamped === text) {
        finishedRef.current = true;
        setFinishedLocal(true);
        clearThrottle();
        finishRace({ accuracy: stats.accuracy });
        return;
      }

      scheduleProgressEmit(stats);
    },
    [
      isRacing,
      isSpectator,
      text,
      computeStats,
      clearThrottle,
      finishRace,
      scheduleProgressEmit,
    ]
  );

  const handleKeyDown = useCallback(
    (e) => {
      if (!isRacing || isSpectator || finishedRef.current) return;

      if (e.ctrlKey || e.metaKey || e.altKey) {
        // Allow Ctrl/Cmd+Backspace word deletion
        if ((e.ctrlKey || e.metaKey) && e.key === 'Backspace') {
          e.preventDefault();
          const current = typedRef.current;
          if (current.length === 0) return;
          const trimmed = current.replace(/\s+$/, '');
          const next = trimmed.replace(/\S+$/, '');
          applyNextTyped(next, 0, 0);
        }
        return;
      }

      const current = typedRef.current;
      const pos = current.length;

      if (e.key === 'Backspace') {
        e.preventDefault();
        if (current.length === 0) return;
        applyNextTyped(current.slice(0, -1), 0, 0);
        return;
      }

      if (pos >= text.length) {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
        }
        return;
      }

      // Smooth newline + auto-indentation for Code Mode
      if (e.key === 'Enter') {
        e.preventDefault();
        if (isCode) {
          if (text[pos] === '\n') {
            let autoAdvance = '\n';
            let lookAhead = pos + 1;
            while (lookAhead < text.length && text[lookAhead] === ' ') {
              autoAdvance += ' ';
              lookAhead += 1;
            }
            applyNextTyped(
              current + autoAdvance,
              autoAdvance.length,
              autoAdvance.length
            );
          } else {
            // Still record wrong keystroke so user gets visual feedback
            applyNextTyped(current + '\n', 1, 0);
          }
        }
        return;
      }

      // Smooth Tab handling for Code Mode (matches leading spaces, never blurs)
      if (e.key === 'Tab') {
        e.preventDefault();
        if (isCode) {
          let spacesToInsert = '';
          let lookAhead = pos;
          while (
            lookAhead < text.length &&
            text[lookAhead] === ' ' &&
            spacesToInsert.length < 4
          ) {
            spacesToInsert += ' ';
            lookAhead += 1;
          }
          if (spacesToInsert.length > 0) {
            applyNextTyped(
              current + spacesToInsert,
              spacesToInsert.length,
              spacesToInsert.length
            );
          } else {
            const fallbackSpaces = '  '.slice(0, text.length - pos);
            const matches = text.slice(pos, pos + fallbackSpaces.length) === fallbackSpaces;
            applyNextTyped(
              current + fallbackSpaces,
              fallbackSpaces.length,
              matches ? fallbackSpaces.length : 0
            );
          }
        }
        return;
      }

      // Printable single character
      if (e.key.length === 1) {
        if (e.key === ' ') {
          e.preventDefault();
        }
        const isCorrect = e.key === text[pos];
        applyNextTyped(current + e.key, 1, isCorrect ? 1 : 0);
      }
    },
    [isRacing, isSpectator, isCode, text, applyNextTyped]
  );

  // Build map of ghost cursors grouped by passage index
  const ghostCursorsByIndex = useMemo(() => {
    const map = new Map();
    if (!room) return map;

    for (const player of room.players) {
      if (
        player.id === socketId ||
        player.isSpectator ||
        player.disconnected ||
        player.finished
      ) {
        continue;
      }
      const idx = Math.max(
        0,
        Math.min(text.length, Math.round(Number(player.cursorIndex) || 0))
      );
      if (!map.has(idx)) {
        map.set(idx, []);
      }
      map.get(idx).push(player);
    }

    return map;
  }, [room, socketId, text.length]);

  const hasMismatch = useMemo(() => {
    for (let i = 0; i < typed.length; i += 1) {
      if (typed[i] !== text[i]) return true;
    }
    return false;
  }, [typed, text]);

  const liveStats = useMemo(() => {
    let correctChars = 0;
    for (let i = 0; i < typed.length; i += 1) {
      if (typed[i] === text[i]) correctChars += 1;
    }
    const mins = Math.max(elapsedMs, 1000) / 60000;
    const wpm = Math.max(0, Math.round(correctChars / 5 / mins));
    const accuracy =
      totalKeystrokes > 0
        ? Math.round((correctKeystrokes / totalKeystrokes) * 100)
        : 100;
    const progress =
      text.length > 0 ? Math.round((typed.length / text.length) * 100) : 0;
    return { wpm, accuracy, progress };
  }, [typed, text, elapsedMs, totalKeystrokes, correctKeystrokes]);

  const chars = useMemo(() => Array.from(text), [text]);

  if (!room || !passage) return null;

  const myFinishedStats = myFinishResult || (currentPlayer?.finished ? currentPlayer : null);

  return (
    <div className="space-y-5">
      {/* Spectator Banner */}
      {isSpectator && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/40 bg-violet-500/12 px-5 py-3.5 text-sm text-violet-200 shadow-lg shadow-violet-950/30">
          <div className="flex items-center gap-2.5">
            <Eye className="h-5 w-5 shrink-0 text-violet-300" />
            <div>
              <span className="font-bold text-white">Spectating Live</span>
              <span className="ml-2 text-violet-200/80">
                You joined mid-race. Watch the live tracks and ghost cursors —
                you will automatically join as a racer on rematch!
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-3 py-1 text-xs font-semibold text-violet-200">
            <span className="h-2 w-2 animate-pulse rounded-full bg-violet-400" />
            LIVE
          </span>
        </div>
      )}

      {/* Live Race Tracks */}
      <RaceTracks
        players={room.players}
        hostId={room.hostId}
        myId={socketId}
      />

      {/* Local Finish Banner (while waiting for other players) */}
      {!isSpectator && finishedLocal && myFinishedStats && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
            <div>
              <p className="text-base font-bold text-white">
                Finished! Official Rank #{myFinishedStats.rank}
              </p>
              <p className="text-xs text-emerald-200/80">
                Waiting for remaining racers to finish…
              </p>
            </div>
          </div>
          <div className="flex items-center gap-5 font-mono text-sm">
            <div>
              <span className="block text-[10px] uppercase text-slate-400">
                Time
              </span>
              <strong className="text-emerald-300">
                {formatTimeMs(myFinishedStats.finishTimeMs)}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-slate-400">
                WPM
              </span>
              <strong className="text-indigo-300">
                {myFinishedStats.wpm}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-slate-400">
                Accuracy
              </span>
              <strong className="text-white">
                {Math.round(myFinishedStats.accuracy)}%
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Passage Arena Box */}
      <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/80 shadow-2xl backdrop-blur-xl">
        {/* Passage Meta Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            {isCode ? (
              <Code2 className="h-4 w-4 text-indigo-400" />
            ) : (
              <FileText className="h-4 w-4 text-emerald-400" />
            )}
            <span className="text-sm font-semibold text-white">
              {passage.title}
            </span>
            <span className="rounded-md border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-300">
              {formatLanguageLabel(passage.language)}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            {isCode && !isSpectator && (
              <span className="hidden items-center gap-1 text-slate-400 sm:inline-flex">
                <CornerDownLeft className="h-3.5 w-3.5 text-slate-500" />
                Enter auto-indents · Tab inserts spaces
              </span>
            )}
            {!isSpectator && (
              <div className="flex items-center gap-3 font-mono">
                <span className="text-indigo-300">
                  <strong>{liveStats.wpm}</strong> WPM
                </span>
                <span className="text-emerald-300">
                  <strong>{liveStats.accuracy}%</strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Passage Surface */}
        <div
          ref={typingBoxRef}
          tabIndex={isSpectator || finishedLocal ? -1 : 0}
          role={isSpectator ? 'region' : 'textbox'}
          aria-label={isSpectator ? 'Live race passage' : 'Type the passage here'}
          aria-readonly={isSpectator || finishedLocal}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onClick={() => {
            if (!isSpectator && !finishedLocal) {
              typingBoxRef.current?.focus({ preventScroll: true });
            }
          }}
          className={`relative min-h-[200px] px-6 py-9 outline-none transition sm:px-8 sm:py-10 ${
            isSpectator || finishedLocal
              ? 'cursor-default'
              : 'cursor-text focus:ring-2 focus:ring-inset focus:ring-indigo-500/40'
          }`}
        >
          {/* Click-to-focus overlay when racing and unfocused */}
          {isRacing && !isSpectator && !finishedLocal && !isFocused && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px]">
              <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-400/40 bg-slate-900/95 px-5 py-3 text-sm font-semibold text-white shadow-xl">
                <Keyboard className="h-4 w-4 text-indigo-400" />
                Click here to resume typing
              </div>
            </div>
          )}

          <div
            className={`relative select-none break-words leading-[2.35] ${
              isCode
                ? 'font-mono text-base whitespace-pre-wrap sm:text-lg'
                : 'text-lg tracking-wide whitespace-pre-wrap sm:text-2xl sm:leading-[2.25]'
            }`}
          >
            {chars.map((char, idx) => {
              const isTyped = idx < typed.length;
              const isCorrect = isTyped && typed[idx] === char;
              const isWrong = isTyped && typed[idx] !== char;
              const isMyCursor =
                !isSpectator && !finishedLocal && idx === typed.length;
              const ghosts = ghostCursorsByIndex.get(idx);

              let colorClass = 'text-slate-400/90';
              if (isCorrect) {
                colorClass = 'text-emerald-400';
              } else if (isWrong) {
                colorClass =
                  char === ' '
                    ? 'bg-rose-500/45 text-rose-100 rounded-[2px]'
                    : char === '\n'
                      ? 'bg-rose-500/40 text-rose-200 rounded-[2px]'
                      : 'bg-rose-500/25 text-rose-300 underline decoration-rose-400/80 underline-offset-4';
              }

              return (
                <span key={idx} className={`relative ${colorClass}`}>
                  {/* Ghost Cursors for other players at this index */}
                  {ghosts &&
                    ghosts.map((ghost, gIdx) => (
                      <span
                        key={ghost.id}
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-0.5 -bottom-0.5 left-0 z-10 w-[2px]"
                        style={{ backgroundColor: ghost.color }}
                      >
                        <span
                          className="absolute left-0 whitespace-nowrap rounded px-1 py-0.5 font-sans text-[10px] leading-none font-bold text-slate-950 shadow-sm"
                          style={{
                            backgroundColor: ghost.color,
                            top: `${-16 - gIdx * 15}px`,
                          }}
                        >
                          {ghost.name}
                        </span>
                      </span>
                    ))}

                  {/* Local Player Caret */}
                  {isMyCursor && (
                    <span
                      aria-hidden="true"
                      className="animate-caret-blink pointer-events-none absolute -top-0.5 -bottom-0.5 left-0 z-20 w-[2.5px] rounded-full shadow-[0_0_8px_rgba(255,255,255,0.6)]"
                      style={{
                        backgroundColor: currentPlayer?.color || '#818CF8',
                      }}
                    />
                  )}

                  {char === '\n' ? (
                    <>
                      <span
                        className={`mr-0.5 inline-block text-xs ${
                          isWrong
                            ? 'text-rose-200'
                            : isCorrect
                              ? 'text-emerald-500/70'
                              : 'text-slate-600'
                        }`}
                      >
                        ↵
                      </span>
                      {'\n'}
                    </>
                  ) : (
                    char
                  )}
                </span>
              );
            })}

            {/* Trailing sentinel for cursors at the exact end of the passage */}
            <span className="relative inline-block w-0 align-baseline">
              {(ghostCursorsByIndex.get(text.length) || []).map((ghost, gIdx) => (
                <span
                  key={ghost.id}
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-4 left-0 z-10 h-6 w-[2px]"
                  style={{ backgroundColor: ghost.color }}
                >
                  <span
                    className="absolute left-0 whitespace-nowrap rounded px-1 py-0.5 font-sans text-[10px] leading-none font-bold text-slate-950 shadow-sm"
                    style={{
                      backgroundColor: ghost.color,
                      top: `${-16 - gIdx * 15}px`,
                    }}
                  >
                    {ghost.name}
                  </span>
                </span>
              ))}
              {!isSpectator &&
                !finishedLocal &&
                typed.length === text.length && (
                  <span
                    aria-hidden="true"
                    className="animate-caret-blink pointer-events-none absolute -top-4 left-0 z-20 h-6 w-[2.5px] rounded-full"
                    style={{
                      backgroundColor: currentPlayer?.color || '#818CF8',
                    }}
                  />
                )}
            </span>
          </div>
        </div>

        {/* Footer helper bar */}
        {!isSpectator && !finishedLocal && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-slate-950/50 px-5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              {typed.length === text.length && hasMismatch ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-rose-300">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Fix highlighted typo(s) to finish the race!
                </span>
              ) : hasMismatch ? (
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Typo detected — press Backspace to fix
                </span>
              ) : (
                <span className="text-slate-500">
                  {isRacing
                    ? isCode
                      ? 'Press Enter at ↵ to jump straight past leading indentation.'
                      : 'Keep typing accurately — race finishes automatically on the last character.'
                    : 'Get ready… typing unlocks when the countdown hits 0.'}
                </span>
              )}
            </div>
            <span className="font-mono text-slate-400">
              {typed.length}/{text.length} chars
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
