import assert from 'node:assert/strict';
import { parseAlert, parseAmount, resolvePair, shouldFire, armState, formatPrice } from '../src/alerts.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };

console.log('alert language');
t('ascii, spaced operator',      () => assert.deepEqual(parseAlert('/alert btc > 68000'), { pair: 'btc', direction: 'above', threshold: 68000 }));
t('word operator and k suffix',  () => assert.deepEqual(parseAlert('btc above 68k'),      { pair: 'btc', direction: 'above', threshold: 68000 }));
t('operator glued to number',    () => assert.deepEqual(parseAlert('sol >180'),            { pair: 'sol', direction: 'above', threshold: 180 }));
t('decimal with k',              () => assert.deepEqual(parseAlert('eth < 2.5k'),          { pair: 'eth', direction: 'below', threshold: 2500 }));
t('suffix as its own word',      () => assert.deepEqual(parseAlert('/alert btc above 68 k'), { pair: 'btc', direction: 'above', threshold: 68000 }));
t('under is below',              () => assert.deepEqual(parseAlert('doge under 0.5'),      { pair: 'doge', direction: 'below', threshold: 0.5 }));
t('thousands separator',         () => assert.equal(parseAmount('68,500'), 68500));
t('million suffix',              () => assert.equal(parseAmount('1.2m'), 1200000));
t('rejects zero',                () => assert.equal(parseAmount('0'), null));
t('pair aliases',                () => assert.equal(resolvePair('ETHUSDT'), 'eth'));
t('pair by full name',           () => assert.equal(resolvePair('bitcoin'), 'btc'));
t('unknown pair',                () => assert.deepEqual(parseAlert('nonsense'),  { error: 'pair' }));
t('missing direction',           () => assert.deepEqual(parseAlert('/alert btc'), { error: 'direction' }));
t('missing threshold',           () => assert.deepEqual(parseAlert('/alert btc above'), { error: 'threshold' }));
t('empty command',               () => assert.deepEqual(parseAlert('/alert'), { error: 'usage' }));

console.log('firing');
const a = { pair: 'btc', direction: 'above', threshold: 100, armed: false };
t('does not fire while unarmed', () => assert.equal(shouldFire(a, 150), false));
t('arms below the threshold',    () => assert.equal(armState(a, 90), true));
t('fires once armed',            () => assert.equal(shouldFire({ ...a, armed: true }, 150), true));
t('stays quiet below',           () => assert.equal(shouldFire({ ...a, armed: true }, 90), false));
t('ignores a missing price',     () => assert.equal(shouldFire({ ...a, armed: true }, NaN), false));

console.log('formatting');
t('large price has no decimals', () => assert.equal(formatPrice(43908.4), '$43,908'));
t('small price keeps precision', () => assert.equal(formatPrice(0.0459), '$0.0459'));
t('missing price is a dash',     () => assert.equal(formatPrice(undefined), '—'));

console.log(`\n${n} passed`);
