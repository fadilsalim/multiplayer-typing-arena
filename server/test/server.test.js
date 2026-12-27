import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import { createAppServer, parseAllowedOrigins } from '../src/server.js';
import { PASSAGES, getRandomPassage } from '../src/data/passages.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function emitAck(socket, event, ...args) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ack on "${event}"`));
    }, 3000);

    socket.emit(event, ...args, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for event "${event}"`));
    }, timeoutMs);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      }
    }

    socket.on(event, handler);
  });
}

describe('Typing Arena /server', () => {
  let server;
  let baseUrl;
  let sockets = [];

  function connectClient() {
    const socket = ioClient(baseUrl, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Timed out connecting socket'));
      }, 3000);
      socket.once('connect', () => {
        clearTimeout(timer);
        resolve(socket);
      });
      socket.once('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  function disconnectSocket(socket) {
    return new Promise((resolve) => {
      if (!socket.connected) {
        resolve();
        return;
      }
      socket.once('disconnect', () => resolve());
      socket.disconnect();
    });
  }

  before(async () => {
    server = createAppServer({
      clientUrl: 'http://localhost:5173, https://arena.example.com',
      countdownIntervalMs: 60,
    });

    await new Promise((resolve) => {
      server.httpServer.listen(0, '127.0.0.1', resolve);
    });

    const address = server.httpServer.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    const toClose = sockets;
    sockets = [];
    await Promise.all(toClose.map((socket) => disconnectSocket(socket)));
    await delay(25);
  });

  after(async () => {
    await server.close();
  });

  it('serves GET /api/health and enforces comma-separated CORS origins', async () => {
    assert.deepEqual(parseAllowedOrigins(undefined), ['http://localhost:5173']);
    assert.deepEqual(
      parseAllowedOrigins('http://localhost:5173, https://arena.example.com'),
      ['http://localhost:5173', 'https://arena.example.com']
    );
    assert.equal(parseAllowedOrigins('*'), '*');

    const healthRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(
      healthRes.headers.get('access-control-allow-origin'),
      'http://localhost:5173'
    );
    const body = await healthRes.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.activeRooms, 'number');
    assert.equal(typeof body.uptime, 'number');

    const secondOriginRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://arena.example.com' },
    });
    assert.equal(secondOriginRes.status, 200);
    assert.equal(
      secondOriginRes.headers.get('access-control-allow-origin'),
      'https://arena.example.com'
    );

    const disallowedRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example.org' },
    });
    assert.equal(disallowedRes.headers.get('access-control-allow-origin'), null);
  });

  it('provides english passages and code snippets across javascript, python, and cpp', () => {
    assert.ok(PASSAGES.english.length >= 2);
    assert.ok(PASSAGES.english.every((p) => p.mode === 'english' && p.text.length > 0));

    assert.ok(PASSAGES.code.length >= 3);
    const languages = new Set(PASSAGES.code.map((p) => p.language));
    assert.ok(languages.has('javascript'));
    assert.ok(languages.has('python'));
    assert.ok(languages.has('cpp'));
    assert.ok(PASSAGES.code.every((p) => p.mode === 'code' && p.text.length > 0));

    const first = getRandomPassage('english');
    const second = getRandomPassage('english', first.id);
    assert.notEqual(second.id, first.id);

    const firstCode = getRandomPassage('code');
    const secondCode = getRandomPassage('code', firstCode.id);
    assert.notEqual(secondCode.id, firstCode.id);
  });

  it('creates rooms with 6-char uppercase alphanumeric codes, joins cleanly, and assigns distinct hex colors', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitAck(host, 'room:create', {
      playerName: 'Alice',
      mode: 'english',
    });
    assert.equal(created.ok, true);
    assert.match(created.roomCode, /^[A-Z0-9]{6}$/);
    assert.equal(created.room.hostId, host.id);
    assert.equal(created.room.status, 'lobby');
    assert.equal(created.room.mode, 'english');

    const joined = await emitAck(guest, 'room:join', {
      roomCode: created.roomCode.toLowerCase(),
      playerName: 'Bob',
    });
    assert.equal(joined.ok, true);
    assert.equal(joined.isSpectator, false);
    assert.equal(joined.room.players.length, 2);

    const [p1, p2] = joined.room.players;
    assert.match(p1.color, /^#[0-9A-Fa-f]{6}$/);
    assert.match(p2.color, /^#[0-9A-Fa-f]{6}$/);
    assert.notEqual(p1.color, p2.color);

    const third = await connectClient();
    const invalidJoin = await emitAck(third, 'room:join', {
      roomCode: 'ZZZZZZ',
      playerName: 'Eve',
    });
    assert.equal(invalidJoin.ok, false);
  });

  it('enforces lobby mode switching, ready gating for multiplayer, and allows solo start', async () => {
    const host = await connectClient();
    const created = await emitAck(host, 'room:create', {
      playerName: 'SoloHost',
      mode: 'english',
    });
    assert.equal(created.ok, true);

    // Solo host can start immediately without toggling ready
    const soloStartPromise = waitForEvent(host, 'race:start');
    const soloStartAck = await emitAck(host, 'room:start');
    assert.equal(soloStartAck.ok, true);
    const soloStarted = await soloStartPromise;
    assert.equal(typeof soloStarted.startTime, 'number');
    assert.equal(soloStarted.room.status, 'racing');
    await disconnectSocket(host);
    await delay(25);

    // Multiplayer room checks
    const p1 = await connectClient();
    const p2 = await connectClient();
    const multiRoom = await emitAck(p1, 'room:create', {
      playerName: 'Host',
      mode: 'english',
    });
    await emitAck(p2, 'room:join', {
      roomCode: multiRoom.roomCode,
      playerName: 'Guest',
    });

    const nonHostMode = await emitAck(p2, 'room:setMode', { mode: 'code' });
    assert.equal(nonHostMode.ok, false);

    const hostMode = await emitAck(p1, 'room:setMode', { mode: 'code' });
    assert.equal(hostMode.ok, true);
    assert.equal(hostMode.mode, 'code');
    assert.ok(['javascript', 'python', 'cpp'].includes(hostMode.passage.language));

    const blockedStart = await emitAck(p1, 'room:start');
    assert.equal(blockedStart.ok, false);

    const readyAck = await emitAck(p2, 'room:toggleReady');
    assert.equal(readyAck.ok, true);
    assert.equal(readyAck.isReady, true);

    const allowedStart = await emitAck(p1, 'room:start');
    assert.equal(allowedStart.ok, true);
  });

  it('computes net WPM on race:finish scaled by accuracy (including 50% and 0%)', async () => {
    const p1 = await connectClient();
    const p2 = await connectClient();

    const created = await emitAck(p1, 'room:create', {
      playerName: 'HalfAcc',
      mode: 'english',
    });
    await emitAck(p2, 'room:join', {
      roomCode: created.roomCode,
      playerName: 'ZeroAcc',
    });
    await emitAck(p2, 'room:toggleReady');

    const startPromise = waitForEvent(p1, 'race:start');
    await emitAck(p1, 'room:start');
    await startPromise;

    await delay(40);
    const passageLength = created.room.passage.text.length;

    const p1Finish = await emitAck(p1, 'race:finish', { accuracy: 50 });
    assert.equal(p1Finish.ok, true);
    const p1GrossWpm = passageLength / 5 / (Math.max(p1Finish.finishTimeMs, 1) / 60000);
    const expectedP1RawWpm = Math.max(0, Math.round(p1GrossWpm));
    const expectedP1NetWpm = Math.max(0, Math.round(p1GrossWpm * 0.5));
    assert.equal(p1Finish.rawWpm, expectedP1RawWpm);
    assert.equal(p1Finish.netWpm, expectedP1NetWpm);
    assert.equal(p1Finish.wpm, expectedP1NetWpm);

    const p2Finish = await emitAck(p2, 'race:finish', { accuracy: 0 });
    assert.equal(p2Finish.ok, true);
    assert.equal(p2Finish.netWpm, 0);
    assert.equal(p2Finish.wpm, 0);
    assert.ok(p2Finish.rawWpm > 0);
  });

  it('ranks leaderboard by netWpm descending (faster finishTimeMs tiebreaker) with DNF at the bottom', async () => {
    const fastLowAcc = await connectClient();
    const slowHighAcc = await connectClient();
    const dropper = await connectClient();

    const created = await emitAck(fastLowAcc, 'room:create', {
      playerName: 'FastSloppy',
      mode: 'english',
    });
    await emitAck(slowHighAcc, 'room:join', {
      roomCode: created.roomCode,
      playerName: 'SteadyAccurate',
    });
    await emitAck(dropper, 'room:join', {
      roomCode: created.roomCode,
      playerName: 'DroppedOut',
    });
    await emitAck(slowHighAcc, 'room:toggleReady');
    await emitAck(dropper, 'room:toggleReady');

    const startPromise = waitForEvent(fastLowAcc, 'race:start');
    await emitAck(fastLowAcc, 'room:start');
    await startPromise;

    await delay(40);
    // Finishes first, but low accuracy drags netWpm down
    const fastFinish = await emitAck(fastLowAcc, 'race:finish', { accuracy: 30 });
    assert.equal(fastFinish.ok, true);

    await delay(30);
    // Finishes slightly later with 100% accuracy -> higher netWpm -> ranks #1
    const finishedPromise = waitForEvent(slowHighAcc, 'race:finished');
    const steadyFinish = await emitAck(slowHighAcc, 'race:finish', { accuracy: 100 });
    assert.equal(steadyFinish.ok, true);
    assert.ok(steadyFinish.finishTimeMs > fastFinish.finishTimeMs);
    assert.ok(steadyFinish.netWpm > fastFinish.netWpm);

    // Dropper disconnects -> auto-finishes with DNF at bottom
    await disconnectSocket(dropper);
    const finalEvent = await finishedPromise;
    assert.equal(finalEvent.leaderboard.length, 3);
    assert.equal(finalEvent.leaderboard[0].playerId, slowHighAcc.id);
    assert.equal(finalEvent.leaderboard[0].rank, 1);
    assert.equal(finalEvent.leaderboard[0].netWpm, steadyFinish.netWpm);
    assert.equal(finalEvent.leaderboard[0].rawWpm, steadyFinish.rawWpm);
    assert.equal(finalEvent.leaderboard[1].playerId, fastLowAcc.id);
    assert.equal(finalEvent.leaderboard[1].rank, 2);
    assert.equal(finalEvent.leaderboard[1].netWpm, fastFinish.netWpm);
    assert.equal(finalEvent.leaderboard[1].rawWpm, fastFinish.rawWpm);
    assert.equal(finalEvent.leaderboard[2].name, 'DroppedOut');
    assert.equal(finalEvent.leaderboard[2].dnf, true);
    assert.equal(finalEvent.leaderboard[2].rank, null);
  });

  it('drives a synced 3-2-1 countdown, broadcasts progress, records official finish times, and ranks leaderboard', async () => {
    const p1 = await connectClient();
    const p2 = await connectClient();

    const created = await emitAck(p1, 'room:create', {
      playerName: 'Alpha',
      mode: 'english',
    });
    await emitAck(p2, 'room:join', {
      roomCode: created.roomCode,
      playerName: 'Beta',
    });
    await emitAck(p2, 'room:toggleReady');

    const p1Counts = [];
    const p2Counts = [];
    p1.on('race:countdown', (evt) => p1Counts.push(evt.count));
    p2.on('race:countdown', (evt) => p2Counts.push(evt.count));

    const p1StartPromise = waitForEvent(p1, 'race:start');
    const p2StartPromise = waitForEvent(p2, 'race:start');

    const startAck = await emitAck(p1, 'room:start');
    assert.equal(startAck.ok, true);

    const [p1Start, p2Start] = await Promise.all([p1StartPromise, p2StartPromise]);
    assert.deepEqual(p1Counts, [3, 2, 1]);
    assert.deepEqual(p2Counts, [3, 2, 1]);
    assert.equal(p1Start.startTime, p2Start.startTime);

    const progressSeenByP1 = waitForEvent(
      p1,
      'race:progress',
      (evt) => evt.playerId === p2.id
    );
    const progressAck = await emitAck(p2, 'race:progress', {
      cursorIndex: 40,
      progress: 25,
      wpm: 72,
      accuracy: 98,
    });
    assert.equal(progressAck.ok, true);

    const progressEvt = await progressSeenByP1;
    assert.equal(progressEvt.cursorIndex, 40);
    assert.equal(progressEvt.progress, 25);
    assert.equal(progressEvt.wpm, 72);
    assert.equal(progressEvt.accuracy, 98);

    const finishedPromise = waitForEvent(p1, 'race:finished');

    await delay(45);
    const p2Finish = await emitAck(p2, 'race:finish', { accuracy: 99 });
    assert.equal(p2Finish.ok, true);
    assert.equal(p2Finish.raceCompleted, false);
    assert.equal(p2Finish.rank, 1);
    assert.ok(p2Finish.finishTimeMs > 0);
    const passageLength = created.room.passage.text.length;
    const p2GrossWpm = passageLength / 5 / (Math.max(p2Finish.finishTimeMs, 1) / 60000);
    const expectedP2RawWpm = Math.max(0, Math.round(p2GrossWpm));
    const expectedP2NetWpm = Math.max(0, Math.round(p2GrossWpm * (99 / 100)));
    assert.equal(p2Finish.rawWpm, expectedP2RawWpm);
    assert.equal(p2Finish.netWpm, expectedP2NetWpm);
    assert.equal(p2Finish.wpm, expectedP2NetWpm);

    await delay(45);
    const p1Finish = await emitAck(p1, 'race:finish', { accuracy: 96 });
    assert.equal(p1Finish.ok, true);
    assert.equal(p1Finish.raceCompleted, true);
    assert.equal(p1Finish.rank, 2);
    assert.ok(p1Finish.finishTimeMs > p2Finish.finishTimeMs);
    const p1GrossWpm = passageLength / 5 / (Math.max(p1Finish.finishTimeMs, 1) / 60000);
    const expectedP1RawWpm = Math.max(0, Math.round(p1GrossWpm));
    const expectedP1NetWpm = Math.max(0, Math.round(p1GrossWpm * (96 / 100)));
    assert.equal(p1Finish.rawWpm, expectedP1RawWpm);
    assert.equal(p1Finish.netWpm, expectedP1NetWpm);
    assert.equal(p1Finish.wpm, expectedP1NetWpm);

    const finalEvent = await finishedPromise;
    assert.equal(finalEvent.room.status, 'finished');
    assert.equal(finalEvent.leaderboard.length, 2);
    assert.equal(finalEvent.leaderboard[0].playerId, p2.id);
    assert.equal(finalEvent.leaderboard[0].rank, 1);
    assert.equal(finalEvent.leaderboard[0].finishTimeMs, p2Finish.finishTimeMs);
    assert.equal(finalEvent.leaderboard[0].rawWpm, p2Finish.rawWpm);
    assert.equal(finalEvent.leaderboard[0].netWpm, p2Finish.netWpm);
    assert.equal(finalEvent.leaderboard[0].wpm, p2Finish.netWpm);
    assert.equal(finalEvent.leaderboard[1].playerId, p1.id);
    assert.equal(finalEvent.leaderboard[1].rank, 2);
    assert.equal(finalEvent.leaderboard[1].finishTimeMs, p1Finish.finishTimeMs);
    assert.equal(finalEvent.leaderboard[1].rawWpm, p1Finish.rawWpm);
    assert.equal(finalEvent.leaderboard[1].netWpm, p1Finish.netWpm);
    assert.equal(finalEvent.leaderboard[1].wpm, p1Finish.netWpm);
  });

  it('joins mid-race arrivals as live spectators and promotes them on rematch with a fresh passage', async () => {
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitAck(host, 'room:create', {
      playerName: 'RacerOne',
      mode: 'english',
    });
    const initialPassageId = created.room.passage.id;

    await emitAck(guest, 'room:join', {
      roomCode: created.roomCode,
      playerName: 'RacerTwo',
    });
    await emitAck(guest, 'room:toggleReady');

    const startPromise = waitForEvent(host, 'race:start');
    await emitAck(host, 'room:start');
    await startPromise;

    const spectator = await connectClient();
    const specJoin = await emitAck(spectator, 'room:join', {
      roomCode: created.roomCode,
      playerName: 'Watcher',
    });
    assert.equal(specJoin.ok, true);
    assert.equal(specJoin.isSpectator, true);

    const specProgressAttempt = await emitAck(spectator, 'race:progress', {
      cursorIndex: 10,
      progress: 10,
      wpm: 50,
      accuracy: 100,
    });
    assert.equal(specProgressAttempt.ok, false);

    const specFinishAttempt = await emitAck(spectator, 'race:finish', {
      accuracy: 100,
    });
    assert.equal(specFinishAttempt.ok, false);

    const specSeesProgress = waitForEvent(
      spectator,
      'race:progress',
      (evt) => evt.playerId === host.id
    );
    await emitAck(host, 'race:progress', {
      cursorIndex: 30,
      progress: 15,
      wpm: 60,
      accuracy: 97,
    });
    const seen = await specSeesProgress;
    assert.equal(seen.playerId, host.id);

    const specSeesFinish = waitForEvent(spectator, 'race:finished');
    await delay(20);
    await emitAck(host, 'race:finish', { accuracy: 97 });
    await delay(20);
    await emitAck(guest, 'race:finish', { accuracy: 95 });

    const finalPayload = await specSeesFinish;
    assert.equal(finalPayload.leaderboard.length, 2);

    const rematchEventPromise = waitForEvent(spectator, 'room:rematch');
    const rematchAck = await emitAck(host, 'room:rematch');
    assert.equal(rematchAck.ok, true);
    assert.equal(rematchAck.room.status, 'lobby');
    assert.notEqual(rematchAck.room.passage.id, initialPassageId);

    const promoted = rematchAck.room.players.find((p) => p.id === spectator.id);
    assert.ok(promoted);
    assert.equal(promoted.isSpectator, false);

    const rematchEvent = await rematchEventPromise;
    assert.equal(rematchEvent.room.status, 'lobby');
  });

  it('handles mid-race disconnects, reassigns host, auto-finishes races, and cleans up empty rooms', async () => {
    // Case 1: Host leaves mid-race -> host reassigned, race continues, guest finishes with host marked DNF
    const host = await connectClient();
    const guest = await connectClient();

    const created = await emitAck(host, 'room:create', {
      playerName: 'HostPlayer',
      mode: 'english',
    });
    await emitAck(guest, 'room:join', {
      roomCode: created.roomCode,
      playerName: 'GuestPlayer',
    });
    await emitAck(guest, 'room:toggleReady');

    const startPromise = waitForEvent(guest, 'race:start');
    await emitAck(host, 'room:start');
    await startPromise;

    const hostDisconnectState = waitForEvent(
      guest,
      'room:state',
      (room) => room.hostId === guest.id
    );
    await disconnectSocket(host);
    const afterHostLeft = await hostDisconnectState;
    assert.equal(afterHostLeft.status, 'racing');
    assert.equal(afterHostLeft.hostId, guest.id);
    const disconnectedHost = afterHostLeft.players.find((p) => p.name === 'HostPlayer');
    assert.equal(disconnectedHost.disconnected, true);

    await delay(20);
    const finishAck = await emitAck(guest, 'race:finish', { accuracy: 98 });
    assert.equal(finishAck.ok, true);
    assert.equal(finishAck.raceCompleted, true);
    assert.equal(finishAck.room.status, 'finished');
    assert.equal(finishAck.room.leaderboard[0].playerId, guest.id);
    assert.equal(finishAck.room.leaderboard[0].rank, 1);
    assert.equal(finishAck.room.leaderboard[1].name, 'HostPlayer');
    assert.equal(finishAck.room.leaderboard[1].dnf, true);
    assert.equal(finishAck.room.leaderboard[1].disconnected, true);

    await disconnectSocket(guest);
    await delay(30);
    assert.equal(server.roomStore.getRoomCount(), 0);

    // Case 2: One racer finishes, second disconnects mid-race -> race auto-finishes
    const p1 = await connectClient();
    const p2 = await connectClient();

    const room2 = await emitAck(p1, 'room:create', {
      playerName: 'Finisher',
      mode: 'code',
    });
    await emitAck(p2, 'room:join', {
      roomCode: room2.roomCode,
      playerName: 'Dropper',
    });
    await emitAck(p2, 'room:toggleReady');

    const start2Promise = waitForEvent(p1, 'race:start');
    await emitAck(p1, 'room:start');
    await start2Promise;

    await delay(20);
    const p1Done = await emitAck(p1, 'race:finish', { accuracy: 100 });
    assert.equal(p1Done.raceCompleted, false);

    const autoFinishedPromise = waitForEvent(p1, 'race:finished');
    await disconnectSocket(p2);
    const autoFinished = await autoFinishedPromise;
    assert.equal(autoFinished.room.status, 'finished');
    assert.equal(autoFinished.leaderboard[0].playerId, p1.id);
    assert.equal(autoFinished.leaderboard[0].rank, 1);
    assert.equal(autoFinished.leaderboard[1].name, 'Dropper');
    assert.equal(autoFinished.leaderboard[1].dnf, true);

    await disconnectSocket(p1);
    await delay(30);
    assert.equal(server.roomStore.getRoomCount(), 0);

    const probe = await connectClient();
    const rejoin = await emitAck(probe, 'room:join', {
      roomCode: room2.roomCode,
      playerName: 'Late',
    });
    assert.equal(rejoin.ok, false);
    assert.equal(rejoin.error, 'Room not found');
  });
});
