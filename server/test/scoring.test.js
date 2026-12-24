import './env.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publicQuestion } from '../src/services/game/views.js';
import { gradeAnswer, normaliseTyped } from '../src/utils/scoring.js';
import { question } from './helpers.js';

test('typed Arabic is accepted however the phone keyboard spells it', () => {
  const same = [
    ['الميلاد الثاني', 'الميلاد الثانى'], ['سبعة', 'سبعه'], ['تذكارًا', 'تذكارا'], ['الإيمان', 'الايمان'], ['٧', '7'], ['  الدم  ', 'الدم'],
    ['مسؤول', 'مسئول'], ['شيء', 'شئ'], ['الملائكة', 'الملايكه'], ['سماء', 'سما'], ['الميرون', 'الميرون.'], ['كفر ناحوم', 'كفر-ناحوم'], ['الخبز والخمر', 'الخبز و الخمر'],
  ];
  for (const [accepted, typed] of same) assert.equal(normaliseTyped(typed), normaliseTyped(accepted), `${typed} = ${accepted}`);
  assert.notEqual(normaliseTyped('الدم'), normaliseTyped('الجسد'));
});

test('signs that change the meaning still count', () => {
  for (const [a, b] of [['5', '-5'], ['A', 'A-'], ['3.5', '35'], ['3.5', '3 5'], ['5%', '5'], ['?', '!']]) assert.notEqual(normaliseTyped(a), normaliseTyped(b), `${a} / ${b}`);
  for (const [a, b] of [['12.5', '١٢٫٥'], ['1000', '1,000'], ['7', '7.']]) assert.equal(normaliseTyped(a), normaliseTyped(b), `${a} = ${b}`);
});

test('an exact-match question stays exact', () => {
  assert.notEqual(normaliseTyped('سبعه', true), normaliseTyped('سبعة', true));
  assert.notEqual(normaliseTyped('paris', true), normaliseTyped('Paris', true));
});

test('tapping everywhere on a picture does not count as finding the spot', () => {
  const q = question('hotspot', { hotspots: [{ x: 40, y: 40, w: 20, h: 20 }] });
  const everywhere = [];
  for (let x = 0; x <= 100; x += 10) for (let y = 0; y <= 100; y += 10) everywhere.push({ x, y });
  assert.equal(gradeAnswer(q, { clicks: everywhere }).correct, false);
  assert.equal(gradeAnswer(q, { clicks: [{ x: 50, y: 50 }] }).correct, true);
});

test('while a question is open, nothing sent to a phone tells the right pairs or the right order', () => {
  const words = ['one', 'two', 'three', 'four', 'five', 'six'];
  const sorting = question('ordering', { items: words.map((text) => ({ text, subtitle: `${text}!` })) });
  const { items } = publicQuestion(sorting, 0, 1);
  const real = sorting.items.map((it) => it._id.toString());
  assert.ok(items.every((it) => !real.includes(it.id) && !it.subtitle));
  assert.equal(gradeAnswer(sorting, { order: words.map((text) => items.find((it) => it.text === text).id) }).correct, true);

  const matching = question('match', { pairs: words.map((text) => ({ left: text, right: `${text}!` })) });
  const { lefts, rights } = publicQuestion(matching, 0, 1);
  assert.ok(lefts.every((l) => !rights.some((r) => r.id === l.id)));
  const pairs = lefts.map((l) => ({ leftPairId: l.id, rightPairId: rights.find((r) => r.text === `${l.text}!`).id }));
  assert.equal(gradeAnswer(matching, { matches: pairs }).correct, true);
});

test('of an answer only what belongs to the question is kept', () => {
  let deep = {};
  for (let i = 0; i < 20_000; i += 1) deep = { deep };
  const hostile = ['constructor', '__proto__', 'x'.repeat(500_000), deep, { toString: 'not a function' }, 7, null];
  const cases = {
    multi: [{ choices: [{ text: 'a', correct: true }, { text: 'b', correct: false }] }, { choiceIds: hostile }],
    ordering: [{ items: [{ text: 'a' }, { text: 'b' }] }, { order: hostile }],
    match: [{ pairs: [{ left: 'a', right: 'b' }] }, { matches: hostile.map((x) => ({ leftPairId: x, rightPairId: x, more: x })) }],
    classify: [{ categories: [{ name: 'a' }], classifyItems: [{ text: 'a', categoryIdx: 0 }] }, { classifications: hostile.map((x) => ({ itemId: x, categoryId: x, more: x })) }],
    mcq: [{ choices: [{ text: 'a', correct: true }] }, { choiceId: 'constructor' }],
  };
  for (const [type, [extra, response]] of Object.entries(cases)) {
    const graded = gradeAnswer(question(type, extra), response);
    assert.ok(JSON.stringify(graded).length < 120, type);
    assert.equal(graded.partial, 0, type);
  }
});

test('nonsense answers are graded as wrong instead of throwing', () => {
  const junk = [null, undefined, {}, { choiceIds: 5, order: 'x', matches: {}, blanks: 1, clicks: 'x', classifications: 7, strokes: {}, text: { a: 1 } }];
  const types = {
    mcq: { choices: [{ text: 'a', correct: true }] }, multi: { choices: [{ text: 'a', correct: true }] }, poll: { choices: [{ text: 'a' }] },
    typing: { acceptedAnswers: ['a'] }, ordering: { items: [{ text: 'a' }, { text: 'b' }] }, match: { pairs: [{ left: 'a', right: 'b' }] },
    fillblank: { blanks: [{ acceptedAnswers: ['a'] }] }, hotspot: { hotspots: [{ x: 1, y: 1, w: 1, h: 1 }] },
    classify: { categories: [{ name: 'a' }], classifyItems: [{ text: 'a', categoryIdx: 0 }] }, draw: {},
  };
  for (const [type, extra] of Object.entries(types)) {
    for (const response of junk) assert.equal(gradeAnswer(question(type, extra), response).correct, false, type);
  }
});
