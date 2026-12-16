import test from 'node:test';
import assert from 'node:assert/strict';
import { loadingMessageIndex, loadingMessages, LOADING_MESSAGE_INTERVAL_MS } from '../src/features/loading/loadingMessages.ts';

test('loading messages change every three seconds and wrap after all twenty lines', () => {
  assert.equal(LOADING_MESSAGE_INTERVAL_MS, 3000);
  assert.equal(loadingMessages.length, 20);
  assert.equal(loadingMessageIndex(0), 0);
  assert.equal(loadingMessageIndex(2999), 0);
  assert.equal(loadingMessageIndex(3000), 1);
  assert.equal(loadingMessageIndex(59999), 19);
  assert.equal(loadingMessageIndex(60000), 0);
  assert.equal(loadingMessageIndex(63000), 1);
  assert.equal(loadingMessageIndex(-1), 0);
  assert.equal(loadingMessages[0], '正在預熱章魚燒烤盤');
  assert.equal(loadingMessages[19], '正在為冒險增添風味');
  assert.equal(loadingMessages.some(line => /[.…]$/.test(line)), false);
});
