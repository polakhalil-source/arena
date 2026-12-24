import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addBlank, changeType, emptyQuestion, emptyQuiz, findProblem, toPayload, withPrompt } from '../src/pages/quiz/questionModel.js';

const fill = (prompt, ...answers) => ({ ...emptyQuestion('fillblank'), prompt, blanks: answers.map((a) => ({ acceptedAnswers: [a] })) });
const edit = (q, prompt) => ({ ...q, ...withPrompt(q, prompt) });
const answersOf = (q) => q.blanks.map((b) => b.acceptedAnswers[0]);

test('each blank keeps its own answers when another one goes', () => {
  const q = fill('نتناول ___ الرب و___ الكريم', 'جسد', 'دمه');
  assert.deepEqual(answersOf(edit(q, 'نتناول جسد الرب و___ الكريم')), ['دمه']);
  assert.deepEqual(answersOf(edit(q, 'نتناول ___ الرب ودمه الكريم')), ['جسد']);
});

test('a new blank gets its place among the others', () => {
  const q = fill('a ___ c', 'one');
  assert.deepEqual(answersOf(edit(q, '___ a ___ c')), ['', 'one']);
  assert.deepEqual(answersOf(edit(q, 'a ___ c ___')), ['one', '']);
});

test('an underscore deleted by mistake and typed again brings the answers back', () => {
  const q = fill('a ___ b ___', 'one', 'two');
  const slip = edit(q, 'a __ b ___');
  assert.deepEqual(answersOf(slip), ['two']);
  assert.deepEqual(answersOf(edit(slip, 'a ___ b ___')), ['one', 'two']);
});

test('the blank button works at the cursor and on a selected word', () => {
  const q = fill('The capital is Paris.');
  const at = q.prompt.indexOf('Paris');
  const hidden = addBlank(q, at, at + 5).change;
  assert.equal(hidden.prompt, 'The capital is ___.');
  assert.deepEqual(answersOf(hidden), ['Paris']);
  assert.equal(addBlank(q, at, at + 6).change.prompt, 'The capital is ___', 'a selection that includes the full stop');
  assert.equal(addBlank(fill('سر'), 2, 2).change.prompt, 'سر ___');
  assert.equal(addBlank(fill('a b'), 2, 2).change.prompt, 'a ___ b');
  const second = addBlank(fill('a ___ b', 'one'), 7, 7).change;
  assert.deepEqual([second.prompt, answersOf(second)], ['a ___ b ___', ['one', '']]);
});

test('the wrong type chosen by mistake costs nothing', () => {
  const q = { ...emptyQuestion('mcq'), prompt: 'ما هو؟', timeLimitSec: 45, choices: ['a', 'b', 'c', 'd'].map((text, i) => ({ text, correct: i === 2 })) };
  for (const type of ['match', 'poll', 'truefalse', 'fillblank', 'slide', 'classify']) {
    const back = changeType(changeType(q, type), 'mcq');
    assert.deepEqual([back.prompt, back.choices, back.timeLimitSec, back.points], [q.prompt, q.choices, 45, 1000], type);
  }
  assert.equal(changeType(q, 'fillblank').prompt, 'ما هو؟');
  assert.equal(changeType(emptyQuestion('mcq'), 'draw').timeLimitSec, 60, 'the usual time of the new type');
});

test('several right answers survive a visit to a type that has only one', () => {
  const marked = (q) => q.choices.map((c) => c.correct);
  const multi = { ...emptyQuestion('multi'), choices: ['a', 'b', 'c'].map((text, i) => ({ text, correct: i > 0 })) };
  const single = changeType(multi, 'mcq');
  assert.deepEqual(marked(single), [false, true, false]);
  assert.deepEqual(changeType(single, 'multi').choices, multi.choices);
  const moved = { ...single, choices: single.choices.map((c, i) => ({ ...c, correct: i === 0 })) };
  assert.deepEqual(marked(changeType(moved, 'multi')), [true, false, false], 'a new decision stands');
  const longer = { ...single, choices: [...single.choices, { text: 'd', correct: false }] };
  assert.deepEqual(marked(changeType(longer, 'multi')), [false, true, true, false], 'a choice that came later is a wrong one');
});

test('only what belongs to the chosen type is saved', () => {
  const typed = { ...emptyQuestion('mcq'), prompt: 'q', choices: [{ text: 'a', correct: true }, { text: 'b', correct: false }] };
  const [saved] = toPayload({ ...emptyQuiz(), questions: [changeType(typed, 'typing')] }).questions;
  assert.deepEqual(saved.choices, []);
  for (const key of ['uid', 'aside', 'removed']) assert.equal(key in saved, false, key);
});

test('a quiz with something missing says where', () => {
  const quiz = { ...emptyQuiz(), title: 'Quiz', questions: [fill('no blank here')] };
  assert.deepEqual(findProblem(quiz), { message: 'Question 1: add at least one blank to the sentence', index: 0 });
});
