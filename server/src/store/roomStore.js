import { VALID_MODES, getRandomPassage } from '../data/passages.js';
import { assignPlayerColor } from '../utils/colors.js';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const MAX_PLAYER_NAME_LENGTH = 24;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizePlayerName(rawName) {
  if (typeof rawName !== 'string') {
    return null;
  }
  const trimmed = rawName.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeRoomCode(rawCode) {
  if (typeof rawCode !== 'string') {
    return '';
  }
  return rawCode.trim().toUpperCase();
}

function toFiniteNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function createPlayerRecord({ id, name, color, isSpectator = false }) {
  return {
    id,
    name,
    color,
    isSpectator,
    isReady: false,
    disconnected: false,
    cursorIndex: 0,
    progress: 0,
    wpm: 0,
    rawWpm: 0,
    netWpm: 0,
    accuracy: 100,
    finished: false,
    finishTimeMs: null,
    rank: null,
  };
}

function resetPlayerForRace(player) {
  player.cursorIndex = 0;
  player.progress = 0;
  player.wpm = 0;
  player.rawWpm = 0;
  player.netWpm = 0;
  player.accuracy = 100;
  player.finished = false;
  player.finishTimeMs = null;
  player.rank = null;
}

function serializeRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    mode: room.mode,
    status: room.status,
    passage: room.passage ? { ...room.passage } : null,
    startTime: room.startTime,
    countdown: room.countdown,
    players: Array.from(room.players.values(), (player) => ({ ...player })),
    leaderboard: room.leaderboard.map((entry) => ({ ...entry })),
  };
}

export function createRoomStore() {
  const rooms = new Map();
  const socketToRoom = new Map();

  function generateRoomCode() {
    let code = '';
    do {
      code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
        const index = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[index];
      }
    } while (rooms.has(code));
    return code;
  }

  function clearRoomTimer(room) {
    if (room?.countdownTimer) {
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
    }
  }

  function clearAllTimers() {
    for (const room of rooms.values()) {
      clearRoomTimer(room);
    }
  }

  function getUsedColors(room) {
    return new Set(Array.from(room.players.values(), (player) => player.color));
  }

  function recomputeRanks(room) {
    const finishedRacers = Array.from(room.players.values())
      .filter((p) => !p.isSpectator && p.finished)
      .sort((a, b) => {
        if (b.netWpm !== a.netWpm) {
          return b.netWpm - a.netWpm;
        }
        if (a.finishTimeMs !== b.finishTimeMs) {
          return a.finishTimeMs - b.finishTimeMs;
        }
        return b.accuracy - a.accuracy;
      });

    finishedRacers.forEach((player, index) => {
      player.rank = index + 1;
    });

    return finishedRacers;
  }

  function completeRace(room) {
    clearRoomTimer(room);
    const finishedRacers = recomputeRanks(room);
    const dnfRacers = Array.from(room.players.values())
      .filter((p) => !p.isSpectator && !p.finished)
      .map((player) => {
        player.rank = null;
        return player;
      });

    room.status = 'finished';
    room.countdown = null;
    room.leaderboard = [
      ...finishedRacers.map((p) => ({
        playerId: p.id,
        name: p.name,
        color: p.color,
        rank: p.rank,
        finishTimeMs: p.finishTimeMs,
        wpm: p.wpm,
        rawWpm: p.rawWpm,
        netWpm: p.netWpm,
        accuracy: p.accuracy,
        disconnected: p.disconnected,
        dnf: false,
      })),
      ...dnfRacers.map((p) => ({
        playerId: p.id,
        name: p.name,
        color: p.color,
        rank: null,
        finishTimeMs: null,
        wpm: p.wpm,
        rawWpm: p.rawWpm,
        netWpm: p.netWpm,
        accuracy: p.accuracy,
        disconnected: p.disconnected,
        dnf: true,
      })),
    ];
  }

  function getRoom(code) {
    return rooms.get(normalizeRoomCode(code)) || null;
  }

  function getRoomBySocket(socketId) {
    const code = socketToRoom.get(socketId);
    if (!code) {
      return null;
    }
    return rooms.get(code) || null;
  }

  function getRoomCount() {
    return rooms.size;
  }

  function createRoom({ socketId, playerName, mode = 'english' }) {
    if (socketToRoom.has(socketId)) {
      return { ok: false, error: 'Already in a room' };
    }

    const name = normalizePlayerName(playerName);
    if (!name) {
      return { ok: false, error: 'Player name is required' };
    }

    const normalizedMode = VALID_MODES.includes(mode) ? mode : 'english';
    const code = generateRoomCode();
    const color = assignPlayerColor();
    const hostPlayer = createPlayerRecord({
      id: socketId,
      name,
      color,
      isSpectator: false,
    });

    const room = {
      code,
      hostId: socketId,
      mode: normalizedMode,
      status: 'lobby',
      passage: getRandomPassage(normalizedMode),
      startTime: null,
      countdown: null,
      countdownTimer: null,
      players: new Map([[socketId, hostPlayer]]),
      leaderboard: [],
    };

    rooms.set(code, room);
    socketToRoom.set(socketId, code);

    return {
      ok: true,
      room: serializeRoom(room),
      player: { ...hostPlayer },
    };
  }

  function joinRoom({ roomCode, socketId, playerName }) {
    if (socketToRoom.has(socketId)) {
      return { ok: false, error: 'Already in a room' };
    }

    const code = normalizeRoomCode(roomCode);
    const room = rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room not found' };
    }

    const name = normalizePlayerName(playerName);
    if (!name) {
      return { ok: false, error: 'Player name is required' };
    }

    const isSpectator = room.status !== 'lobby';
    const color = assignPlayerColor(getUsedColors(room));
    const player = createPlayerRecord({
      id: socketId,
      name,
      color,
      isSpectator,
    });

    room.players.set(socketId, player);
    socketToRoom.set(socketId, code);

    return {
      ok: true,
      room: serializeRoom(room),
      player: { ...player },
    };
  }

  function toggleReady(socketId) {
    const room = getRoomBySocket(socketId);
    if (!room) {
      return { ok: false, error: 'Not in a room' };
    }
    if (room.status !== 'lobby') {
      return { ok: false, error: 'Cannot toggle ready outside lobby' };
    }

    const player = room.players.get(socketId);
    if (!player || player.isSpectator) {
      return { ok: false, error: 'Spectators cannot ready up' };
    }

    player.isReady = !player.isReady;
    return {
      ok: true,
      isReady: player.isReady,
      room: serializeRoom(room),
    };
  }

  function setMode(socketId, mode) {
    const room = getRoomBySocket(socketId);
    if (!room) {
      return { ok: false, error: 'Not in a room' };
    }
    if (room.hostId !== socketId) {
      return { ok: false, error: 'Only the host can change mode' };
    }
    if (room.status !== 'lobby') {
      return { ok: false, error: 'Cannot change mode outside lobby' };
    }
    if (!VALID_MODES.includes(mode)) {
      return { ok: false, error: 'Invalid mode' };
    }

    room.mode = mode;
    room.passage = getRandomPassage(mode);
    return {
      ok: true,
      mode: room.mode,
      passage: { ...room.passage },
      room: serializeRoom(room),
    };
  }

  function startCountdown(socketId) {
    const room = getRoomBySocket(socketId);
    if (!room) {
      return { ok: false, error: 'Not in a room' };
    }
    if (room.hostId !== socketId) {
      return { ok: false, error: 'Only the host can start the race' };
    }
    if (room.status !== 'lobby') {
      return { ok: false, error: 'Race is already in progress' };
    }

    const activeRacers = Array.from(room.players.values()).filter(
      (p) => !p.isSpectator && !p.disconnected
    );

    if (activeRacers.length < 1) {
      return { ok: false, error: 'No active players in room' };
    }

    if (activeRacers.length > 1) {
      const allGuestsReady = activeRacers
        .filter((p) => p.id !== room.hostId)
        .every((p) => p.isReady);

      if (!allGuestsReady) {
        return { ok: false, error: 'All players must be ready to start' };
      }
    }

    activeRacers.forEach(resetPlayerForRace);
    room.status = 'countdown';
    room.countdown = 3;
    room.startTime = null;
    room.leaderboard = [];

    return {
      ok: true,
      roomCode: room.code,
      room: serializeRoom(room),
    };
  }

  function tickCountdown(roomCode) {
    const room = getRoom(roomCode);
    if (!room || room.status !== 'countdown') {
      return null;
    }

    const nextCount = (room.countdown ?? 1) - 1;
    if (nextCount > 0) {
      room.countdown = nextCount;
      return {
        done: false,
        count: nextCount,
        room: serializeRoom(room),
      };
    }

    return { done: true, count: 0 };
  }

  function beginRace(roomCode) {
    const room = getRoom(roomCode);
    if (!room || room.status !== 'countdown') {
      return null;
    }

    clearRoomTimer(room);
    room.status = 'racing';
    room.countdown = null;
    room.startTime = Date.now();

    return serializeRoom(room);
  }

  function updateProgress(socketId, payload = {}) {
    const room = getRoomBySocket(socketId);
    if (!room) {
      return { ok: false, error: 'Not in a room' };
    }
    if (room.status !== 'racing') {
      return { ok: false, error: 'Race is not active' };
    }

    const player = room.players.get(socketId);
    if (!player || player.isSpectator || player.disconnected || player.finished) {
      return { ok: false, error: 'Player cannot update progress' };
    }

    const passageLength = room.passage?.text?.length || 1;
    const rawCursor =
      payload.cursorIndex !== undefined
        ? toFiniteNumber(payload.cursorIndex, player.cursorIndex)
        : player.cursorIndex;
    const cursorIndex = Math.round(clamp(rawCursor, 0, passageLength));

    const derivedProgress = (cursorIndex / passageLength) * 100;
    const rawProgress =
      payload.progress !== undefined
        ? toFiniteNumber(payload.progress, derivedProgress)
        : derivedProgress;
    const progress = Number(clamp(rawProgress, 0, 100).toFixed(2));

    const wpm = Math.max(0, Math.round(toFiniteNumber(payload.wpm, player.wpm)));
    const accuracy = Number(
      clamp(toFiniteNumber(payload.accuracy, player.accuracy), 0, 100).toFixed(2)
    );

    player.cursorIndex = cursorIndex;
    player.progress = progress;
    player.wpm = wpm;
    player.accuracy = accuracy;

    return {
      ok: true,
      roomCode: room.code,
      player: { ...player },
      room: serializeRoom(room),
    };
  }

  function recordFinish(socketId, payload = {}) {
    const room = getRoomBySocket(socketId);
    if (!room) {
      return { ok: false, error: 'Not in a room' };
    }
    if (room.status !== 'racing') {
      return { ok: false, error: 'Race is not active' };
    }

    const player = room.players.get(socketId);
    if (!player || player.isSpectator) {
      return { ok: false, error: 'Spectators cannot finish the race' };
    }
    if (player.disconnected) {
      return { ok: false, error: 'Player is disconnected' };
    }
    if (player.finished) {
      return { ok: false, error: 'Player already finished' };
    }

    const passageLength = room.passage?.text?.length || 0;
    const finishTimeMs = Math.max(0, Date.now() - (room.startTime ?? Date.now()));
    const minutes = Math.max(finishTimeMs, 1) / 60000;
    const accuracy = Number(
      clamp(toFiniteNumber(payload.accuracy, player.accuracy), 0, 100).toFixed(2)
    );
    const grossWpm = passageLength / 5 / minutes;
    const rawWpm = Math.max(0, Math.round(grossWpm));
    const netWpm = Math.max(0, Math.round(grossWpm * (accuracy / 100)));

    player.finished = true;
    player.finishTimeMs = finishTimeMs;
    player.rawWpm = rawWpm;
    player.netWpm = netWpm;
    player.wpm = netWpm;
    player.accuracy = accuracy;
    player.cursorIndex = passageLength;
    player.progress = 100;

    recomputeRanks(room);

    const activeRacers = Array.from(room.players.values()).filter(
      (p) => !p.isSpectator && !p.disconnected
    );
    const raceCompleted =
      activeRacers.length > 0 && activeRacers.every((p) => p.finished);

    if (raceCompleted) {
      completeRace(room);
    }

    return {
      ok: true,
      roomCode: room.code,
      player: { ...player },
      raceCompleted,
      room: serializeRoom(room),
    };
  }

  function rematch(socketId) {
    const room = getRoomBySocket(socketId);
    if (!room) {
      return { ok: false, error: 'Not in a room' };
    }
    if (room.hostId !== socketId) {
      return { ok: false, error: 'Only the host can start a rematch' };
    }
    if (room.status !== 'finished') {
      return { ok: false, error: 'Race is not finished yet' };
    }

    clearRoomTimer(room);

    for (const [playerId, player] of room.players.entries()) {
      if (player.disconnected) {
        room.players.delete(playerId);
        continue;
      }
      player.isSpectator = false;
      player.isReady = false;
      resetPlayerForRace(player);
    }

    room.passage = getRandomPassage(room.mode, room.passage?.id);
    room.status = 'lobby';
    room.startTime = null;
    room.countdown = null;
    room.leaderboard = [];

    return {
      ok: true,
      roomCode: room.code,
      room: serializeRoom(room),
    };
  }

  function handleDisconnect(socketId) {
    const code = socketToRoom.get(socketId);
    if (!code) {
      return { found: false };
    }

    socketToRoom.delete(socketId);
    const room = rooms.get(code);
    if (!room) {
      return { found: false };
    }

    const player = room.players.get(socketId);
    if (!player) {
      return { found: false };
    }

    if (room.status === 'racing' || room.status === 'countdown') {
      if (player.isSpectator) {
        room.players.delete(socketId);
      } else {
        player.disconnected = true;
      }
    } else {
      room.players.delete(socketId);
    }

    const connectedMembers = Array.from(room.players.values()).filter(
      (p) => !p.disconnected
    );

    if (connectedMembers.length === 0) {
      clearRoomTimer(room);
      rooms.delete(code);
      return {
        found: true,
        deleted: true,
        roomCode: code,
      };
    }

    let hostReassigned = false;
    if (room.hostId === socketId) {
      const nextHost =
        connectedMembers.find((p) => !p.isSpectator) || connectedMembers[0];
      room.hostId = nextHost.id;
      hostReassigned = true;
    }

    let raceCompleted = false;

    if (room.status === 'countdown') {
      const remainingRacers = connectedMembers.filter((p) => !p.isSpectator);
      if (remainingRacers.length === 0) {
        clearRoomTimer(room);
        for (const [id, p] of room.players.entries()) {
          if (p.disconnected) {
            room.players.delete(id);
          } else {
            p.isSpectator = false;
            p.isReady = false;
            resetPlayerForRace(p);
          }
        }
        room.status = 'lobby';
        room.countdown = null;
      }
    } else if (room.status === 'racing') {
      const remainingRacers = connectedMembers.filter((p) => !p.isSpectator);
      if (
        remainingRacers.length === 0 ||
        remainingRacers.every((p) => p.finished)
      ) {
        completeRace(room);
        raceCompleted = true;
      }
    }

    return {
      found: true,
      deleted: false,
      roomCode: code,
      hostReassigned,
      raceCompleted,
      room: serializeRoom(room),
    };
  }

  return {
    createRoom,
    joinRoom,
    toggleReady,
    setMode,
    startCountdown,
    tickCountdown,
    beginRace,
    updateProgress,
    recordFinish,
    rematch,
    handleDisconnect,
    getRoom,
    getRoomBySocket,
    getRoomCount,
    clearRoomTimer,
    clearAllTimers,
  };
}
