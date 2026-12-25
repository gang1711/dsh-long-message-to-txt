/* Offline behavior harness for client.js. It exercises the real component with a tiny hook/runtime shim. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function makeReactRuntime(Component) {
  let hooks = [];
  let cursor = 0;
  let pendingEffects = [];
  let props = null;
  let rerenderQueued = false;
  const equalDeps = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const render = () => {
    if (props === null) return null;
    cursor = 0;
    pendingEffects = [];
    const output = Component(props);
    const effects = pendingEffects;
    pendingEffects = [];
    for (const effect of effects) {
      const previous = hooks[effect.index];
      if (previous && typeof previous.cleanup === 'function') previous.cleanup();
      const cleanup = effect.callback();
      hooks[effect.index] = { ...previous, deps: effect.deps, cleanup };
    }
    return output;
  };
  const schedule = () => {
    if (rerenderQueued || props === null) return;
    rerenderQueued = true;
    queueMicrotask(() => { rerenderQueued = false; render(); });
  };
  const React = {
    Fragment: Symbol('Fragment'),
    createElement(type, elementProps, ...children) {
      return { type, props: { ...(elementProps || {}), children: children.length <= 1 ? children[0] : children } };
    },
    useState(initial) {
      const i = cursor++;
      if (!(i in hooks)) hooks[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [hooks[i].value, (next) => { hooks[i].value = typeof next === 'function' ? next(hooks[i].value) : next; schedule(); }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in hooks)) hooks[i] = { current: initial };
      return hooks[i];
    },
    useCallback(callback, deps) {
      const i = cursor++;
      if (!(i in hooks) || !equalDeps(hooks[i].deps, deps)) hooks[i] = { callback, deps };
      return hooks[i].callback;
    },
    useEffect(callback, deps) {
      const i = cursor++;
      const previous = hooks[i];
      if (!(i in hooks)) hooks[i] = { deps: undefined, cleanup: undefined };
      if (!previous || deps === undefined || !equalDeps(previous.deps, deps)) {
        pendingEffects.push({ index: i, callback, deps: deps === undefined ? undefined : [...deps] });
      }
    },
  };
  return {
    React,
    mount(initialProps) { props = initialProps; return render(); },
    rerender(nextProps) { props = nextProps; return render(); },
    current() { return render(); },
    output() { return render(); },
    unmount() {
      for (const hook of hooks) if (hook && typeof hook.cleanup === 'function') hook.cleanup();
      props = null;
      hooks = [];
    },
  };
}

function loadPlugin() {
  let loaded = null;
  const listeners = new Map();
  const windowListeners = new Map();
  const fakeDocument = {
    querySelector() { return null; },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { if (listeners.has(type)) listeners.get(type).delete(fn); },
  };
  const fakeWindow = {
    __ModuleLoader__: { load(entry) { loaded = entry; } },
    open() {},
    addEventListener(type, fn) { if (!windowListeners.has(type)) windowListeners.set(type, new Set()); windowListeners.get(type).add(fn); },
    removeEventListener(type, fn) { if (windowListeners.has(type)) windowListeners.get(type).delete(fn); },
  };
  const source = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8');
  vm.runInNewContext(source, {
    window: fakeWindow,
    document: fakeDocument,
    navigator: { language: 'zh-CN' },
    File,
    setTimeout,
    clearTimeout,
    console,
  });
  assert.equal(loaded.id, 'dsh-long-message-to-txt');
  return { loaded, fakeDocument, listeners, windowListeners };
}

function makeMount() {
  const { loaded, fakeDocument, listeners, windowListeners } = loadPlugin();
  const captured = {};
  const holder = { component: null };
  const runtime = makeReactRuntime(function Dispatch(props) { return holder.component(props); });
  const requireStub = (name) => {
    assert.equal(name, 'react');
    return runtime.React;
  };
  const plugin = loaded.factory(requireStub);
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'fileDrag']);
  const ctx = {
    fileDrag: { read: (transfer) => transfer && transfer.__internalFile },
    slots: {
      inject(name, callback) { assert.equal(name, 'conversation.input.attachments'); callback(); },
      register(options, component) {
        captured.options = options;
        captured.component = component;
        return () => {};
      },
    },
  };
  plugin.apply(ctx);
  assert.equal(captured.options.name, 'conversation.input.attachments');
  assert.equal(captured.options.priority, -10);
  holder.component = captured.component;
  assert.equal(captured.options.inject().readFileDrag({ __internalFile: 'f' }), 'f');
  return { captured, runtime, fakeDocument, listeners, windowListeners };
}

function makeState(initialDraft = '') {
  const state = {
    input: { draft: initialDraft, phase: 'plain', attachmentIds: [], draftRev: 0 },
    draftCalls: [],
    addedFiles: [],
    removed: [],
    retried: [],
    attachments: [],
    uploads: {},
    inputActions: {
      setDraft(text) { state.draftCalls.push(text); state.input = { ...state.input, draft: text }; },
      submit() { throw new Error('test must not submit'); },
    },
  };
  state.onAddFiles = (files) => { state.addedFiles.push(...files); };
  return state;
}

function propsFor(state) {
  return {
    attachments: state.attachments,
    canAcceptDrop: true,
    onAddFiles: state.onAddFiles,
    onRemoveAttachment: (id) => state.removed.push(id),
    uploads: state.uploads,
    onRetryFile: (id) => state.retried.push(id),
    uploadFailureText: (reason) => `上传被拒绝：${reason}`,
    dropLimits: { count: 9, size: '30 MB' },
    useInput: (selector) => selector(state.input),
    inputActions: state.inputActions,
    readFileDrag: (transfer) => transfer && transfer.__internalFile,
  };
}

function nodeText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(' ');
  if (typeof node === 'object' && node.props) return nodeText(node.props.children);
  return '';
}

function walk(node, visit) {
  if (node == null || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach((child) => walk(child, visit)); return; }
  visit(node);
  if (node.props) walk(node.props.children, visit);
}

function find(node, predicate) {
  let found = null;
  walk(node, (element) => { if (!found && predicate(element)) found = element; });
  return found;
}

async function testBelowThreshold() {
  const { runtime, captured } = makeMount();
  const state = makeState('测'.repeat(3499));
  runtime.mount(propsFor(state));
  await sleep(800);
  assert.equal(state.addedFiles.length, 0);
  runtime.unmount();
  console.log('PASS below threshold (3499) does not convert');
}

async function testSuccessConversion() {
  const { runtime } = makeMount();
  const original = '长文测试：' + '影'.repeat(3500 - 5);
  const state = makeState(original);
  runtime.mount(propsFor(state));
  await sleep(800);
  assert.equal(state.addedFiles.length, 1);
  const file = state.addedFiles[0];
  assert.match(file.name, /^长消息_\d{8}-\d{6}_3500\.txt$/);
  assert.equal(file.type, 'text/plain;charset=utf-8');
  const bytes = Buffer.from(await file.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'TXT must start with UTF-8 BOM bytes');
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
  assert.equal(text.charCodeAt(0), 0xFEFF);
  assert.equal(text.slice(1), original);
  assert.equal(state.draftCalls.length, 0, 'must not clear draft before upload is ready');
  // Uploading state: draft remains untouched.
  state.attachments = [{ id: 'draft-1', kind: 'file', file }];
  state.uploads = { 'draft-1': { status: 'uploading', loaded: Math.floor(file.size / 2), total: file.size } };
  let tree = runtime.rerender(propsFor(state));
  await flush();
  tree = runtime.output();
  const uploadingCard = find(tree, (el) => el.type && el.type.name === 'AttachmentCard');
  assert.ok(uploadingCard, 'file card rendered while uploading');
  assert.equal(uploadingCard.props.upload.status, 'uploading');
  assert.match(nodeText(uploadingCard.type(uploadingCard.props)), /上传中/);
  assert.equal(state.draftCalls.length, 0);
  // Ready: draft becomes the short summary; attachment remains.
  state.uploads = { 'draft-1': { status: 'ready', receiptId: 'receipt-1' } };
  tree = runtime.rerender(propsFor(state));
  await flush();
  tree = runtime.output();
  assert.equal(state.draftCalls.length, 1);
  assert.match(state.draftCalls[0], /^【长文已自动转为 TXT 附件：长消息_\d{8}-\d{6}_3500\.txt（3500 字）】/);
  assert.match(state.draftCalls[0], /按 Enter 发送/);
  assert.equal(state.attachments.length, 1);
  const rail = find(tree, (el) => el.props && el.props['data-longmsg-rail'] === 'true');
  assert.ok(rail, 'attachment rail rendered');
  assert.ok(find(tree, (el) => el.props && el.props['data-longmsg-notice'] === 'success'));
  console.log('PASS 3500 chars -> BOM UTF-8 TXT file -> upload ready -> summary; original preserved until ready');
  runtime.unmount();
}

async function testFailureKeepsOriginal() {
  const { runtime } = makeMount();
  const original = '长文测试：' + '影'.repeat(3595);
  const state = makeState(original);
  runtime.mount(propsFor(state));
  await sleep(800);
  assert.equal(state.addedFiles.length, 1);
  const file = state.addedFiles[0];
  state.attachments = [{ id: 'draft-2', kind: 'file', file }];
  state.uploads = { 'draft-2': { status: 'error', message: 'http 500', reason: 'http-500' } };
  const tree = runtime.rerender(propsFor(state));
  await flush();
  const shown = runtime.output();
  assert.equal(state.draftCalls.length, 0, 'failed upload must never clear original draft');
  assert.equal(state.input.draft, original);
  assert.ok(find(shown, (el) => el.props && el.props['data-longmsg-notice'] === 'error'));
  assert.match(nodeText(shown), /上传被拒绝/);
  // Retry button/card callbacks.
  const card = find(shown, (el) => el.type && el.type.name === 'AttachmentCard');
  assert.ok(card);
  const cardTree = card.type(card.props);
  const buttons = [];
  walk(cardTree, (el) => { if (el.type === 'button') buttons.push(el); });
  assert.ok(buttons.some((b) => b.props.title === '移除附件'));
  card.props.onRetryFile('draft-2');
  assert.deepEqual(state.retried, ['draft-2']);
  card.props.onRemoveAttachment('draft-2');
  assert.deepEqual(state.removed, ['draft-2']);
  console.log('PASS upload failure keeps original text, shows error/reason, exposes retry/remove callbacks');
  runtime.unmount();
}

async function testEditsDuringUploadArePreserved() {
  const { runtime } = makeMount();
  const original = '续写保护：' + '影'.repeat(3496);
  const state = makeState(original);
  runtime.mount(propsFor(state));
  await sleep(800);
  const file = state.addedFiles[0];
  state.attachments = [{ id: 'draft-3', kind: 'file', file }];
  state.uploads = { 'draft-3': { status: 'uploading', loaded: 1, total: file.size } };
  runtime.rerender(propsFor(state));
  // User keeps typing while the upload is in flight.
  const extra = '\n追加的补充段落。';
  state.input = { ...state.input, draft: original + extra };
  runtime.rerender(propsFor(state));
  state.uploads = { 'draft-3': { status: 'ready', receiptId: 'receipt-3' } };
  runtime.rerender(propsFor(state));
  assert.equal(state.draftCalls.length, 1);
  assert.ok(state.draftCalls[0].endsWith(extra), 'typed suffix must be preserved');
  assert.match(state.draftCalls[0], /^【长文已自动转为 TXT 附件：/);
  console.log('PASS edits appended during upload are preserved in the converted draft');
  runtime.unmount();
}

async function testDropRoutesToOnAddFiles() {
  const { runtime, listeners } = makeMount();
  const state = makeState('');
  runtime.mount(propsFor(state));
  assert.ok(listeners.get('drop') && listeners.get('drop').size === 1);
  const dropped = new File(['普通附件'], '普通附件.txt', { type: 'text/plain' });
  let prevented = false;
  const event = {
    dataTransfer: { types: ['Files'], files: [dropped], dropEffect: 'none' },
    preventDefault() { prevented = true; },
  };
  for (const handler of listeners.get('drop')) handler(event);
  assert.equal(prevented, true);
  assert.equal(state.addedFiles.length, 1);
  assert.equal(state.addedFiles[0].name, '普通附件.txt');
  console.log('PASS standard file drop routes through onAddFiles; listeners install/uninstall via effect');
  runtime.unmount();
  assert.equal(listeners.get('drop').size, 0);
}

async function testImageLightboxOpensAndClosesWithEscape() {
  const { runtime, windowListeners } = makeMount();
  const state = makeState('');
  const imgFile = new File([new Uint8Array([1, 2, 3])], 'demo.png', { type: 'image/png' });
  state.attachments = [{ id: 'img-1', kind: 'image', file: imgFile, previewUrl: 'blob:demo' }];
  runtime.mount(propsFor(state));
  let tree = runtime.output();
  const card = find(tree, (el) => el.type && el.type.name === 'AttachmentCard');
  assert.ok(card, 'image card rendered');
  const cardTree = card.type(card.props);
  const img = find(cardTree, (el) => el.type === 'img');
  assert.ok(img && typeof img.props.onClick === 'function');
  img.props.onClick({ stopPropagation() {} });
  await flush();
  tree = runtime.output();
  const dialog = find(tree, (el) => el.props && el.props.role === 'dialog' && el.props['aria-modal'] === 'true');
  assert.ok(dialog, 'image lightbox dialog rendered after click');
  const keyHandlers = windowListeners.get('keydown');
  assert.ok(keyHandlers && keyHandlers.size === 1);
  for (const fn of [...keyHandlers]) fn({ key: 'Escape' });
  await flush();
  tree = runtime.output();
  assert.equal(find(tree, (el) => el.props && el.props.role === 'dialog'), null, 'lightbox closes on Escape');
  assert.equal(windowListeners.get('keydown').size, 0, 'keydown listener removed after closing');
  console.log('PASS image lightbox opens from image card, closes with Escape, and removes listener');
  runtime.unmount();
}

async function main() {
  const results = [];
  for (const test of [testBelowThreshold, testSuccessConversion, testFailureKeepsOriginal, testEditsDuringUploadArePreserved, testDropRoutesToOnAddFiles, testImageLightboxOpensAndClosesWithEscape]) {
    try { await test(); results.push('PASS ' + test.name); }
    catch (error) { results.push('FAIL ' + test.name + ' :: ' + error.message); console.error(error); process.exitCode = 1; }
  }
  console.log(results.join('\n'));
  console.log(`SUMMARY ${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`);
}
main();
