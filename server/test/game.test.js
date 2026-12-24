import './env.js';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { flow, people, view } from '../src/services/game.service.js';
import { restoreFromSnapshot, snapshot } from '../src/services/game/persist.js';
import { playCard } from '../src/services/powerups.service.js';
import { fakeIo, mcq, newGame, question } from './helpers.js';

let io;
let game;
const right = (g) => ({ questionIndex: g.currentQuestion, choiceId: g.quiz.questions[g.currentQuestion].choices.find((c) => c.correct)._id.toString() });
const join = (name, extra = {}) => people.joinGame(io, game, io.connect(name), { nickname: name, avatarId: `fi-${name}`, ...extra });
const setup = (options) => { io = fakeIo(); game = newGame(options); };

beforeEach(() => { mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 }); setup(); });
afterEach(() => { flow.clearTimer(game); mock.timers.reset(); });

describe('moving through the questions', () => {
  test('a double tap on Next does not skip a question', () => {
    join('sara');
    flow.startGame(io, game);
    flow.revealQuestion(io, game);
    flow.nextQuestion(io, game, 0);
    flow.nextQuestion(io, game, 0);
    assert.equal(game.currentQuestion, 1);
    assert.equal(game.status, 'question');
  });

  test('a delayed Reveal from the previous question does not close the new one', () => {
    join('sara');
    flow.startGame(io, game);
    flow.revealQuestion(io, game);
    flow.nextQuestion(io, game, 0);
    flow.closeQuestion(io, game, 0);
    mock.timers.tick(5000);
    assert.equal(game.status, 'question');
  });

  test('when the clock runs out, phones get a last call before the results', () => {
    const { participant: sara } = join('sara');
    join('omar');
    flow.startGame(io, game);
    mock.timers.tick(20_000);
    assert.equal(io.of('question:closing').length, 2, 'one for the players, one for the host');
    assert.equal(game.status, 'question');
    flow.submitAnswer(io, game, sara, right(game));
    assert.ok(sara.score > 0, 'what she had so far still counts');
    mock.timers.tick(1000);
    assert.equal(game.status, 'reveal');
  });

  test('pressing Reveal twice, or answering during the last call, shows the results once', () => {
    const { participant: sara } = join('sara');
    flow.startGame(io, game);
    flow.closeQuestion(io, game, 0);
    flow.closeQuestion(io, game, 0);
    flow.submitAnswer(io, game, sara, right(game));
    assert.equal(game.status, 'reveal', 'nobody left to wait for');
    mock.timers.tick(5000);
    assert.equal(io.of('question:closing').length, 2);
    assert.equal(io.of('question:reveal').length, 2);
  });

  test('the results do not wait once every phone has handed in what it had', async () => {
    join('sara');
    flow.startGame(io, game);
    flow.closeQuestion(io, game, 0);
    io.of('question:closing').find((m) => m.reply).reply(null);
    await new Promise(setImmediate);
    assert.equal(game.status, 'reveal');
  });

  test('extra time comes too late once the phones have handed in what they had, and the card is kept', () => {
    setup({ settings: { powerupsEnabled: true } });
    const { participant: sara } = join('sara');
    sara.powerups = [{ id: 'card', type: 'extra_time' }];
    flow.startGame(io, game);
    flow.closeQuestion(io, game, 0);
    assert.throws(() => playCard(io, game, sara, 'card'), /Time is up/);
    assert.equal(sara.powerups.length, 1);
    mock.timers.tick(1000);
    assert.equal(game.status, 'reveal');
  });

  test('the clock of a 2X question starts after its intro', () => {
    setup({ questions: [mcq({ multiplier: 2 })] });
    join('sara');
    flow.startGame(io, game);
    assert.ok(game.questionStartedAt - Date.now() > 3000);
    mock.timers.tick(20_000 + 1000);
    assert.equal(game.status, 'question', 'still open: the intro did not cost answer time');
    mock.timers.tick(2250); // the clock runs out here
    mock.timers.tick(1000); // the last call for answers
    assert.equal(game.status, 'reveal');
  });

  test('finishing twice only counts once', () => {
    join('sara');
    flow.startGame(io, game);
    flow.finishGame(io, game);
    flow.finishGame(io, game);
    assert.equal(io.of('game:end').length, 2, 'one for the players, one for the host');
  });
});

describe('phones with a bad connection', () => {
  test('a dropped phone does not hold up everybody who answered', () => {
    const { participant: sara } = join('sara');
    join('omar');
    flow.startGame(io, game);
    people.playerDisconnected(io, game, 'omar');
    mock.timers.tick(3000);
    assert.equal(game.status, 'question');
    flow.submitAnswer(io, game, sara, right(game));
    assert.equal(game.status, 'reveal');
  });

  test('a phone that drops out gets a moment to come back, whoever answers in the meantime', () => {
    const [sara, omar, mina] = ['sara', 'omar', 'mina'].map((name) => join(name));
    flow.startGame(io, game);
    flow.submitAnswer(io, game, sara.participant, right(game));
    people.playerDisconnected(io, game, 'omar');
    flow.submitAnswer(io, game, mina.participant, right(game));
    mock.timers.tick(1000);
    people.joinGame(io, game, io.connect('omar-2'), { token: omar.token });
    mock.timers.tick(5000);
    assert.equal(game.status, 'question', 'back in time: the question is still open');
    people.playerDisconnected(io, game, 'omar-2');
    mock.timers.tick(2900);
    assert.equal(game.status, 'question');
    mock.timers.tick(200);
    assert.equal(game.status, 'reveal', 'gone for good: the room moves on');
  });

  test('a phone that dropped out just before a question opened gets the same moment', () => {
    const [sara] = ['sara', 'omar'].map((name) => join(name).participant);
    flow.startGame(io, game);
    flow.revealQuestion(io, game);
    people.playerDisconnected(io, game, 'omar');
    flow.nextQuestion(io, game, 0);
    flow.submitAnswer(io, game, sara, right(game));
    mock.timers.tick(2900);
    assert.equal(game.status, 'question');
    mock.timers.tick(200);
    assert.equal(game.status, 'reveal');
  });

  test('the token brings the same player back with the score, even while the old connection looks alive', () => {
    const first = join('sara');
    flow.startGame(io, game);
    flow.submitAnswer(io, game, first.participant, right(game));
    const again = people.joinGame(io, game, io.connect('sara-2'), { token: first.token });
    assert.equal(again.participant, first.participant);
    assert.ok(again.participant.score > 0);
    assert.equal(game.participants.size, 1);
  });

  test('a stranger cannot take over a name that is in use', () => {
    join('sara');
    flow.startGame(io, game);
    assert.throws(() => people.joinGame(io, game, io.connect('thief'), { nickname: 'SARA' }), { code: 'NICK_TAKEN' });
  });

  test('two people who pick the same character at the same moment both get in', () => {
    const [a, b] = ['sara', 'omar'].map((name) => join(name, { avatarId: 'fi-wizard' }).participant);
    assert.deepEqual([a.avatarId, b.avatarId], ['fi-wizard', 'fi-wizard']);
  });

  test('a locked phone keeps its place in the lobby for a while, then frees the name', () => {
    join('sara');
    people.playerDisconnected(io, game, 'sara');
    mock.timers.tick(30_000);
    people.dropLobbyGhosts(io, game);
    assert.equal(game.participants.size, 1);
    mock.timers.tick(30_000);
    people.dropLobbyGhosts(io, game);
    assert.equal(game.participants.size, 0);
  });

  test('two people with the same name do not end up in one seat', () => {
    const first = join('mina', { avatarId: 'fi-lion' });
    people.playerDisconnected(io, game, 'mina');
    mock.timers.tick(30_000);
    const second = () => people.joinGame(io, game, io.connect('mina-2'), { nickname: 'Mina', avatarId: 'fi-tiger' });
    assert.throws(second, { code: 'NICK_TAKEN' });
    mock.timers.tick(30_000);
    const { participant } = second();
    assert.notEqual(participant, first.participant);
    assert.deepEqual([participant.avatarId, game.participants.size], ['fi-tiger', 1]);
    assert.throws(() => people.joinGame(io, game, io.connect('mina-1'), { token: first.token, nickname: 'mina' }), { code: 'NICK_TAKEN' });
  });

  test('without late joining, nobody loses the seat they took in time', () => {
    setup({ settings: { allowLateJoin: false } });
    join('sara');
    const omar = join('omar');
    people.playerDisconnected(io, game, 'omar');
    mock.timers.tick(120_000);
    people.dropLobbyGhosts(io, game);
    flow.startGame(io, game);
    assert.throws(() => people.joinGame(io, game, io.connect('late'), { nickname: 'late' }), { code: 'IN_PROGRESS' });
    assert.equal(people.joinGame(io, game, io.connect('omar-2'), { token: omar.token }).participant, omar.participant);
  });

  test('one connection cannot fill the room with invented names', () => {
    join('sara');
    flow.startGame(io, game);
    const phone = io.connect('phone');
    const take = () => { for (let i = 0; i < 50; i += 1) people.joinGame(io, game, phone, { nickname: `name ${i}` }); };
    assert.throws(take, { code: 'FULL' });
    assert.equal(game.participants.size, 11);
  });

  test('sending the same answer again is harmless, answering an old question is refused', () => {
    const { participant: sara } = join('sara');
    join('omar');
    flow.startGame(io, game);
    const answer = right(game);
    flow.submitAnswer(io, game, sara, answer);
    const score = sara.score;
    assert.equal(flow.submitAnswer(io, game, sara, answer).duplicate, true);
    assert.equal(sara.score, score);
    flow.revealQuestion(io, game);
    flow.nextQuestion(io, game, 0);
    assert.throws(() => flow.submitAnswer(io, game, sara, answer), { code: 'CLOSED' });
  });
});

describe('coming back after a restart', () => {
  const live = (status, currentQuestion) => ({
    status, currentQuestion,
    participants: [{ id: 'p1', tokens: ['secret'], nickname: 'sara', avatarId: 'fi-1', score: 900, streak: 1, active: true }],
    answers: { 0: [['p1', { choiceIds: [], correct: true, partial: 1, pointsEarned: 900, responseMs: 100 }]] },
  });

  test('an open question is asked again, with the scores from before it', () => {
    restoreFromSnapshot(game, live('question', 1));
    assert.equal(game.status, 'reveal');
    assert.equal(game.currentQuestion, 0);
    const { participant } = people.joinGame(io, game, io.connect('s'), { token: 'secret' });
    assert.equal(participant.score, 900);
    assert.equal(view.playerSnapshot(game, participant).reveal.pointsEarned, 900);
    flow.nextQuestion(io, game, 0);
    assert.equal(game.currentQuestion, 1);
  });

  test('a restart during the first question goes back to the lobby', () => {
    restoreFromSnapshot(game, live('question', 0));
    assert.equal(game.status, 'lobby');
    assert.equal(game.participants.size, 1);
  });

  test('whoever had already answered the open question does not get its points twice', () => {
    const [sara] = ['sara', 'omar'].map((name) => join(name).participant);
    flow.startGame(io, game);
    flow.submitAnswer(io, game, sara, right(game));
    flow.revealQuestion(io, game);
    flow.nextQuestion(io, game, 0);
    const before = sara.score;
    sara.pendingDoubleOrNothing = true;
    flow.submitAnswer(io, game, sara, right(game));
    assert.ok(sara.score > before);
    const after = newGame();
    restoreFromSnapshot(after, snapshot(game));
    const again = after.participants.get(sara.id);
    assert.deepEqual([again.score, again.streak, again.pendingDoubleOrNothing], [before, 1, true]);
  });

  test('results whose answers were never saved can still be shown and graded', () => {
    setup({ questions: [question('typing', { acceptedAnswers: ['a'] }), mcq()] });
    restoreFromSnapshot(game, { ...live('question', 1), answers: {} });
    flow.regradeTyped(io, game, { text: 'b', correct: true });
    assert.equal(game.status, 'reveal');
  });
});

describe('points', () => {
  test('part of a matching question earns part of the points', () => {
    setup({ questions: [question('match', { pairs: [{ left: '1', right: 'a' }, { left: '2', right: 'b' }, { left: '3', right: 'c' }, { left: '4', right: 'd' }] })] });
    const { participant: sara } = join('sara');
    join('omar');
    flow.startGame(io, game);
    const { lefts, rights } = game.publicQuestion;
    const pair = (left, right) => ({ leftPairId: lefts.find((x) => x.text === left).id, rightPairId: rights.find((x) => x.text === right).id });
    flow.submitAnswer(io, game, sara, { matches: [pair('1', 'a'), pair('2', 'b'), pair('3', 'd'), pair('4', 'c')] });
    assert.equal(sara.score, 500);
  });

  test('a wrong choice earns nothing and is not reported as partly right', () => {
    const { participant: sara } = join('sara');
    join('omar');
    flow.startGame(io, game);
    flow.submitAnswer(io, game, sara, { choiceId: game.quiz.questions[0].choices[1]._id.toString() });
    flow.revealQuestion(io, game);
    const result = view.playerReveal(game, sara);
    assert.deepEqual([result.correct, result.partial, result.pointsEarned], [false, 0, 0]);
  });

  test('uneven teams are compared by their average', () => {
    setup({ settings: { teamMode: true, teams: [{ id: 'red', name: 'Red' }, { id: 'blue', name: 'Blue' }] } });
    for (const [name, teamId, score] of [['r1', 'red', 600], ['r2', 'red', 600], ['r3', 'red', 600], ['b1', 'blue', 1000]]) join(name, { teamId }).participant.score = score;
    assert.deepEqual(view.teamLeaderboard(game).map((t) => [t.id, t.score]), [['blue', 1000], ['red', 600]]);
  });

  test('people with the same score share a place, and the big screen knows where everybody was before', () => {
    const [sara, omar, mina] = ['sara', 'omar', 'mina'].map((name) => join(name).participant);
    [sara.score, omar.score, mina.score] = [300, 500, 300];
    flow.startGame(io, game);
    assert.deepEqual(view.places(game).map(([p, place]) => [p.nickname, place]), [['omar', 1], ['sara', 2], ['mina', 2]]);
    flow.submitAnswer(io, game, sara, right(game));
    flow.revealQuestion(io, game);
    const [first] = view.hostReveal(game).leaderboard;
    assert.deepEqual([first.nickname, first.before, first.score > first.before], ['sara', 300, true]);
    assert.equal(view.playerReveal(game, mina).placement, 3);
  });

  test('somebody who left the lobby for good does not drag the team average down', () => {
    setup({ settings: { teamMode: true, teams: [{ id: 'red', name: 'Red' }, { id: 'blue', name: 'Blue' }] } });
    join('r1', { teamId: 'red' });
    join('ghost', { teamId: 'red' });
    join('b1', { teamId: 'blue' });
    people.playerDisconnected(io, game, 'ghost');
    flow.startGame(io, game);
    assert.equal(view.teamLeaderboard(game).find((t) => t.id === 'red').members, 1);
  });
});

describe('power-up cards', () => {
  const hold = (p, type) => { p.powerups = [{ id: 'card', type }]; };
  const twoPlayers = () => {
    setup({ settings: { powerupsEnabled: true }, questions: [mcq(), mcq()] });
    const a = join('sara').participant;
    const b = join('omar').participant;
    flow.startGame(io, game);
    return [a, b];
  };

  test('extra time works once per question and a refused card is not lost', () => {
    const [a, b] = twoPlayers();
    hold(a, 'extra_time'); hold(b, 'extra_time');
    const before = game.questionStartedAt;
    playCard(io, game, a, 'card');
    assert.equal(game.questionStartedAt, before + 10_000);
    assert.throws(() => playCard(io, game, b, 'card'), /already added/);
    assert.equal(b.powerups.length, 1);
  });

  test('50/50 always leaves a wrong choice standing', () => {
    setup({ settings: { powerupsEnabled: true }, questions: [question('truefalse', { choices: [{ text: 't', correct: true }, { text: 'f', correct: false }] })] });
    const a = join('sara').participant;
    flow.startGame(io, game);
    hold(a, 'fifty_fifty');
    assert.throws(() => playCard(io, game, a, 'card'), /at least 3 choices/);
  });

  test('a second 50/50 on the same question is refused, and works on the next one', () => {
    const [a] = twoPlayers();
    const play = () => { hold(a, 'fifty_fifty'); mock.timers.tick(2000); return playCard(io, game, a, 'card').hiddenChoiceIds.length; };
    assert.equal(play(), 2);
    assert.throws(play, /already used 50\/50/);
    assert.equal(a.powerups.length, 1);
    flow.revealQuestion(io, game);
    flow.nextQuestion(io, game, 0);
    assert.equal(play(), 2);
  });

  test('Double or Nothing says when it is armed, and what it did to the points', () => {
    const half = () => question('multi', { choices: [{ text: 'a', correct: true }, { text: 'b', correct: true }, { text: 'c', correct: false }] });
    setup({ settings: { powerupsEnabled: true }, questions: [mcq(), half(), half()] });
    const a = join('sara').participant;
    const b = join('omar').participant;
    flow.startGame(io, game);
    const pick = (n) => ({ questionIndex: game.currentQuestion, choiceIds: game.quiz.questions[game.currentQuestion].choices.slice(0, n).map((c) => c._id.toString()) });
    const arm = (p) => { hold(p, 'double_or_nothing'); mock.timers.tick(2000); return playCard(io, game, p, 'card').doubleNext; };
    const results = (p) => { const { doubled, partial, pointsEarned } = view.playerReveal(game, p); return { doubled, partial, pointsEarned }; };

    assert.equal(arm(a), true);
    assert.throws(() => arm(a), /already armed/);
    flow.submitAnswer(io, game, a, right(game));
    flow.submitAnswer(io, game, b, right(game));
    assert.equal(results(a).doubled, true);
    assert.equal(results(b).doubled, false);
    assert.equal(results(a).pointsEarned, results(b).pointsEarned * 2);

    flow.nextQuestion(io, game, 0);
    arm(a);
    flow.submitAnswer(io, game, a, pick(1));
    flow.submitAnswer(io, game, b, pick(1));
    assert.deepEqual(results(a), { doubled: true, partial: 0.5, pointsEarned: 0 });
    assert.ok(results(b).pointsEarned > 0);

    flow.nextQuestion(io, game, 1);
    flow.submitAnswer(io, game, a, pick(2));
    flow.submitAnswer(io, game, b, pick(2));
    assert.equal(results(a).doubled, false, 'one card, one answer');
  });
});

describe('fair play', () => {
  test('extra time gives longer to answer, not a better time', () => {
    setup({ settings: { powerupsEnabled: true } });
    const quick = join('sara').participant;
    const slow = join('omar').participant;
    flow.startGame(io, game);
    mock.timers.tick(1500);
    flow.submitAnswer(io, game, quick, right(game));
    slow.powerups = [{ id: 'card', type: 'extra_time' }];
    playCard(io, game, slow, 'card');
    mock.timers.tick(7000);
    flow.submitAnswer(io, game, slow, right(game));
    assert.ok(quick.score > slow.score, `${quick.score} > ${slow.score}`);
    assert.equal(game.reveal.fastest.nickname, 'sara');
  });

  test('somebody who joins late does not pull the team average down', () => {
    setup({ questions: [mcq(), mcq(), mcq(), mcq()], settings: { teamMode: true, teams: [{ id: 'red', name: 'Red' }, { id: 'blue', name: 'Blue' }] } });
    const red = join('r1', { teamId: 'red' }).participant;
    const blue = join('b1', { teamId: 'blue' }).participant;
    flow.startGame(io, game);
    const play = (...players) => {
      for (const p of players) flow.submitAnswer(io, game, p, right(game));
      if (game.status === 'question') flow.revealQuestion(io, game);
      if (game.currentQuestion < 3) flow.nextQuestion(io, game, game.currentQuestion);
    };
    play(red, blue); play(red, blue); play(red, blue);
    const late = join('r2', { teamId: 'red' }).participant;
    play(red, blue, late);
    const [first, second] = view.teamLeaderboard(game).map((t) => t.score);
    assert.ok(Math.abs(first - second) / first < 0.15, `${first} and ${second} stay close`);
  });

  test('an answer the host approves is worth the same as one graded right automatically', () => {
    setup({ questions: [mcq(), question('typing', { acceptedAnswers: ['paris'] })] });
    const [a, b] = [join('sara').participant, join('omar').participant];
    flow.startGame(io, game);
    for (const p of [a, b]) flow.submitAnswer(io, game, p, right(game));
    flow.nextQuestion(io, game, 0);
    flow.submitAnswer(io, game, a, { text: 'Paris' });
    flow.submitAnswer(io, game, b, { text: 'the city of light' });
    flow.regradeTyped(io, game, { text: 'the city of light', correct: true });
    assert.deepEqual([b.score, b.streak], [a.score, a.streak]);
  });

  test('taking back an answer whose points were stolen meanwhile does not go below zero', () => {
    setup({ questions: [question('typing', { acceptedAnswers: ['paris'] })], settings: { powerupsEnabled: true } });
    const [a, b] = [join('sara').participant, join('omar').participant];
    flow.startGame(io, game);
    flow.submitAnswer(io, game, a, { text: 'paris' });
    b.powerups = [{ id: 'card', type: 'steal_points' }];
    playCard(io, game, b, 'card');
    flow.revealQuestion(io, game);
    flow.regradeTyped(io, game, { text: 'paris', correct: false });
    assert.deepEqual([a.score, b.score], [0, 200]);
  });

  test('the host can approve one blank of a fill-in answer, and take it back', () => {
    setup({ questions: [question('fillblank', { blanks: [{ acceptedAnswers: ['الخبز'] }, { acceptedAnswers: ['الخمر'] }] })] });
    const [a, b] = [join('sara').participant, join('omar').participant];
    flow.startGame(io, game);
    flow.submitAnswer(io, game, a, { blanks: ['الخبز', 'الخمر'] });
    flow.submitAnswer(io, game, b, { blanks: ['خبز', 'الخمر'] });
    const half = b.score;
    assert.deepEqual(view.hostReveal(game).breakdown.blanks[0].map((row) => [row.text, row.correct]), [['الخبز', true], ['خبز', false]]);
    flow.regradeTyped(io, game, { blank: 0, text: 'خبز', correct: true });
    assert.deepEqual([b.score, b.streak], [a.score, a.streak]);
    flow.regradeTyped(io, game, { blank: 0, text: 'خبز', correct: false });
    assert.deepEqual([b.score, b.streak], [half, 0]);
    assert.throws(() => flow.regradeTyped(io, game, { blank: 'length', text: '', correct: true }), /graded/);
  });
});

describe('the host stepping in during the results', () => {
  test('renaming or removing somebody redraws the board on the big screen', () => {
    const rude = join('rude').participant;
    const omar = join('omar').participant;
    flow.startGame(io, game);
    for (const p of [rude, omar]) flow.submitAnswer(io, game, p, right(game));
    assert.equal(game.status, 'reveal');
    people.renameParticipant(io, game, rude.id, 'mina');
    const names = () => io.of('reveal:update').at(-1).data.leaderboard.map((p) => p.nickname);
    assert.deepEqual(names().sort(), ['mina', 'omar']);
    people.kickParticipant(io, game, rude.id);
    assert.deepEqual(names(), ['omar']);
    assert.equal(io.of('question:reveal').length, 3, 'the results are not announced again');
  });

  test('a phone that slept through its removal does not walk back in, but its owner may join again', () => {
    const rude = join('rude');
    people.playerDisconnected(io, game, rude.participant.socketId);
    people.kickParticipant(io, game, rude.participant.id);
    assert.throws(() => join('rude', { token: rude.token }), { code: 'REMOVED' });
    assert.equal(game.participants.size, 0);
    assert.notEqual(join('omar').token, rude.token);
  });

  test('somebody who was not there is told so, instead of "time ran out"', () => {
    const sara = join('sara').participant;
    const omar = join('omar').participant;
    flow.startGame(io, game);
    flow.submitAnswer(io, game, sara, right(game));
    flow.revealQuestion(io, game);
    const late = join('late').participant;
    const seen = (p) => { const { answered, missed } = view.playerReveal(game, p); return { answered, missed }; };
    assert.deepEqual(seen(sara), { answered: true, missed: false });
    assert.deepEqual(seen(omar), { answered: false, missed: false });
    assert.deepEqual(seen(late), { answered: false, missed: true });
  });
});
