import './env.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { after, before, beforeEach, describe, test } from 'node:test';
import { io as connect } from 'socket.io-client';
import { Server } from 'socket.io';
import { flow, gameFor, GameStore } from '../src/services/game.service.js';
import { attachSockets } from '../src/sockets/index.js';
import { signAccess } from '../src/utils/jwt.js';
import { newGame, question } from './helpers.js';

/* Real connections to a real Socket.IO server; only the database is missing. */

const PIN = '123456';
let server;
let io;
let url;
let phones;
let game;

before(async () => {
  server = http.createServer();
  io = new Server(server);
  attachSockets(io);
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => io.close());

const once = (socket, event) => new Promise((resolve) => { socket.once(event, (...args) => resolve(args)); });
const ask = (socket, event, payload) => socket.timeout(2000).emitWithAck(event, payload);
const login = (id) => signAccess({ _id: id, username: id });

async function phone(nickname, { token, transports = ['websocket'] } = {}) {
  const socket = connect(url, { transports, forceNew: true, reconnection: false });
  phones.push(socket);
  const joined = await ask(socket, 'play:join', { pin: PIN, nickname, token });
  return Object.assign(socket, { joined });
}

describe('phones on a real connection', () => {
  beforeEach((t) => {
    phones = [];
    game = newGame({ questions: [question('typing', { acceptedAnswers: ['yes'] }), question('typing', { acceptedAnswers: ['yes'] })] });
    GameStore.set(PIN, game);
    t.after(() => { phones.forEach((s) => s.disconnect()); flow.clearTimer(game); GameStore.delete(PIN); });
  });

  for (const transport of ['websocket', 'polling']) {
    test(`an answer handed in at the last call counts, and nobody waits longer than needed (${transport})`, async () => {
      const people = await Promise.all(Array.from({ length: 20 }, (_, i) => phone(`p${i}`, { transports: [transport] })));
      for (const s of people) {
        s.on('question:closing', ({ questionIndex }, done) => { s.emit('play:answer', { questionIndex, text: 'yes' }); done(); });
      }
      flow.startGame(io, game);
      await Promise.all(people.map((s) => once(s, 'question:start')));
      const results = Promise.all(people.map((s) => once(s, 'question:reveal')));
      const from = Date.now();
      flow.closeQuestion(io, game);
      const right = (await results).filter(([reveal]) => reveal.correct).length;
      assert.equal(right, people.length);
      assert.ok(Date.now() - from < 700, 'the results were up before the time limit of the last call');
    });
  }

  test('a phone that lost its connection comes back to its place and its score', async () => {
    const [sara, omar] = await Promise.all([phone('sara'), phone('omar')]);
    flow.startGame(io, game);
    await Promise.all([sara, omar].map((s) => ask(s, 'play:answer', { questionIndex: 0, text: 'yes' })));
    sara.disconnect();
    flow.nextQuestion(io, game, 0);
    const { joined } = await phone('sara', { token: sara.joined.token });
    assert.equal(joined.participant.id, sara.joined.participant.id);
    assert.ok(joined.participant.score > 0);
    assert.equal(joined.question.index, 1, 'and to the question that is on now');
  });

  test('only the owner of the game can run it', async () => {
    const player = await phone('sara');
    assert.equal((await ask(player, 'host:start', {})).code, 'NO_GAME');
    assert.equal((await ask(player, 'host:join', { pin: PIN })).code, 'AUTH');
    assert.equal((await ask(player, 'host:join', { pin: PIN, token: login('somebody else') })).code, 'NOT_HOST');
    assert.equal((await ask(player, 'host:join', { pin: PIN, token: login('host') })).ok, true);
    assert.equal((await ask(player, 'host:start', {})).ok, true);
    assert.equal(game.status, 'question');
  });

  test('a stranger who hangs up in the middle of a request does not end the game', async () => {
    const sara = await phone('sara');
    for (const path of ['/', '/socket.io/?EIO=4&transport=websocket']) {
      for (const wait of [1, 10, 30]) {
        await new Promise((resolve) => {
          const stranger = net.connect(server.address().port, '127.0.0.1', () => {
            stranger.write([`GET ${path} HTTP/1.1`, 'Host: arena', 'Connection: Upgrade', 'Upgrade: websocket', '', ''].join('\r\n'));
            setTimeout(() => { stranger.resetAndDestroy(); resolve(); }, wait);
          });
        });
      }
    }
    await new Promise((resolve) => { setTimeout(resolve, 200); }); // the reset arrives a moment later
    assert.ok((await ask(sara, 'time:sync', {})).now > 0);
  });

  test('a phone that hung up while its game was being loaded gets no seat', async () => {
    assert.equal(await gameFor({ connected: true }, PIN), game);
    await assert.rejects(gameFor({ connected: false }, PIN), { code: 'GONE' });
  });

  test('no message, however broken, gets further than a polite refusal', async () => {
    const events = ['time:sync', 'play:answer', 'play:react', 'power:targets', 'power:activate', 'host:grade', 'host:rename',
      'host:assignTeam', 'host:kick', 'host:reveal', 'host:next', 'host:start', 'play:peek', 'play:join', 'host:join'];
    const junk = [undefined, null, 0, '', 'x', [], [null], { pin: {} }, { pin: PIN, token: {}, nickname: 5, avatarId: [] }, { emoji: {} }, { cardId: [], text: {} }, { choiceIds: 7, from: 'x' }];
    for (const [i, payload] of junk.entries()) {
      const socket = await phone(`p${i}`); // one each: a single phone that sends this much is ignored for a while
      await ask(socket, 'host:join', { pin: PIN, token: login('host') });
      if (game.status === 'lobby') flow.startGame(io, game);
      for (const event of events) {
        const reply = await ask(socket, event, payload);
        assert.notEqual(reply.code, 'SERVER', `${event} ${JSON.stringify(payload)}`);
      }
    }
  });
});
