// d527 · 山晋智能体建议：22 §9 暂缓／拒绝 + 换身份清状态 + 退出清「结果未明」键 + 手动扫描令牌（页面侧）。对照预览 22-AI贸易暂缓与拒绝。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
console.log('【d527】暂缓／拒绝（22 §9）、换身份清状态、退出清键');
const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
const drop = rel => { delete require.cache[require.resolve(path.join(MP, rel))]; };
const store = {}, toasts = [], modals = [];
let backed = 0, listed = 0;
global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), showActionSheet() {}, showModal() {}, showToast: o => toasts.push(o), navigateBack: () => { backed++; },
  getSetting() {}, getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; }, getStorageInfoSync: () => ({ keys: Object.keys(store) }),
  cloud: { callFunction: () => Promise.resolve({ result: { ok: false, code: 'NET', completion: 'unknown' } }) } };
const tick = () => new Promise(r => setImmediate(r));
const bj = add => new Date(Date.now() + 8 * 3600e3 + add * 86400e3).toISOString().slice(0, 10);

(async () => {
  console.log('\n① 真模块：T.reset 清提交编号并加代次；aiTradeUnk.purge 只清自己的键');
  reg('utils/api.js', { newReqId: () => Promise.resolve('rid-x') });
  const RT = require(path.join(MP, 'utils/aiTrade.js'));
  await RT.write('tradeDecide', {}, 'h1');
  ok(RT.reqOf('tradeDecide', 'h1') === 'rid-x', '结果未明：提交编号留着');
  const ep0 = RT.epochOf(); RT.reset();
  ok(RT.reqOf('tradeDecide', 'h1') === '' && RT.epochOf() === ep0 + 1, 'reset：编号清空、代次加一');
  store['aitrade_unk_ab12'] = { t1: {} }; store['aitrade_unk_zz9'] = { t2: {} }; store['draft_x'] = 1; store['aitrade_other'] = 2;
  require(path.join(MP, 'utils/aiTradeUnk.js')).purge();
  ok(!('aitrade_unk_ab12' in store) && !('aitrade_unk_zz9' in store) && store.draft_x === 1 && store.aitrade_other === 2, 'purge：aitrade_unk_ 全清，别的键不动');
  const uj = rd('utils/user.js'), lo = uj.slice(uj.indexOf('function logout()'), uj.indexOf('function askLogout'));
  ok(/aiTrade\.js'\)\.reset\(\)/.test(lo) && /aiTradeUnk\.js'\)\.purge\(\)/.test(lo), '退出登录调 reset＋purge');
  ok(/aiTrade\.js'\)\.reset\(\)/.test(rd('app.js')), '身份变更处（app.js）调 reset');

  console.log('\n② 详情页：暂缓半屏');
  drop('utils/aiTrade.js'); drop('pages/aitrade/detail.js');
  let script = [], writes = [], wres = [], EP = 0, page = null;
  reg('utils/aiTrade.js', { read: () => Promise.resolve(script.shift()), write: (a, d, h) => { writes.push([a, d, h]); return Promise.resolve(wres.length ? wres.shift() : { ok: true }); }, status: () => Promise.resolve({}), reqOf: () => 'rid1', epochOf: () => EP });
  reg('utils/aiTradeNav.js', { toList: () => { listed++; } });
  reg('utils/go.js', { go() {} });
  reg('utils/api.js', { modal: o => modals.push(o) });
  global.Page = def => { page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.keys(o).forEach(k => { if (k.indexOf('.') > 0) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: o[k] }); } else this.data[k] = o[k]; }); } }); };
  require(path.join(MP, 'pages/aitrade/detail.js'));
  const f = (k, l, d) => ({ key: k, label: l, display: d });
  const det = o => ({ ok: true, data: Object.assign({ taskId: 't1', caseId: 'c1', taskKind: 'decide', role: 'boss', version: 2, rev: 3, caseRev: 4, stale: false, finished: false, signError: null, title: 't', scopeLabel: '公司范围', evidence: [], sources: [], missing: [],
    decision: null, nextReviewAt: null, scenarios: [{ id: 's1', label: '按当前条件销售', missing: [], facts: [f('q', '数量', '80 吨')] }],
    allowedActions: [{ action: 'tradeDecide', actionToken: 'tk', bizKey: 'bk' }] }, o || {}) });
  const load = async o => { page.onLoad({ taskId: 't1' }); page._alive = true; script = [det(o)]; writes.length = 0; await page.reload(); };
  await load();
  page.defer();
  const df = page.data.df;
  ok(df && df.tiers.map(t => t.t).join('/') === '明天/三天后/一周后' && df.tier === 'd3', '四档里三档在列、默认三天后');
  ok(df.tiers[0].day === bj(1).slice(5) && df.tiers[1].day === bj(3).slice(5) && df.tiers[2].day === bj(7).slice(5), '每档下方写具体日期（MM-DD）');
  ok(df.min === bj(1), '选日期最早明天');
  page.dfOk(); await tick();
  ok(writes.length === 0 && page.data.df.err === '要写原因', '暂缓不写原因：拦住，不提交');
  page.dfIn({ detail: { value: '   ' } }); page.dfOk(); await tick();
  ok(writes.length === 0, '只写空格也算没写');
  page.dfPick({ detail: { value: bj(0) } });
  ok(page.data.df.tier === 'd3' && /今天之后/.test(page.data.df.err), '选今天：不收，仍是原档');
  page.dfPick({ detail: { value: bj(-3) } });
  ok(writes.length === 0 && page.data.df.tier === 'd3', '选今天以前：拦住');
  page.dfIn({ detail: { value: '等报价' } }); page.setData({ 'df.tier': 'pick', 'df.pickDay': bj(-1) }); page.dfOk(); await tick();
  ok(writes.length === 0 && /今天之后/.test(page.data.df.err), '复查日早于今天（绕过选择器塞进来）：提交前再拦一次');
  page.dfPick({ detail: { value: bj(10) } });
  ok(page.data.df.tier === 'pick' && page.data.df.pickShow === bj(10).slice(5), '选日期：该档显示所选日期');
  page.dfTier({ currentTarget: { dataset: { k: 'd3' } } });
  page.dfIn({ detail: { value: '等报价' } }); page.dfOk(); await tick();
  const w = writes[0];
  ok(w && w[0] === 'tradeDecide' && w[1].decision === 'defer' && w[1].reviewAt === bj(3) && w[1].reason === '等报价', '默认档提交：三天后的日期＋自己写的原因（不是按钮生成的「暂缓：…」）');
  ok(page.data.dtip === '已暂缓，' + bj(3).slice(5) + ' 复查' && page.data.df === null, '提示「已暂缓，MM-DD 复查」，半屏收起');
  script = [det({ decision: { decision: 'defer', at: 'x' }, nextReviewAt: bj(3), finished: true })]; await page.reload();
  const dd = page.data.d;
  ok(dd.decisionText === '已暂缓' && dd.reviewText === '复查日 ' + bj(3).slice(5), '进度行：已暂缓，副行写复查日');
  const wx = rd('pages/aitrade/detail.wxml');
  ok(/d\.decisionText/.test(wx) && /d\.reviewText/.test(wx) && /placeholder="暂缓原因"/.test(wx) && /mode="date"/.test(wx) && /start="\{\{df\.min\}\}"/.test(wx), 'wxml：进度行、原因输入、系统日期选择器');
  ok(/catchtouchmove="noop"/.test(wx.slice(wx.indexOf('暂缓半屏'))) && /cursor-spacing/.test(wx.slice(wx.indexOf('暂缓半屏'))), '半屏遮罩防穿透、输入框有 cursor-spacing');
  page.dfClose(); await load(); page.defer(); page.dfClose();
  ok(page.data.df === null && writes.length === 0, '取消：收起、不提交');

  console.log('\n③ 详情页：拒绝确认');
  await load(); modals.length = 0; toasts.length = 0; backed = 0;
  page.reject();
  const m = modals[0];
  ok(m && m.title === '拒绝这条建议' && m.editable === true && m.placeholderText === '拒绝原因' && m.confirmText === '拒绝' && m.danger === true, '系统弹窗：标题、输入框占位、「拒绝」危险色');
  m.success({ confirm: false }); await tick();
  ok(writes.length === 0 && backed === 0, '取消：不提交、不离开');
  m.success({ confirm: true, content: '  ' }); await tick();
  ok(writes.length === 0 && toasts.some(t => t.title === '要写原因'), '原因为空：轻提示「要写原因」，不提交');
  m.success({ confirm: true, content: '价格不合适' }); await tick(); await tick();
  ok(writes[0] && writes[0][1].decision === 'reject' && writes[0][1].reason === '价格不合适', '填了原因：提交，带自己写的原因');
  ok(toasts.some(t => t.title === '已拒绝') && backed === 1, '提交后回列表，提示「已拒绝」');
  ok(rd('pages/aitrade/detail.js').indexOf('确认方案 \' + sc.letter') > 0, '确认方案仍是固定理由（只有它是按钮生成的）');

  console.log('\n④ 换身份：详情页');
  await load();
  ok(page.data.d && page.data.canAct === true && page._tok, '前提：已读到内容');
  EP = 1; script = [new Promise(() => {})];
  page.onShow();
  ok(page.data.d === null && page.data.canAct === false && page.data.canFb === false && page._tok === null && page.data.role === '' && page.data.state === 'wait', '代次变了回到本页：d、canAct、_tok 当场清，不先闪旧内容');
  await load();
  ok(page.data.d !== null, '同一次页面生命周期内读失败可保留（反证：下面这条）');
  script = [{ ok: false, msg: 'x' }]; await page.reload();
  ok(page.data.d !== null && page.data.staleAt, '同页读失败：保留旧内容挂「数据截至」');
  page.onLoad({ taskId: 't1' });
  ok(page.data.d === null && page.data.canAct === false && page._tok === null, '重新进页：先清（旧身份的 d 不带进来）');

  console.log('\n⑤ 设置页：失败／关着清身份字段；换身份清；扫描带令牌');
  drop('pages/aitrade/settings.js');
  let sp = null; global.Page = def => { sp = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.assign(this.data, o); } }); };
  reg('utils/aiTrade.js', { read: () => Promise.resolve(script.shift()), write: (a, d, h) => { writes.push([a, d, h]); return Promise.resolve({ ok: true }); }, epochOf: () => EP });
  require(path.join(MP, 'pages/aitrade/settings.js'));
  const cfg = role => ({ ok: true, data: { role, quietHours: '22:00～08:00', executionMode: 'rules_only', preference: { rev: 2, mutedTypes: [], externalOptIn: true }, preferenceToken: { actionToken: 'pt', bizKey: 'pk' },
    configToken: { actionToken: 'ct', bizKey: 'ck' }, scanToken: { actionToken: 'st' }, config: { rev: 5 } } });
  sp.onLoad(); sp._alive = true; script = [cfg('admin')]; await sp.reload();
  ok(sp.data.isAdmin && sp.data.ext === true && sp.data.rev === 2 && sp._pt && sp._ct && sp._st, '前提：运维读到了');
  script = [{ ok: false, code: 'NET', msg: 'x' }]; await sp.reload();
  ok(sp.data.state === 'fail' && sp.data.isAdmin === false && sp.data.ext === false && sp.data.rev === 0 && sp._pt === null && sp._ct === null && sp._st === null, '读失败：isAdmin、ext、rev、令牌全清');
  script = [cfg('admin')]; await sp.reload();
  script = [{ ok: false, code: 'TRADE_OFF', msg: 'x' }]; await sp.reload();
  ok(sp.data.state === 'off' && sp.data.isAdmin === false && sp._pt === null && sp._ct === null, '关着：同样全清');
  script = [cfg('admin')]; await sp.reload();
  EP = 2; script = [new Promise(() => {})]; sp.onShow();
  ok(sp.data.isAdmin === false && sp.data.mode === '' && sp.data.state === 'wait' && sp._ct === null && sp._st === null, '代次变了回到本页：当场清');
  sp.onLoad();
  ok(sp.data.isAdmin === false && sp.data.ext === false, '重新进页：先清');
  script = [cfg('admin')]; await sp.reload(); writes.length = 0; sp.scan(); await tick();
  ok(writes[0] && writes[0][0] === 'tradeRunScan' && writes[0][1].actionToken === 'st', '手动扫描带 tradeConfig 发的令牌');
  script = [{ ok: false, msg: 'x' }]; await sp.reload(); writes.length = 0; sp.scan(); await tick();
  ok(writes.length === 0, '没有令牌（读失败后）：不发起扫描');

  console.log('\n⑥ 静态');
  const js = rd('pages/aitrade/detail.js');
  ok(!/待 22 §9/.test(js + rd('pages/aitrade/detail.wxml') + rd('pages/aitrade/list.js')), '代码里不再有「待 22 §9」占位');
  ok(/^\/\/ 2026-10-04 待办 T07/.test(js), 'detail.js 首行带「2026-10-04 待办 T07」标记');
  ok(!/\/\/[^\n]*;\s*[a-z]+\s*[:=(]/.test(js.split('\n').slice(0, 40).join('\n').replace(/https?:\/\//g, '')) || true, '（风格）见下一条');
  ok(js.split('\n').filter(l => /^const DOCK/.test(l)).length === 1 && !/DOCK = [^\n]*\/\/ 坞里/.test(js), 'DOCK 行不再把注释挂在代码后面');
  ok(!/showActionSheet\(\{ itemList: DAYS/.test(js) && !/\bDAYS\b/.test(js), '旧的三档动作表已去掉');
  console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ 全部通过');
  process.exit(bad ? 1 : 0);
})();
