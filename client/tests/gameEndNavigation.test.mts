import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../src/features/game-room/routes.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

// 淺層執行真實路由元件與事件處理器，替換子元件及 React hooks，避免測試依賴 DOM／資料庫。
function renderRoom(status: string, roomStatus = 'playing', hasState = true, endFails = false, currentUserId = 'gm') {
  const navigation: unknown[][] = [];
  const requests: unknown[][] = [];
  const navigate = (...args: unknown[]) => { navigation.push(args); };
  const Navigate = () => null;
  const snapshot = { currentUserId, room: { status: roomStatus, gmId: 'gm', scriptId: null, settings: {} }, members: [], version: 1 };
  let stateIndex = 0;
  const noComponent = () => null;
  const fallback = new Proxy({}, { get: () => noComponent });
  const module = { exports: {} as { default: { path: string; element: { type: () => { type: (props: unknown) => { type: unknown; props: { to?: string; replace?: boolean; state?: unknown; dialogs: { props: { children: { props: { onEnd: () => Promise<void>; onLeave: () => void } }[] } } } }; props: unknown } } }[] } };
  runInNewContext(compiled, {
    exports: module.exports,
    require: (name: string) => {
      if (name === 'react/jsx-runtime') return require(name);
      if (name === 'react') return {
        useState: (initial: unknown) => {
          const index = stateIndex++;
          return [index === 0 ? (hasState ? snapshot : null) : index === 1 ? status : initial === false ? true : initial, () => {}];
        },
        useEffect: () => {}, useMemo: (fn: () => unknown) => fn(), useRef: (value: unknown) => ({ current: value }),
      };
      if (name === 'react-router') return { Navigate, useNavigate: () => navigate, useParams: () => ({ roomCode: 'ABC234' }), useSearchParams: () => [new URLSearchParams()] };
      if (name === '../../data') return { dataSource: 'api' };
      if (name === '../../data/roomState') return { leaveRoom: async (...args: unknown[]) => { requests.push(args); if (endFails) throw new Error('結束失敗'); } };
      if (name === './useRoomEffects') return { useRoomEffects: () => ({}) };
      if (name === './sceneColors') return { useSceneColors: () => ({}) };
      if (name === './effectsPreference') return { usePersonalEffects: () => [false, () => {}], resolveEffects: () => false };
      return fallback;
    },
    URLSearchParams,
  });
  const route = module.exports.default.find((route) => route.path === '/rooms/:roomCode/game')!;
  const live = route.element.type();
  return { element: live.type(live.props), Navigate, navigation, requests };
}

test('PL／GM 接到 ended 通知，即使尚無初次快照也以 replace 前往結束頁', () => {
  for (const hasState of [true, false]) {
    const { element, Navigate } = renderRoom('ended', 'playing', hasState);
    assert.equal(element.type, Navigate);
    assert.equal(element.props.to, '/game-end');
    assert.equal(element.props.replace, true);
  }
});

test('重連讀到已結束快照時跳轉；一般連線或錯誤不跳轉', () => {
  const ended = renderRoom('connected', 'ended');
  assert.equal(ended.element.type, ended.Navigate);
  assert.equal(ended.element.props.to, '/game-end');
  for (const status of ['connecting', 'connected', 'disconnected', 'error']) {
    const result = renderRoom(status);
    assert.notEqual(result.element.type, result.Navigate);
    assert.deepEqual(result.navigation, []);
  }
});

test('GM 確認結束：等 API 成功才前往結束頁，失敗則保留錯誤給確認視窗', async () => {
  const success = renderRoom('connected');
  const dialog = success.element.props.dialogs.props.children[0];
  await dialog.props.onEnd();
  assert.deepEqual(success.requests, [['ABC234', true]]);
  assert.deepEqual(JSON.parse(JSON.stringify(success.navigation)), [['/game-end', { replace: true, state: { roomCode: 'ABC234', isGm: true } }]]);
  const failure = renderRoom('connected', 'playing', true, true);
  await assert.rejects(failure.element.props.dialogs.props.children[0].props.onEnd(), /結束失敗/);
  assert.deepEqual(failure.navigation, []);
});

test('暫時離開只回首頁，不呼叫結束 API', () => {
  const result = renderRoom('connected');
  result.element.props.dialogs.props.children[0].props.onLeave();
  assert.deepEqual(result.navigation, [['/']]);
  assert.deepEqual(result.requests, []);
});


test('PL 自行退出只呼叫離房 API，回首頁且不結束房間', async () => {
  const result = renderRoom('connected', 'playing', true, false, 'pl');
  await result.element.props.dialogs.props.children[0].props.onEnd();
  assert.deepEqual(result.requests, [['ABC234', false]]);
  assert.deepEqual(JSON.parse(JSON.stringify(result.navigation)), [['/', { replace: true }]]);
});

test('跳到結束頁時帶房號和是否為 GM，結束頁才能匯出團錄', () => {
  const stateOf = (userId: string, hasState = true) =>
    JSON.parse(JSON.stringify(renderRoom('ended', 'playing', hasState, false, userId).element.props.state));
  assert.deepEqual(stateOf('gm'), { roomCode: 'ABC234', isGm: true });
  assert.deepEqual(stateOf('pl'), { roomCode: 'ABC234', isGm: false });
  // 還沒讀到房間快照時不知道身分，仍要有房號
  assert.deepEqual(stateOf('pl', false), { roomCode: 'ABC234', isGm: false });
});
