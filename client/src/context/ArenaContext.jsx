import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { socket } from '../socket.js';

const PLAYER_NAME_KEY = 'typing_arena_player_name';
const ACK_TIMEOUT_MS = 10000;

const ArenaContext = createContext(null);

function readStoredName() {
  try {
    return sessionStorage.getItem(PLAYER_NAME_KEY) || '';
  } catch {
    return '';
  }
}

function writeStoredName(name) {
  try {
    if (name) {
      sessionStorage.setItem(PLAYER_NAME_KEY, name);
    } else {
      sessionStorage.removeItem(PLAYER_NAME_KEY);
    }
  } catch {
    // Ignore storage errors (private browsing / quota)
  }
}

export function ArenaProvider({ children }) {
  const [playerName, setPlayerNameState] = useState(readStoredName);
  const [connectionStatus, setConnectionStatus] = useState(
    socket.connected ? 'connected' : 'connecting'
  );
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [socketId, setSocketId] = useState(socket.id || null);
  const [room, setRoom] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [myFinishResult, setMyFinishResult] = useState(null);

  const wakingTimerRef = useRef(null);

  const setPlayerName = useCallback((value) => {
    const next = String(value ?? '').slice(0, 24);
    setPlayerNameState(next);
    writeStoredName(next);
  }, []);

  const clearWakingTimer = useCallback(() => {
    if (wakingTimerRef.current) {
      clearTimeout(wakingTimerRef.current);
      wakingTimerRef.current = null;
    }
  }, []);

  const startWakingTimer = useCallback(() => {
    clearWakingTimer();
    wakingTimerRef.current = setTimeout(() => {
      setIsWakingUp(true);
    }, 2500);
  }, [clearWakingTimer]);

  useEffect(() => {
    if (!socket.connected) {
      startWakingTimer();
    }

    const handleConnect = () => {
      clearWakingTimer();
      setIsWakingUp(false);
      setConnectionStatus('connected');
      setSocketId(socket.id || null);
    };

    const handleDisconnect = () => {
      setConnectionStatus('reconnecting');
      setSocketId(null);
      setRoom(null);
      setCountdown(null);
      setMyFinishResult(null);
      startWakingTimer();
    };

    const handleConnectError = () => {
      setConnectionStatus((prev) =>
        prev === 'connected' ? 'reconnecting' : prev
      );
      startWakingTimer();
    };

    const handleReconnectAttempt = () => {
      setConnectionStatus('reconnecting');
      startWakingTimer();
    };

    const handleRoomState = (nextRoom) => {
      if (!nextRoom) return;
      setRoom(nextRoom);
      if (nextRoom.status === 'countdown' && typeof nextRoom.countdown === 'number') {
        setCountdown(nextRoom.countdown);
      } else if (nextRoom.status !== 'countdown') {
        setCountdown(null);
      }
      if (nextRoom.status === 'lobby') {
        setMyFinishResult(null);
      }
    };

    const handleCountdown = (payload) => {
      if (typeof payload?.count === 'number') {
        setCountdown(payload.count);
      }
    };

    const handleRaceStart = (payload) => {
      if (payload?.room) {
        setRoom(payload.room);
      }
      setCountdown(null);
      setMyFinishResult(null);
    };

    const handleRaceProgress = (payload) => {
      if (!payload?.players) return;
      setRoom((prev) => {
        if (!prev || (payload.roomCode && prev.code !== payload.roomCode)) {
          return prev;
        }
        return { ...prev, players: payload.players };
      });
    };

    const handlePlayerFinished = (payload) => {
      if (!payload?.playerId) return;
      setRoom((prev) => {
        if (!prev || (payload.roomCode && prev.code !== payload.roomCode)) {
          return prev;
        }
        return {
          ...prev,
          players: prev.players.map((p) =>
            p.id === payload.playerId
              ? {
                  ...p,
                  finished: true,
                  progress: 100,
                  finishTimeMs: payload.finishTimeMs,
                  wpm: payload.wpm,
                  accuracy: payload.accuracy,
                  rank: payload.rank,
                }
              : p
          ),
        };
      });
    };

    const handleRaceFinished = (payload) => {
      if (payload?.room) {
        setRoom(payload.room);
      } else if (payload?.leaderboard) {
        setRoom((prev) =>
          prev ? { ...prev, status: 'finished', leaderboard: payload.leaderboard } : prev
        );
      }
      setCountdown(null);
    };

    const handleRematch = (payload) => {
      if (payload?.room) {
        setRoom(payload.room);
      }
      setCountdown(null);
      setMyFinishResult(null);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.on('room:state', handleRoomState);
    socket.on('race:countdown', handleCountdown);
    socket.on('race:start', handleRaceStart);
    socket.on('race:progress', handleRaceProgress);
    socket.on('race:playerFinished', handlePlayerFinished);
    socket.on('race:finished', handleRaceFinished);
    socket.on('room:rematch', handleRematch);

    return () => {
      clearWakingTimer();
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off('room:state', handleRoomState);
      socket.off('race:countdown', handleCountdown);
      socket.off('race:start', handleRaceStart);
      socket.off('race:progress', handleRaceProgress);
      socket.off('race:playerFinished', handlePlayerFinished);
      socket.off('race:finished', handleRaceFinished);
      socket.off('room:rematch', handleRematch);
    };
  }, [clearWakingTimer, startWakingTimer]);

  const emitWithAck = useCallback((event, ...args) => {
    return new Promise((resolve) => {
      if (!socket.connected) {
        resolve({
          ok: false,
          error: 'Still connecting to the server. Please try again in a moment.',
        });
        return;
      }

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({
            ok: false,
            error: 'Server took too long to respond. Please try again.',
          });
        }
      }, ACK_TIMEOUT_MS);

      socket.emit(event, ...args, (response) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(response || { ok: false, error: 'Empty server response' });
        }
      });
    });
  }, []);

  const createRoom = useCallback(
    async ({ playerName: rawName, mode = 'english' }) => {
      const trimmed = String(rawName ?? '').trim();
      setPlayerName(trimmed);
      const res = await emitWithAck('room:create', {
        playerName: trimmed,
        mode,
      });
      if (res.ok && res.room) {
        setRoom(res.room);
        setCountdown(null);
        setMyFinishResult(null);
      }
      return res;
    },
    [emitWithAck, setPlayerName]
  );

  const joinRoom = useCallback(
    async ({ roomCode, playerName: rawName }) => {
      const trimmed = String(rawName ?? '').trim();
      setPlayerName(trimmed);
      const res = await emitWithAck('room:join', {
        roomCode,
        playerName: trimmed,
      });
      if (res.ok && res.room) {
        setRoom(res.room);
        setCountdown(res.room.status === 'countdown' ? res.room.countdown : null);
        setMyFinishResult(null);
      }
      return res;
    },
    [emitWithAck, setPlayerName]
  );

  const leaveRoom = useCallback(async () => {
    if (socket.connected) {
      await emitWithAck('room:leave');
    }
    setRoom(null);
    setCountdown(null);
    setMyFinishResult(null);
  }, [emitWithAck]);

  const toggleReady = useCallback(async () => {
    const res = await emitWithAck('room:toggleReady');
    if (res.ok && res.room) {
      setRoom(res.room);
    }
    return res;
  }, [emitWithAck]);

  const setMode = useCallback(
    async (mode) => {
      const res = await emitWithAck('room:setMode', { mode });
      if (res.ok && res.room) {
        setRoom(res.room);
      }
      return res;
    },
    [emitWithAck]
  );

  const startRace = useCallback(async () => {
    const res = await emitWithAck('room:start');
    if (res.ok && res.room) {
      setRoom(res.room);
    }
    return res;
  }, [emitWithAck]);

  const emitProgress = useCallback((payload) => {
    if (!socket.connected) return;
    socket.emit('race:progress', payload);
  }, []);

  const finishRace = useCallback(
    async ({ accuracy }) => {
      const res = await emitWithAck('race:finish', { accuracy });
      if (res.ok) {
        setMyFinishResult({
          finishTimeMs: res.finishTimeMs,
          wpm: res.wpm,
          accuracy: res.accuracy,
          rank: res.rank,
        });
        if (res.room) {
          setRoom(res.room);
        }
      }
      return res;
    },
    [emitWithAck]
  );

  const requestRematch = useCallback(async () => {
    const res = await emitWithAck('room:rematch');
    if (res.ok && res.room) {
      setRoom(res.room);
      setCountdown(null);
      setMyFinishResult(null);
    }
    return res;
  }, [emitWithAck]);

  const currentPlayer = useMemo(() => {
    if (!room || !socketId) return null;
    return room.players.find((p) => p.id === socketId) || null;
  }, [room, socketId]);

  const isHost = Boolean(room && socketId && room.hostId === socketId);

  const value = useMemo(
    () => ({
      playerName,
      setPlayerName,
      connectionStatus,
      isWakingUp,
      socketId,
      room,
      currentPlayer,
      isHost,
      countdown,
      myFinishResult,
      createRoom,
      joinRoom,
      leaveRoom,
      toggleReady,
      setMode,
      startRace,
      emitProgress,
      finishRace,
      requestRematch,
    }),
    [
      playerName,
      setPlayerName,
      connectionStatus,
      isWakingUp,
      socketId,
      room,
      currentPlayer,
      isHost,
      countdown,
      myFinishResult,
      createRoom,
      joinRoom,
      leaveRoom,
      toggleReady,
      setMode,
      startRace,
      emitProgress,
      finishRace,
      requestRematch,
    ]
  );

  return <ArenaContext.Provider value={value}>{children}</ArenaContext.Provider>;
}

export function useArena() {
  const ctx = useContext(ArenaContext);
  if (!ctx) {
    throw new Error('useArena must be used within an ArenaProvider');
  }
  return ctx;
}
