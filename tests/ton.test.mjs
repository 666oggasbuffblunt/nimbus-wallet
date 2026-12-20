// Сверка самописных примитивов с официальной @ton/core.
// Запуск: cd tests && npm i @ton/core @ton/crypto && node ton.test.mjs
import assert from 'node:assert/strict';
import { Address, beginCell, Cell } from '@ton/core';
import * as T from '../webapp/js/ton.js';

const raw = '0:' + 'ab'.repeat(16) + '0123456789abcdef'.repeat(2);
const A = Address.parse(raw);
let n = 0;
const ok = (name) => { n++; console.log('✓', name); };

// Адреса
for (const testOnly of [false, true]) for (const bounceable of [false, true]) {
  const theirs = A.toString({ urlSafe: true, testOnly, bounceable });
  assert.equal(T.toFriendly(raw, { testOnly, bounceable }), theirs);
  const p = T.parseAddress(theirs);
  assert.equal(p.bounceable, bounceable); assert.equal(p.testOnly, testOnly);
  assert.equal(T.toRaw(theirs), raw);
  // non-url-safe base64 тоже принимаем
  assert.equal(T.toRaw(A.toString({ urlSafe: false, testOnly, bounceable })), raw);
}
const mc = Address.parse('-1:' + '33'.repeat(32));
assert.equal(T.toFriendly('-1:' + '33'.repeat(32), { bounceable: true }), mc.toString({ bounceable: true }));
assert.equal(T.parseAddress(mc.toString()).workchain, -1);
ok('адреса совпадают с @ton/core (4 флага + masterchain)');

const bad = A.toString().slice(0, 47) + (A.toString().endsWith('A') ? 'B' : 'A');
assert.equal(T.isValidAddress(bad), false);
assert.equal(T.isValidAddress('hello'), false);
ok('битые адреса отклоняются');

// Суммы
assert.equal(T.parseUnits('1.5'), 1500000000n);
assert.equal(T.parseUnits('0,000000001'), 1n);
assert.equal(T.parseUnits('12', 6), 12000000n);
assert.throws(() => T.parseUnits('1.0000000001'));
assert.throws(() => T.parseUnits('abc'));
assert.equal(T.formatUnits(1500000000n), '1.5');
assert.equal(T.formatUnits(1234567000000000n, 9, 2), '1\u2009234\u2009567');
ok('parseUnits / formatUnits');

// Комментарии: короткий, кириллица, длинный (snake с ref'ами)
for (const text of ['hi', 'Привет, это тест 🚀', 'x'.repeat(400)]) {
  let theirs;
  if (text.length > 123) {
    // эталон snake: собираем вручную через @ton/core
    const bytes = Buffer.from(text);
    const chunks = [bytes.subarray(0, 123)];
    for (let o = 123; o < bytes.length; o += 127) chunks.push(bytes.subarray(o, o + 127));
    let tail = null;
    for (let i = chunks.length - 1; i >= 0; i--) {
      const b = beginCell(); if (i === 0) b.storeUint(0, 32); b.storeBuffer(chunks[i]); if (tail) b.storeRef(tail); tail = b.endCell();
    }
    theirs = tail;
  } else theirs = beginCell().storeUint(0, 32).storeStringTail(text).endCell();
  const mine = T.commentPayload(text);
  assert.equal(mine, theirs.toBoc().toString('base64'));
  // и обратно читается
  const parsed = Cell.fromBase64(mine).beginParse(); parsed.loadUint(32);
  assert.equal(parsed.loadStringTail(), text);
}
ok('BOC комментариев байт-в-байт как у @ton/core');

// Перевод жетона
const to = Address.parse('0:' + '11'.repeat(32));
const resp = Address.parse('0:' + '22'.repeat(32));
for (const comment of [undefined, 'за кофе ☕']) {
  const theirs = beginCell()
    .storeUint(0x0f8a7ea5, 32).storeUint(42n, 64).storeCoins(123456789n)
    .storeAddress(to).storeAddress(resp).storeBit(0).storeCoins(1n);
  if (comment) theirs.storeBit(1).storeRef(beginCell().storeUint(0, 32).storeStringTail(comment).endCell());
  else theirs.storeBit(0);
  const mine = T.jettonTransferPayload({ amount: 123456789n, to: to.toString(), responseTo: resp.toRawString(), comment, queryId: 42n });
  assert.equal(mine, theirs.endCell().toBoc().toString('base64'));
}
ok('BOC jetton transfer байт-в-байт как у @ton/core');

// QR-ссылки
const fr = A.toString({ testOnly: true, bounceable: false });
assert.deepEqual(T.parseTonLink(`ton://transfer/${fr}?amount=1000&text=hey`), { address: fr, amount: '1000', text: 'hey', jetton: undefined });
assert.deepEqual(T.parseTonLink(fr), { address: fr });
assert.equal(T.parseTonLink('nope'), null);
ok('ton:// ссылки');

console.log(`\nВсе проверки пройдены: ${n}`);
