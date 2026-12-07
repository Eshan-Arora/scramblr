import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTypedTime } from '../src/lib/typed-time.ts';

test('compact solve times use minute, second and hundredth positions', () => {
  for (const [input, ms] of [
    ['1', 10], ['91', 910], ['891', 8910], ['1234', 12340],
    ['10000', 60000], ['12345', 83450], ['100001', 600010], ['00891', 8910],
    ['8.91', 8910], ['1:23.45', 83450], ['1:00', 60000], ['12.3', 12300]
  ] as const) assert.equal(parseTypedTime(input), ms, input);
});

test('invalid solve entries cannot become ledger records', () => {
  for (const input of ['', '000', 'abc', '-8', '1:60.00', '1.234', '9'.repeat(30)]) {
    assert.equal(parseTypedTime(input), undefined, input);
  }
});
