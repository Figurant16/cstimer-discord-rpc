const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../extension/page.js'), 'utf8');

function load(kernelAvailableAfter = 0, props = {}, scrdata = undefined) {
  const posted = [];
  const listeners = {};
  const timers = [];
  const kernel = {
    regListener: (mod, sig, cb) => { listeners[sig] = cb; },
    getProp: (key) => props[key],
  };
  const window = {
    postMessage: (m) => posted.push(m),
    location: { origin: 'https://cstimer.net' },
    scrdata,
  };
  if (kernelAvailableAfter === 0) window.kernel = kernel;
  const ctx = { window, setTimeout: (fn) => timers.push(fn) };
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return { posted, listeners, window, kernel, tick: () => timers.shift()?.() };
}

test('posts averages and the last solve on each avg signal', () => {
  const { posted, listeners } = load();
  listeners.avg('avg', ['ao5: 12.34', 'ao12: 13.00', null, null, null, [[0, 11220], 'R U', '', 1], null]);
  const msg = JSON.parse(JSON.stringify(posted[0]));
  assert.equal(msg.source, 'cstimer-discord-rpc');
  assert.deepEqual(msg.payload, { avg1: 'ao5: 12.34', avg2: 'ao12: 13.00', last: [0, 11220] });
});

const SCRDATA = [
  ['WCA', [['3x3x3', '333', 0], ['4x4x4', '444wca', -40]]],
  ['3x3x3', [['random state (WCA)', '333', 0], ['random move', '333o', 25]]],
  ['3x3x3 Roux', [['LSE &lt;M, U&gt;', 'lsemu', 0]]],
];
const EMPTY = ['ao5: -', 'ao12: -', null, null, null, undefined, null];

test('posts the current event, preferring its WCA name', () => {
  const { posted, listeners } = load(0, { scrType: '333' }, SCRDATA);
  listeners.avg('avg', EMPTY);
  assert.equal(posted[0].payload.event, '3x3x3');
});

test('names a non-WCA scramble type with its group', () => {
  const { posted, listeners } = load(0, { scrType: 'lsemu' }, SCRDATA);
  listeners.avg('avg', EMPTY);
  assert.equal(posted[0].payload.event, 'LSE <M, U> (3x3x3 Roux)');
});

test('omits the event when csTimer has no scramble data', () => {
  const { posted, listeners } = load(0, { scrType: '333' });
  listeners.avg('avg', EMPTY);
  assert.equal(posted[0].payload.event, undefined);
});

test('reposts the stats with the new event when the event changes', () => {
  const props = { scrType: '333' };
  const { posted, listeners } = load(0, props, SCRDATA);
  listeners.avg('avg', ['ao5: 12.34', 'ao12: 13.00', null, null, null, [[0, 11220]], null]);
  props.scrType = '444wca';
  listeners.property('property', ['scrType', '444wca']);
  assert.equal(posted.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(posted[1].payload)),
    { event: '4x4x4', avg1: 'ao5: 12.34', avg2: 'ao12: 13.00', last: [0, 11220] });
});

test('waits for the first stats before posting an event change', () => {
  const { posted, listeners } = load(0, { scrType: '333' }, SCRDATA);
  listeners.property('property', ['scrType', '333']);
  assert.equal(posted.length, 0);
});

test('omits the last solve for an empty session', () => {
  const { posted, listeners } = load();
  listeners.avg('avg', ['ao5: -', 'ao12: -', null, null, null, undefined, null]);
  assert.equal(posted[0].payload.last, undefined);
});

test('waits for kernel before subscribing', () => {
  const h = load(1);
  assert.equal(h.listeners.avg, undefined);
  h.window.kernel = h.kernel;
  h.tick();
  assert.equal(typeof h.listeners.avg, 'function');
});
