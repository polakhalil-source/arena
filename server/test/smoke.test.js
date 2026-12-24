import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { io as connect } from 'socket.io-client';

/* A whole game against a running server and its database, spoken the way the host's browser and the
 * phones do. Skipped unless it is told where that server is: SMOKE_URL=http://localhost:8000 npm run smoke -w server */

const url = process.env.SMOKE_URL;

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${url}/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
}

async function open(t, token) {
  const socket = connect(url, { auth: { token }, transports: ['websocket'], forceNew: true });
  t.after(() => socket.close());
  await once(socket, 'connect');
  return socket;
}

const once = (socket, event) => new Promise((resolve) => { socket.once(event, resolve); });

async function ask(socket, event, payload) {
  const reply = await socket.timeout(5000).emitWithAck(event, payload);
  assert.equal(reply.error, undefined, `${event} was refused`);
  return reply;
}

test('sign up, write a quiz, host it, play it, find the results saved', { skip: !url && 'SMOKE_URL is not set', timeout: 40_000 }, async (t) => {
  assert.match(await (await fetch(url)).text(), /<div id="root">/);

  const name = `smoke_${Date.now().toString(36)}`;
  const { accessToken: token } = await api('POST', '/auth/register', { body: { email: `${name}@example.com`, username: name, password: randomUUID() } });
  const questions = [
    { type: 'truefalse', prompt: 'First?', choices: [{ text: 'True', correct: true }, { text: 'False', correct: false }] },
    { type: 'typing', prompt: 'Second?', acceptedAnswers: ['المعمودية'] },
  ];
  // The reply to the first Save can get lost, and the same quiz may be open somewhere else.
  const id = randomBytes(12).toString('hex');
  const first = await api('POST', '/quizzes', { token, body: { id, title: 'Smoke', questions, savedBy: 'here.1' } });
  assert.equal((await api('POST', '/quizzes', { token, body: { id, title: 'Another', questions, savedBy: 'elsewhere.1' } })).status, 409);
  const { quiz } = await api('POST', '/quizzes', { token, body: { id, title: 'Smoke test', questions, savedBy: 'here.2' } });
  assert.deepEqual([first.status, first.quiz.id, quiz.id], [201, id, id]);
  assert.equal((await api('GET', '/quizzes', { token })).quizzes.length, 1);
  const put = async (body) => (await api('PUT', `/quizzes/${id}`, { token, body: { title: 'Smoke test', ...body } })).status;
  assert.equal(await put({ basedOn: first.quiz.updatedAt }), 409);
  assert.equal(await put({ basedOn: first.quiz.updatedAt, savedBy: 'elsewhere.1' }), 409);
  assert.equal(await put({ basedOn: first.quiz.updatedAt, savedBy: 'here.3' }), 200, 'the editor that saved last may go on');
  assert.equal(await put({}), 200);
  assert.equal(await put({ basedOn: quiz.updatedAt, savedBy: 'here.4' }), 409, 'somebody else was here since');
  const { session } = await api('POST', '/sessions', { token, body: { quizId: quiz.id, settings: { teamMode: true, teamCount: 2, powerupsEnabled: false } } });
  const { pin } = session;

  const host = await open(t, token);
  await ask(host, 'host:join', { pin });
  const phones = [await open(t), await open(t)];
  for (const [i, phone] of phones.entries()) await ask(phone, 'play:join', { pin, nickname: `Player ${i + 1}`, teamId: `team_${i}` });

  /** The host's `command` opens a question. The first player gets it right, the second wrong, and the results come by themselves. */
  async function round(command, payload, right, wrong) {
    const opening = once(phones[0], 'question:start');
    await ask(host, command, payload);
    const { question } = await opening;
    const results = phones.map((phone) => once(phone, 'question:reveal'));
    for (const [i, answer] of [right, wrong].entries()) await ask(phones[i], 'play:answer', { questionIndex: question.index, ...answer(question) });
    assert.deepEqual((await Promise.all(results)).map((r) => r.correct), [true, false]);
    return question.index;
  }
  const pick = (text) => (q) => ({ choiceId: q.choices.find((c) => c.text === text).id });
  const type = (text) => () => ({ text });
  const from = await round('host:start', {}, pick('True'), pick('False'));
  await round('host:next', { from }, type('المعموديه'), type('الصوم'));

  const over = once(phones[0], 'game:end');
  await ask(host, 'host:end');
  const { you } = await over;
  assert.equal(you.place, 1);
  assert.ok(you.score > 1000, `the winner has ${you.score} points`);

  assert.equal((await api('GET', `/sessions/by-pin/${pin}`)).status, 410);
  let saved;
  for (let i = 0; i < 20 && saved?.status !== 'finished'; i += 1) {
    if (i) await new Promise((resolve) => { setTimeout(resolve, 250); });
    ({ session: saved } = await api('GET', `/sessions/${session.id}`, { token }));
  }
  assert.deepEqual(saved.participants.map((p) => [p.nickname, p.score]).sort(), [['Player 1', you.score], ['Player 2', 0]]);
  assert.equal(saved.answers.length, 4);
});
