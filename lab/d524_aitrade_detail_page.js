// d524 · 山晋智能体建议·详情页（T07，规格 22 §2，领导/单位领导 decide 型＋状态帧）。对照预览 22-AI贸易详情-岗位/状态。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
console.log('【d524】山晋智能体建议·详情页');

let script = [], reads = [], writes = [], wres = [], sheets = [], page = null, statusRes = null, listed = 0, marked = 0;
const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
reg('utils/aiTrade.js', { read: (a, d) => { reads.push([a, d]); const r = script.shift(); return Promise.resolve(r); },
  write: (a, d, h) => { writes.push([a, d, h]); return Promise.resolve(wres.length ? wres.shift() : { ok: true }); },
  status: () => Promise.resolve(statusRes), reqOf: () => 'rid1', epochOf: () => 0 });
let modals = [], toasts = [], backed = 0;
reg('utils/api.js', { modal: o => modals.push(o), unkAlertText: f => '还没确认是否提交上' + (f ? '，填的内容都还在' : '') });
reg('utils/aiTradeNav.js', { toList: () => { listed++; } });
reg('utils/go.js', { go: () => {} });
global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), showActionSheet: o => sheets.push(o), showModal() {}, showToast: o => toasts.push(o), navigateBack: () => { backed++; } };
global.Page = def => { page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.keys(o).forEach(k => { if (k.indexOf('.') > 0) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: o[k] }); } else this.data[k] = o[k]; }); } }); };
require(path.join(MP, 'pages/aitrade/detail.js'));
const tick = () => new Promise(r => setImmediate(r));
const f = (k, l, d) => ({ key: k, label: l, display: d });
const det = o => ({ ok: true, data: Object.assign({ taskId: 't1', caseId: 'c1', taskKind: 'decide', version: 2, rev: 3, caseRev: 4, stale: false, finished: false, signError: null, title: '需要决定：老库存怎么出', scopeLabel: '公司范围',
  evidence: [f('age', '库龄', '62 天')], sources: [{ kind: 'plan', label: '销售计划', route: '/pages/plan/index?id=p1' }, { kind: 'x', label: '坏', route: 'https://evil' }], missing: [], decision: null, nextReviewAt: null,
  scenarios: [{ id: 's1', label: '按当前条件销售', missing: [], facts: [f('q', '方案数量', '80.000 吨'), f('r', '预计销售额', '待核'), f('g', '毛利', '待核'), f('c', '成本/采购额', '240000.00 元')] }, { id: 's2', label: '持有 14 天再卖', missing: [], facts: [f('q', '方案数量', '80.000 吨')] }],
  allowedActions: [{ action: 'tradeDecide', actionToken: 'tk', bizKey: 'bk' }, { action: 'tradeMarkRead', actionToken: 'tm', bizKey: 'bm' }] }, o || {}) });

(async () => {
  console.log('\n① 正常：方案、默认选第一案、数格三列、其余进胶囊');
  page.onLoad({ taskId: 't1' }); page._alive = true; script = [det()];
  await page.reload();
  const d = page.data;
  ok(d.state === 'ok' && d.pick === 's1' && d.pickLetter === 'A', '读到，默认选方案 A');
  ok(d.d.scenarios[0].grid.map(c => c.key).join('/') === '数量/收入/毛利', '数格 key 仍为 数量／收入／毛利');
  ok(d.d.scenarios[0].grid.map(c => c.label).join('/') === '数量（吨）/收入/毛利', '数格标签：有数的带单位（数量（吨）），待核／— 不带单位');
  ok(d.d.scenarios[0].grid.every(c => !/吨|万元|元/.test(String(c.num))) && d.d.scenarios[0].grid[0].num === '80.000', '数格 num 里不再带单位字（吨、万元、元），防止单位重复');
  ok(d.d.scenarios[0].chips.map(c => c.label).join('/') === '成本', '数格 数量／收入／毛利，成本进小行（E13c 照定稿，服务端标签取数）');
  ok(d.d.scenarios[0].grid[1].num === '—' && d.d.scenarios[0].grid[2].num === '—' && !/待核/.test(JSON.stringify(d.d.scenarios[0].grid)), 'FIFO 未就绪：缺值一律「—」，不写 0、不出待核（问1305-21）');
  ok(d.canAct === true, '令牌在、未过期：按钮可用');
  await tick(); ok(writes.some(w => w[0] === 'tradeMarkRead'), '首次进入记已读');
  console.log('\n② 确认方案');
  page.pickScn({ currentTarget: { dataset: { id: 's2' } } }); ok(page.data.pickLetter === 'B', '换选方案 B，坞左显示 B');
  page.confirm(); await tick();
  const w = writes.filter(x => x[0] === 'tradeDecide')[0];
  ok(w && w[1].decision === 'approve' && w[1].scenarioId === 's2' && w[1].version === 2 && w[1].expectedRev === 3 && w[1].expectedCaseRev === 4 && w[1].actionToken === 'tk', '提交带方案、版本、rev、令牌');
  ok(page.data.saved === true, '成功后显示「经营安排已保存，业务仍按原审批流程办理」');
  ok(/经营安排已保存，业务仍按原审批流程办理/.test(rd('pages/aitrade/detail.wxml')), 'wxml 有手册原句');
  console.log('\n③ 暂缓、拒绝');
  script = [det()]; await page.reload(); writes.length = 0;
  page.defer(); ok(page.data.df && page.data.df.tier === 'd3', '暂缓：弹半屏，默认三天后（细则见 d527）');
  page.dfIn({ detail: { value: '等报价' } }); page.dfOk(); await tick();
  const wd = writes.filter(x => x[0] === 'tradeDecide')[0];
  ok(wd && wd[1].decision === 'defer' && /^\d{4}-\d{2}-\d{2}$/.test(wd[1].reviewAt) && wd[1].reason === '等报价', '暂缓带复查日与自己写的原因');
  script = [det()]; await page.reload(); writes.length = 0; page.reject(); ok(modals.length === 1 && modals[0].title === '拒绝这条建议', '拒绝先弹确认（细则见 d527）');
  console.log('\n④ 结果未明：半屏同文案，按钮类不加「填的内容都还在」');
  script = [det()]; await page.reload(); wres = [{ ok: false, completion: 'unknown' }]; sheets.length = 0; page.confirm(); await tick();
  ok(sheets.length === 1 && sheets[0].alertText === '还没确认是否提交上' && sheets[0].itemList.join('/') === '查看这张单现在的状态/再交一次/转运维核实', '半屏原文三项');
  statusRes = { ok: true, completion: 'done' }; script = [det({ finished: true })]; sheets[0].success({ tapIndex: 0 }); await tick(); await tick();
  ok(page.data.saved === true && page.data.finished === true, '查到首次已成功：转成功态，不重复提交');
  console.log('\n⑤ 旧数据、过期、读失败、失效');
  script = [det({ stale: true })]; await page.reload();
  ok(page.data.canAct === false, '版本过期：确认／暂缓禁用');
  script = [{ ok: false, msg: 'x' }]; await page.reload();
  ok(page.data.state === 'ok' && page.data.staleAt, '有内容再读失败：保留内容，挂「数据截至」');
  page.setData({ state: 'wait', d: null, staleAt: '' }); script = [{ ok: false, msg: 'x' }]; await page.reload();
  ok(page.data.state === 'fail' && page.data.d === null, '首读失败：不出数字');
  script = [{ ok: false, code: 'TASK_NOT_FOUND' }]; await page.reload();
  ok(page.data.state === 'gone' && page.data.d === null, '失效／无权：同一屏，不留缓存');
  page.toList(); ok(listed === 1, '「去所属列表」');
  console.log('\n⑥ 静态');
  const wx = rd('pages/aitrade/detail.wxml'), js = rd('pages/aitrade/detail.js'), ss = rd('pages/aitrade/detail.wxss');
  ok(/这次定位已失效/.test(wx) && /加载失败，重试/.test(wx) && /数据截至/.test(wx), '三个状态帧文案齐');
  ok(/res-slot/.test(wx) && !/myResults|summary\.results/.test(wx + js), '结果展示只留位置，没画');
  ok(/\.lite/.test(ss) && /#5C6A6C/.test(ss) && /var\(--sand-6\)/.test(ss), '.lite 降级');
  ok(/ROUTE_OK\.test/.test(js) && !/<web-view/.test(wx), '来源只走白名单路由');
  console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ 全部通过');
  process.exit(bad ? 1 : 0);
})();
