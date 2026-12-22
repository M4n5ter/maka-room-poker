import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import pokerSpace, { decodeChipDragDatagram, encodeChipDragDatagram } from '../dist/room.host.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let modInstanceSeq = 0;
function loadBuiltUiWithMockNsh({ autoMountBridge = null, initialNshLocale = 'en' } = {}) {
  const uiCode = fs.readFileSync(path.join(ROOT, 'dist', 'room.ui.js'), 'utf8');

  // Guard against regressions back to invalid browser/non-NSH APIs.
  assert.equal(/\bAnimatedNode\b/.test(uiCode), false, 'dist/room.ui.js must not reference AnimatedNode');
  assert.equal(/\bSound\b/.test(uiCode), false, 'dist/room.ui.js must not reference Sound');
  assert.equal(/\bonDraw\b/.test(uiCode), false, 'dist/room.ui.js must use Canvas draw(cx, size), not onDraw');
  assert.equal(/\bonPointer(?:Down|Move|Up)\b/.test(uiCode), false, 'dist/room.ui.js must use NSH press/mouse/touch events');

  const cleanups = [];
  const mounted = [];
  const effects = [];

  const shim = `
const __state = globalThis.__testNshState;
function signal(init) {
  let v = init;
  const fn = () => v;
  fn.set = (next) => {
    v = next;
    for (const run of __state.effects) run();
  };
  return fn;
}
function computed(fn) { return fn; }
function effect(fn) {
  __state.effects.push(fn);
  fn();
}
function cleanup(fn) { __state.cleanups.push(fn); }
function locale() { return __state.locale; }
function mount(comp, props) {
  const tree = comp(props || {});
  __state.mounted.push(tree);
  return () => {};
}
const View = 'View';
const Text = 'Text';
const Canvas = 'Canvas';
const __tagMap = { view: 'View', text: 'Text', canvas: 'Canvas' };
function element(tag) {
  return { type: __tagMap[tag] ?? tag, props: { children: [] } };
}
function text(val) { return String(val ?? ''); }
function prop(el, key, value) { el.props[key] = value; }
function bindProp(el, key, fn) {
  effect(() => { el.props[key] = fn(); });
}
function append(parent, child) {
  if (child !== null && child !== undefined && child !== false) parent.props.children.push(child);
}
function insert(parent, child) {
  if (child !== null && child !== undefined && child !== false) parent.props.children.push(child);
}
function component(comp, props) {
  if (typeof comp === 'function') return comp(props || {});
  return { type: __tagMap[comp] ?? comp, props: { ...(props || {}), children: [] } };
}
function setup() {}
const rt = { target() {}, element, text, prop, bindProp, append, insert, component, setup };
`;

  const rewritten = uiCode
    .replace(/^import\s+\*\s+as\s+rt\s+from\s+['"]nsh:rt['"];?\n?/gm, '')
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+['"]nsh:rt['"];?\n?/gm, '')
    .replace(/^import\s+[\s\S]*?from\s+['"]nsh['"];?/m, shim);
  globalThis.__testNshState = { cleanups, mounted, effects, locale: initialNshLocale };
  if (autoMountBridge) {
    globalThis.SpaceBridge = autoMountBridge;
  } else {
    delete globalThis.SpaceBridge;
  }

  const modUrl = 'data:text/javascript;base64,' + Buffer.from(`// instance-${++modInstanceSeq}\n` + rewritten, 'utf8').toString('base64');
  return import(modUrl).then((uiMod) => ({
    uiMod,
    mounted,
    dispose() {
      for (const fn of cleanups) fn();
      delete globalThis.__testNshState;
      delete globalThis.SpaceBridge;
    },
  }));
}

function walkTree(node, visitor) {
  if (typeof node === 'function') return walkTree(node(), visitor);
  if (Array.isArray(node)) {
    for (const item of node) walkTree(item, visitor);
    return;
  }
  if (node && typeof node === 'object' && node.props) {
    visitor(node);
    walkTree(node.props.children, visitor);
  }
}

function collectTexts(node, out = []) {
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (typeof node === 'function') return collectTexts(node(), out);
  if (Array.isArray(node)) {
    for (const item of node) collectTexts(item, out);
    return out;
  }
  if (node && typeof node === 'object' && node.props) {
    collectTexts(node.props.children, out);
  }
  return out;
}

test('dist/room.ui.js auto-mounts via top-level mount(), uses real NSH Canvas/onLayout/gestures, has zero style thunks, and locks double-clicks', async () => {
  const sentMessages = [];
  const sentBinaries = [];
  let onMsgHandler = null;
  let onBinHandler = null;

  const bridge = {
    postMessage(m) { sentMessages.push(m); },
    onMessage(fn) { onMsgHandler = fn; return () => { onMsgHandler = null; }; },
    postBinary(b) { sentBinaries.push(b); },
    onBinary(fn) { onBinHandler = fn; return () => { onBinHandler = null; }; },
  };

  const harness = await loadBuiltUiWithMockNsh({ autoMountBridge: bridge, initialNshLocale: 'en' });
  try {
    // Top-level mount() must have mounted automatically when SpaceBridge is present.
    assert.equal(harness.mounted.length, 1);
    const rootTree = harness.mounted[0];
    assert.equal(rootTree.type, 'View');
    assert.deepEqual(sentMessages[0], { type: 'ready' });

    const runtime = pokerSpace.createRuntime({
      roomId: 'r-ui',
      spaceId: 'poker',
      config: { seed: 11, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
    });
    const p0 = { seatId: 's0', actorId: 'a0', memberId: 'm0', displayName: 'M4n5ter', kind: 'human' };
    const p1 = { seatId: 's1', actorId: 'a1', memberId: 'm1', displayName: 'Claude', kind: 'agent' };
    runtime.join(p0);
    runtime.join(p1);
    runtime.act('s0', { action: 'sit_down' });
    runtime.act('s1', { action: 'sit_down' });
    runtime.act('s0', { action: 'start_hand' });
    const snap = runtime.observe('s0');

    onMsgHandler(snap);
    onBinHandler(encodeChipDragDatagram({ seatIdx: 1, x: 0.5, y: 0.5, amount: 120, dragging: true }));

    let canvasDrawCalled = false;
    let stageLayoutHandler = null;
    let dragPuckNode = null;
    let callBtnNode = null;

    walkTree(rootTree, (node) => {
      // Strictly forbid style thunks or function values inside style objects.
      if (node.props.style !== undefined) {
        assert.equal(typeof node.props.style, 'object', 'style prop must be a plain object, never a function');
        for (const [k, v] of Object.entries(node.props.style)) {
          assert.notEqual(typeof v, 'function', `style.${k} must not be a thunk function`);
        }
      }
      if (node.type === 'Canvas') {
        assert.equal(typeof node.props.draw, 'function', 'Canvas must provide draw(cx, size)');
        const fakeCtx = {
          fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
          font: '', textAlign: 'left', textBaseline: 'alphabetic', shadowColor: '', shadowBlur: 0,
          save() {}, restore() {}, clearRect() {}, beginPath() {}, closePath() {},
          moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, ellipse() {},
          rect() {}, fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, fillText() {},
          setLineDash() {}, createRadialGradient() { return { addColorStop() {} }; },
        };
        node.props.draw(fakeCtx, { width: 960, height: 560 });
        canvasDrawCalled = true;
      }
      if (typeof node.props.onLayout === 'function') {
        stageLayoutHandler = node.props.onLayout;
      }
      if (typeof node.props.onPressDown === 'function') {
        dragPuckNode = node;
      }
      if (typeof node.props.onPress === 'function') {
        const label = collectTexts(node).join('');
        if (label.startsWith('Call ')) callBtnNode = node;
      }
    });

    assert.equal(canvasDrawCalled, true);
    assert.ok(stageLayoutHandler, 'Stage View must expose onLayout({ bounds })');
    assert.ok(dragPuckNode, 'Chip drag puck must expose onPressDown/onTouchStart');
    assert.ok(callBtnNode, 'Call button should be rendered on acting seat turn');

    // Feed real NSH onLayout({ bounds: { origin, size } }) coordinates and test unified pagePosition drag -> drop into pot.
    stageLayoutHandler({ bounds: { origin: { x: 0, y: 44 }, size: { width: 1000, height: 500 } } });
    dragPuckNode.props.onPressDown({ pagePosition: { x: 800, y: 580 } });
    rootTree.props.onMouseMove({ pagePosition: { x: 500, y: 294 } }); // y = 44 + 250 -> ny = 0.50 (pot zone)
    rootTree.props.onMouseUp({ pagePosition: { x: 500, y: 294 } });

    assert.ok(sentBinaries.length >= 2, 'Expected start + end binary chip-drag datagrams');
    const firstFrame = decodeChipDragDatagram(sentBinaries[0]);
    const endFrame = decodeChipDragDatagram(sentBinaries[sentBinaries.length - 1]);
    assert.equal(firstFrame.dragging, true);
    assert.equal(endFrame.dragging, false);
    assert.ok(Math.abs(endFrame.x - 0.5) < 0.01 && Math.abs(endFrame.y - 0.5) < 0.01);

    // Drop committed an action; rapid second click while in-flight must be blocked by pendingAction lock.
    const actionsAfterDrop = sentMessages.filter((m) => m.type === 'action');
    assert.equal(actionsAfterDrop.length, 1);
    callBtnNode.props.onPress();
    assert.equal(sentMessages.filter((m) => m.type === 'action').length, 1, 'Pending lock must prevent double-click');

    // Action result unlocks buttons, and host_context switches locale dynamically to zh-CN.
    onMsgHandler({ type: 'action_result', requestId: actionsAfterDrop[0].requestId, ok: true });
    onMsgHandler({ type: 'host_context', locale: 'zh-CN' });
    const zhTexts = collectTexts(rootTree).join(' | ');
    assert.ok(zhTexts.includes('弃牌'), `Expected zh-CN UI text, got: ${zhTexts}`);
    assert.ok(zhTexts.includes('翻牌前'), `Expected zh-CN phase label, got: ${zhTexts}`);
  } finally {
    harness.dispose();
  }
});

test('dist/room.ui.js runs zero idle timers when table is in lobby with no active ghost drags', async () => {
  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;
  let activeIntervals = 0;
  const handles = new Map();
  let nextId = 1;
  globalThis.setInterval = (fn, ms) => {
    const id = nextId++;
    activeIntervals++;
    handles.set(id, { fn, ms });
    return id;
  };
  globalThis.clearInterval = (id) => {
    if (handles.delete(id)) activeIntervals--;
  };

  let onMsg = null;
  const bridge = {
    postMessage() {},
    onMessage(fn) { onMsg = fn; return () => {}; },
    postBinary() {},
    onBinary() { return () => {}; },
  };
  const harness = await loadBuiltUiWithMockNsh({ autoMountBridge: bridge });
  try {
    // Before snapshot arrives, actingSeatIdx is undefined/null -> no idle timer running.
    assert.equal(activeIntervals, 0);

    const runtime = pokerSpace.createRuntime({ roomId: 'r-idle', spaceId: 'poker', config: { seed: 2 } });
    const p0 = { seatId: 's0', actorId: 'a0', memberId: 'm0', displayName: 'A', kind: 'human' };
    const p1 = { seatId: 's1', actorId: 'a1', memberId: 'm1', displayName: 'B', kind: 'agent' };
    runtime.join(p0);
    runtime.join(p1);
    runtime.act('s0', { action: 'sit_down' });
    runtime.act('s1', { action: 'sit_down' });

    // Waiting lobby: actingSeatIdx === null -> still 0 timers!
    onMsg(runtime.observe('s0'));
    assert.equal(activeIntervals, 0);

    // Active hand: actingSeatIdx !== null -> 1 animation timer starts.
    runtime.act('s0', { action: 'start_hand' });
    onMsg(runtime.observe('s0'));
    assert.equal(activeIntervals, 1);

    // Hand finishes (fold -> showdown, actingSeatIdx === null) -> timer stops immediately!
    const actorIdx = runtime.observe('s0').view.actingSeatIdx;
    runtime.act(actorIdx === 0 ? 's0' : 's1', { action: 'fold' });
    onMsg(runtime.observe('s0'));
    assert.equal(activeIntervals, 0);
  } finally {
    harness.dispose();
    globalThis.setInterval = origSetInterval;
    globalThis.clearInterval = origClearInterval;
  }
});
