import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ARABIC, COUNTED, FROM_SERVER, TEAMS } from '../src/lib/arabic.js';
import { relay, say, useLanguage } from '../src/lib/i18n.js';
import { TYPE_LABELS } from '../src/lib/questionTypes.js';
import { counted, teamName } from '../src/lib/words.js';
import { TYPE_HELP } from '../src/pages/quiz/questionModel.js';

const read = (folder) => {
  const root = fileURLToPath(new URL(folder, import.meta.url));
  return fs.readdirSync(root, { recursive: true }).filter((f) => /\.jsx?$/.test(f) && !/seed/.test(f)).map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
};
const client = read('../src');
const server = read('../../server/src');
const STRING = String.raw`('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\x60(?:[^\x60\\]|\\.)*\x60)`;
const strings = (code, before) => [...code.matchAll(new RegExp(before + STRING, 'g'))].map((m) => m[1].slice(1, -1));
const places = (text) => (text.match(/\{\w+\}/g) || []).sort();
const inArabic = () => useLanguage.setState({ language: 'ar' });
const plain = (text) => text.replace(/[\u2066-\u2069]/g, '');
afterEach(() => useLanguage.setState({ language: 'en' }));

test('every text of the interface has an Arabic one', () => {
  const calls = [...client.matchAll(/\bsay(?:With)?\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)].map((m) => m[1]);
  // The first argument, which can be a choice between two texts: say(won ? 'YOU WON!' : 'Game Over!')
  const texts = calls.flatMap((call) => strings(call.split(/,\s*\{(?!\w+\})/)[0], '(?:^|[?:]\\s*)'));
  const lists = strings(client, String.raw`\b(?:label|title|desc|hint|rule): `).concat(Object.values(TYPE_LABELS), Object.values(TYPE_HELP));
  // Lists whose entries reach say() through a variable
  const named = [...client.matchAll(/const (?:TITLES|LABELS|COLORS|MULTIPLIERS|COLOR_NAMES|SIZE_NAMES) = ([^;]*);/g), ...client.matchAll(/say\((\[[^\]]*\])\[/g)].flatMap((m) => strings(m[1], ''))
    .concat(strings(client, String.raw`\[\[`), fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/<title>(.*)<\/title>/)[1]).filter((text) => !/^[/#]/.test(text));
  assert.ok(named.length > 30, `only found ${named.length} in lists`);
  const errors = strings(client, String.raw`(?:Error\(|\|\| )`).filter((text) => / /.test(text)); // translated when they are drawn
  assert.ok(errors.length > 5, `only found ${errors.length} errors`);
  assert.ok(texts.length > 300, `only found ${texts.length}`);
  assert.deepEqual([...new Set([...texts, ...lists, ...named, ...errors])].filter((text) => /[A-Za-z]{2}/.test(text) && !ARABIC[text]), []);
});

test('everything the server says has an Arabic one', () => {
  const said = [
    ...strings(server, String.raw`GameError\(`), ...strings(server, String.raw`\b(?:error|message|reason|name|desc): `), ...strings(server, String.raw`tellHost\(io, game, '\w+', `),
    ...strings(server, String.raw`message: [^'"\x60\n]*\? `), ...strings(server, String.raw`message: [^'"\x60\n]*\? '[^']*' : `), ...strings(server, String.raw`const REMOVED = `),
    ...strings(server, String.raw`regex\([^\n]*?/, `), ...strings(server, String.raw`const taken = inLobby \? `), ...strings(server, String.raw`const taken = inLobby \? '[^']*' : `),
  ].filter((text) => /^[+\w$].*[a-z]{2}/.test(text) && !text.startsWith('Required in production'));
  assert.ok(said.length > 90, `only found ${said.length}`);
  inArabic();
  const filled = [...new Set(said)].map((text) => text.replace(/\$\{(?:[^{}]|\{[^}]*\})*\}/g, '12'));
  assert.deepEqual(filled.filter((text) => relay(text) === text && text !== '50/50'), []);
});

test('both languages have the same places to fill in', () => {
  for (const [english, arabic] of Object.entries({ ...ARABIC, ...FROM_SERVER })) assert.deepEqual(places(arabic), places(english), english);
});

test('a finished sentence from the server keeps its names and numbers', () => {
  assert.equal(relay('Mina stole 200 points from you'), 'Mina stole 200 points from you');
  inArabic();
  assert.equal(plain(relay('مينا stole 200 points from you')), 'سرقة! انتقلت 200 نقطة منك إلى مينا');
  assert.equal(plain(relay('You stole 50 points from Abo Kyrillos')), 'سرقت 50 نقطة من Abo Kyrillos');
  assert.equal(plain(relay('$& (x) stole 50 points from مريم')), 'سرقة! انتقلت 50 نقطة من مريم إلى $& (x)');
  assert.equal(relay('Something nobody has translated'), 'Something nobody has translated');
  assert.equal(relay(undefined), undefined);
});

test('nouns follow their number', () => {
  assert.deepEqual([1, 2, 1200].map((n) => counted(n, 'player')), ['1 player', '2 players', '1,200 players']);
  inArabic();
  assert.deepEqual([0, 1, 2, 3, 11, 100].map((n) => counted(n, 'player')), ['0 لاعب', 'لاعب واحد', 'لاعبان', '3 لاعبين', '11 لاعبًا', '100 لاعب']);
  for (const [, noun] of client.matchAll(/counted\([^\n]*?, '(\w+)'\)/g)) assert.ok(COUNTED[noun], noun);
});

test('the teams of the server are translated, and any other name stays', () => {
  inArabic();
  const [, list] = server.match(/\[('Red'[^\]]*)\]/);
  for (const name of strings(list, '')) assert.ok(TEAMS[name], name);
  assert.equal(teamName({ name: 'Red' }), 'الأحمر');
  assert.equal(teamName({ name: 'Saint Mark' }), 'Saint Mark');
});
