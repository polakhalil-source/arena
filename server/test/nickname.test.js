import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkNickname } from '../src/utils/nickname.js';

test('ordinary names are accepted', () => {
  for (const name of ['Mina Zidan', 'Mena Ziad', 'Marina Zikry', 'Nazih', 'Nazik', 'Rashita', 'Drape', 'Christina Zizo', 'مينا زيدان', 'لاعب 1', 'Dr. Dickens']) assert.equal(checkNickname(name).ok, true, name);
});

test('offensive ones are not', () => {
  for (const name of ['fuck', 'F u c k', 'MrFuck99', 'shitty', 'Nazi', 'nazis 88', 'a dick', 'b1tch bitch', 'bullshit', 'sluts']) assert.equal(checkNickname(name).ok, false, name);
});

test('length is counted in letters, and invisible characters do not count', () => {
  assert.equal(checkNickname('\u200F\u200Fa').ok, false);
  assert.equal(checkNickname('x'.repeat(3) + 'y'.repeat(40)).ok, false);
  assert.equal(checkNickname('اسم طويل جدا جدا أكثر من عشرين').name.length <= 20, true);
});
