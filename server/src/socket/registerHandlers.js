export function registerSocketHandlers(
  io,
  roomStore,
  { countdownIntervalMs = 1000 } = {}
) {
  function runDisconnectFlow(socket) {
    const result = roomStore.handleDisconnect(socket.id);
    if (!result.found) {
      return { ok: false, error: 'Not in a room' };
    }

    socket.leave(result.roomCode);

    if (!result.deleted) {
      io.to(result.roomCode).emit('room:state', result.room);
      if (result.raceCompleted) {
        io.to(result.roomCode).emit('race:finished', {
          roomCode: result.roomCode,
          leaderboard: result.room.leaderboard,
          room: result.room,
        });
      }
    }

    return { ok: true, deleted: result.deleted, roomCode: result.roomCode };
  }

  io.on('connection', (socket) => {
    const reply = (ack, payload) => {
      if (typeof ack === 'function') {
        ack(payload);
      }
    };

    socket.on('room:create', (payload = {}, ack) => {
      const result = roomStore.createRoom({
        socketId: socket.id,
        playerName: payload.playerName,
        mode: payload.mode,
      });

      if (!result.ok) {
        reply(ack, result);
        return;
      }

      socket.join(result.room.code);
      io.to(result.room.code).emit('room:state', result.room);

      reply(ack, {
        ok: true,
        roomCode: result.room.code,
        playerId: socket.id,
        room: result.room,
      });
    });

    socket.on('room:join', (payload = {}, ack) => {
      const result = roomStore.joinRoom({
        roomCode: payload.roomCode,
        socketId: socket.id,
        playerName: payload.playerName,
      });

      if (!result.ok) {
        reply(ack, result);
        return;
      }

      socket.join(result.room.code);
      io.to(result.room.code).emit('room:state', result.room);

      reply(ack, {
        ok: true,
        roomCode: result.room.code,
        playerId: socket.id,
        isSpectator: result.player.isSpectator,
        room: result.room,
      });
    });

    socket.on('room:leave', (ack) => {
      const result = runDisconnectFlow(socket);
      reply(ack, result);
    });

    socket.on('room:toggleReady', (ack) => {
      const result = roomStore.toggleReady(socket.id);
      if (!result.ok) {
        reply(ack, result);
        return;
      }

      io.to(result.room.code).emit('room:state', result.room);
      reply(ack, {
        ok: true,
        isReady: result.isReady,
        room: result.room,
      });
    });

    socket.on('room:setMode', (payload = {}, ack) => {
      const result = roomStore.setMode(socket.id, payload.mode);
      if (!result.ok) {
        reply(ack, result);
        return;
      }

      io.to(result.room.code).emit('room:state', result.room);
      reply(ack, {
        ok: true,
        mode: result.mode,
        passage: result.passage,
        room: result.room,
      });
    });

    socket.on('room:start', (ack) => {
      const result = roomStore.startCountdown(socket.id);
      if (!result.ok) {
        reply(ack, result);
        return;
      }

      const { roomCode } = result;
      const room = roomStore.getRoom(roomCode);
      io.to(roomCode).emit('room:state', result.room);
      io.to(roomCode).emit('race:countdown', {
        roomCode,
        count: 3,
      });

      room.countdownTimer = setInterval(() => {
        const tick = roomStore.tickCountdown(roomCode);
        if (!tick) {
          roomStore.clearRoomTimer(room);
          return;
        }

        if (!tick.done) {
          io.to(roomCode).emit('race:countdown', {
            roomCode,
            count: tick.count,
          });
          io.to(roomCode).emit('room:state', tick.room);
          return;
        }

        const startedRoom = roomStore.beginRace(roomCode);
        if (!startedRoom) {
          return;
        }

        io.to(roomCode).emit('race:start', {
          roomCode,
          startTime: startedRoom.startTime,
          passage: startedRoom.passage,
          room: startedRoom,
        });
        io.to(roomCode).emit('room:state', startedRoom);
      }, countdownIntervalMs);

      reply(ack, {
        ok: true,
        room: result.room,
      });
    });

    socket.on('race:progress', (payload = {}, ack) => {
      const result = roomStore.updateProgress(socket.id, payload);
      if (!result.ok) {
        reply(ack, result);
        return;
      }

      const { roomCode, player, room } = result;
      io.to(roomCode).emit('race:progress', {
        roomCode,
        playerId: player.id,
        cursorIndex: player.cursorIndex,
        progress: player.progress,
        wpm: player.wpm,
        accuracy: player.accuracy,
        players: room.players,
      });
      io.to(roomCode).emit('room:state', room);

      reply(ack, { ok: true });
    });

    socket.on('race:finish', (payload = {}, ack) => {
      const result = roomStore.recordFinish(socket.id, payload);
      if (!result.ok) {
        reply(ack, result);
        return;
      }

      const { roomCode, player, raceCompleted, room } = result;
      io.to(roomCode).emit('race:playerFinished', {
        roomCode,
        playerId: player.id,
        finishTimeMs: player.finishTimeMs,
        wpm: player.wpm,
        rawWpm: player.rawWpm,
        netWpm: player.netWpm,
        accuracy: player.accuracy,
        rank: player.rank,
      });
      io.to(roomCode).emit('room:state', room);

      if (raceCompleted) {
        io.to(roomCode).emit('race:finished', {
          roomCode,
          leaderboard: room.leaderboard,
          room,
        });
      }

      reply(ack, {
        ok: true,
        finishTimeMs: player.finishTimeMs,
        wpm: player.wpm,
        rawWpm: player.rawWpm,
        netWpm: player.netWpm,
        accuracy: player.accuracy,
        rank: player.rank,
        raceCompleted,
        room,
      });
    });

    socket.on('room:rematch', (ack) => {
      const result = roomStore.rematch(socket.id);
      if (!result.ok) {
        reply(ack, result);
        return;
      }

      io.to(result.roomCode).emit('room:rematch', {
        roomCode: result.roomCode,
        room: result.room,
      });
      io.to(result.roomCode).emit('room:state', result.room);

      reply(ack, {
        ok: true,
        room: result.room,
      });
    });

    socket.on('disconnect', () => {
      runDisconnectFlow(socket);
    });
  });
}
