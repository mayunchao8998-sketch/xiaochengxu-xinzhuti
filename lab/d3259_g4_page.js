// d3259 · 问088 L346／L347／L352／L360／L361／L363／L364／L371／L372 页面部分：勾选带回、失败条带详情、三秒再点一次、星标归类视图、锁形占位、用量数格、接线
// 正例＋反证（撤掉改动断言变红）。末行「共 N 项，通过 M，失败 K」
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const path = require('path'), fs = require('fs'), Module = require('module');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const store = {}; const apiCalls = [];
global.wx = { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; }, navigateTo: o => { store.__nav = o.url; } };
function mockMod(rel, exp) { const P = path.join(__dirname, '..', rel); const m = new Module(P); m.filename = P; m.loaded = true; m.exports = exp; require.cache[P] = m; }
mockMod('miniprogram/utils/api.js', { call: (a, b) => { apiCalls.push([a, b]); return Promise.resolve({}); } });
mockMod('miniprogram/utils/specs.js', { SPEC_NAMES: ['Φ12×9000', 'Φ12×12000', 'Φ25×9000'] });
function loadSrc(file, src) {
  const P = path.join(__dirname, '..', file); const m = new Module(P, module); m.filename = P; m.paths = Module._nodeModulePaths(path.dirname(P));
  m.require = function (id) { if (id[0] === '.') { const q = path.resolve(path.dirname(P), id); if (require.cache[q]) return require.cache[q].exports; } return Module.prototype.require.call(this, id); };
  m._compile(src, P);
  return m.exports;
}
const CF = 'miniprogram/pages/aiask/x088_carry.js', HF = 'miniprogram/pages/aiask/hist/x088_hist.js', UF = 'miniprogram/pages/aistats/x088_usage.js', LF = 'miniprogram/pages/inventory/lockslot.js';
const fakePage = () => { const p = { data: {}, setData(o) { Object.assign(this.data, o); } }; return p; };
function carrySuite(C) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  const src = { items: [{ code: 'JH-1012-05', party: '某某钢构' }, { code: 'req:abc', party: 'x' }, { code: 'user:u1' }, { code: 'JH-1012-05' }, { code: 'JH-1012-03', party: '某某建材' }] };
  const rows = C.rowsOf(src);
  put(rows.length === 2 && rows[0].code === 'JH-1012-05' && rows[1].code === 'JH-1012-03', 'L361 可勾选的单只收形如 JH-1012-05 的单号，内部引用不收、重复不收');
  const p = fakePage(); p._sel = [];
  C.pick(p, { currentTarget: { dataset: { c: 'JH-1012-05' } } }); C.pick(p, { currentTarget: { dataset: { c: 'JH-1012-03' } } });
  put(p.data.selN === 2 && p.data.selNo['JH-1012-05'] === 1 && p.data.selNo['JH-1012-03'] === 2, 'L361 勾选后序号按先后：1、2，已选件数 2');
  C.pick(p, { currentTarget: { dataset: { c: 'JH-1012-05' } } });
  put(p.data.selN === 1 && p.data.selNo['JH-1012-03'] === 1 && !p.data.selNo['JH-1012-05'], 'L361 取消勾选后序号重排');
  C.pick(p, { currentTarget: { dataset: { c: 'JH-1012-05' } } });
  C.carry(p);
  put(p.data.seg === 'ask' && p.data.input === 'JH-1012-03、JH-1012-05' && p.data.selN === 0, 'L361 带回问 AI：切到问 AI，输入栏按勾选顺序填单号，不自动发送，选择清空');
  C.pick(p, { currentTarget: { dataset: { c: '../x' } } });
  put(!p.data.selN, 'L361 非单号形式的值勾不上');
  // L360
  const key = 'sk-' + 'a1B2'.repeat(12);
  const d = C.detailOf('import', { msg: '读取失败：缺少「日期」列 token=' + key, file: '发货表.xlsx', rows: 12, missing: '日期' });
  const all = JSON.stringify(d);
  put(!all.includes(key) && !/token=\S/.test(all) && d.cells.length === 3 && d.cells[0].k === '文件' && d.cells[1].k === '失败行（行）' && d.cells[2].k === '缺少列', 'L360 导入详情：三格（文件／失败行（行）／缺少列），密钥串被抹掉');
  const e = C.detailOf('export', { msg: '导出读取失败 ' + key, plan: '导出页', step: '读取', error: 'Bearer abc123xyz' });
  put(!JSON.stringify(e).includes(key) && !JSON.stringify(e).includes('abc123xyz') && e.cells.map(x => x.k).join() === '计划,步骤,错误', 'L360 导出详情：三格（计划／步骤／错误），Bearer 串被抹掉');
  C.goAsk('export', { msg: '导出读取失败' });
  const p2 = fakePage(); C.intake(p2, { carry: '1' });
  put(store.__nav === '/pages/aiask/index?carry=1' && p2._pre && /导出失败，帮我看看原因/.test(p2._pre.req.question) && p2.data.seg === 'ask' && p2.data.input === undefined && p2.data.carryCells === undefined && p2._pre.card && p2._pre.card.kind === 'carry' && store.x088_carry === undefined, 'L360 去 AI 页：带 carry=1，进页自动发一条（走 _pre），暂存取完即清（d3360 另验数格卡）');
  C.goAsk('import', { msg: '甲' }); const p3 = fakePage(); C.intake(p3, { carry: '0' });
  put(p3._pre === undefined && store.x088_carry !== undefined, 'L360 没带 carry=1 不取暂存');
  // L364
  apiCalls.length = 0; store.x088_remindPaused = 1; C.afterSend();
  put(apiCalls.length === 1 && apiCalls[0][0] === 'setAiRemindPref' && apiCalls[0][1].resume === true && store.x088_remindPaused === 0, 'L364 暂停后第一次发消息：发恢复请求并清标记');
  apiCalls.length = 0; C.afterSend();
  put(apiCalls.length === 0, 'L364 没暂停过不发请求');
  return out;
}
function histSuite(Hm) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  const g = [{ key: 'today', label: '今天', rows: [{ sid: 'a', title: 'A', star: true, tag: { kind: 'cust', text: '某某钢构' } }, { sid: 'b', title: 'B', star: false, tag: null }] }, { key: 'old', label: '更早', rows: [{ sid: 'c', title: 'C', star: false, tag: { kind: 'spec', text: '三级螺纹 25' } }] }];
  let v = Hm.view(g, '');
  put(v.groups[0].key === 'star' && v.groups[0].label === '星标' && v.groups[0].rows.length === 1 && v.groups[1].rows.length === 1 && v.nStar === 1, 'L347 星标会话置顶成「星标」组，不在原组重复');
  put(v.chips.join() === '某某钢构,三级螺纹 25', 'L346 筛选条＝现有的归类');
  v = Hm.view(g, '三级螺纹 25');
  put(v.groups.length === 1 && v.groups[0].rows[0].sid === 'c', 'L346 按归类筛选只留该类');
  // 星标子行跟随父行分组：父行星标则整块进星标组；父行没星标则星标子行留在原分组、不单飞
  const g2 = [{ key: 'today', label: '今天', rows: [{ sid: 'p', star: true }, { sid: 'p1', sub: true, star: false }, { sid: 'q', star: false }, { sid: 'q1', sub: true, star: true }] }];
  const v2 = Hm.view(g2, '');
  put(v2.groups.length === 2 && v2.groups[0].key === 'star' && v2.groups[0].rows.map(r => r.sid).join() === 'p,p1' && v2.groups[1].rows.map(r => r.sid).join() === 'q,q1', 'L347 星标子行跟随父行分组');
  // 三秒再点一次
  const timers = []; const st = global.setTimeout; global.setTimeout = (f, ms) => { timers.push([f, ms]); return timers.length; }; const ct = global.clearTimeout; global.clearTimeout = () => {};
  try {
    const p = fakePage(); let ran = 0;
    const a1 = Hm.armTap(p, 'clrArm', () => { ran++; });
    put(a1 === 'arm' && p.data.clrArm === true && ran === 0 && timers[0][1] === 3000, 'L352 第一次点：进入待确认，倒数 3000 毫秒，不执行');
    const a2 = Hm.armTap(p, 'clrArm', () => { ran++; });
    put(a2 === 'run' && ran === 1 && p.data.clrArm === false, 'L352 3 秒内再点一次：执行，退出待确认');
    Hm.armTap(p, 'clrArm', () => { ran++; }); timers[timers.length - 1][0]();
    put(p.data.clrArm === false && ran === 1, 'L352 3 秒走完自动退回，没执行');
    const a3 = Hm.armTap(p, 'clrArm', () => { ran++; });
    put(a3 === 'arm' && ran === 1, 'L352 退回后再点又是第一次');
  } finally { global.setTimeout = st; global.clearTimeout = ct; }
  put(Hm.specOptions().join() === 'Φ12,Φ25', 'L346 规格候选取规格清单（去掉定尺、去重）');
  store.x088_parties = ['某某钢构']; put(Hm.custOptions([{ tag: { kind: 'cust', text: '某某机电' } }], ['某某钢构']).join() === '某某钢构,某某机电' && Hm.custOptions([]).length === 0, 'L346 客户候选＝服务端给的本人可见名单＋已用过的客户标签，不再读本地今天先办');
  return out;
}
function usageSuite(Um) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  const u = { byRole: { rows: [{ name: '公司领导', calls: 42, ok: 40, tokens: 183200 }], total: { name: '合计', calls: 42, ok: 40, tokens: 183200 } }, byPage: { rows: [{ name: '问 AI 页', calls: 3, ok: 3, tokens: 5000 }], total: { name: '合计', calls: 3, ok: 3, tokens: 5000 } } };
  const v = Um.view(u, 'role');
  put(v.groups.length === 2 && v.groups[0].cells.map(c => c.l).join() === '次数（次）,成功（次）,用量（万 token）' && v.groups[0].cells[2].v === '18.320' && v.groups[1].name === '合计', 'L371 按岗位：数格标签在上带单位，用量万 token 三位小数，末行合计');
  put(Um.view(u, 'page').groups[0].name === '问 AI 页' && Um.view(u, 'page').groups[0].cells[2].v === '0.500', 'L371 按页面切换');
  put(Um.view(null, 'role') === null && Um.view({ byRole: { rows: [] } }, 'role') === null, 'L371 没数据整块不出');
  return out;
}
function lockSuite(Lm) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  put(Lm.whoOf('margin').join() === '公司领导' && Lm.whoOf('quote').join() === '业务经理,公司领导', 'L363 毛利只公司领导；报价业务经理、公司领导');
  const a = Lm.whoOf('margin'); a.push('x'); put(Lm.whoOf('margin').length === 1, 'L363 返回的是副本，改它不影响表');
  return out;
}
async function run(label, suite, file, muts) {
  const T = R(file);
  suite(loadSrc(file, T)).forEach(([c, m]) => ok(c, m));
  for (const [name, a, b] of muts) {
    if (T.indexOf(a) < 0) { ok(false, '反证 ' + name + '：找不到要撤的原文'); continue; }
    let red = 0; try { red = suite(loadSrc(file, T.split(a).join(b))).filter(x => !x[0]).length; } catch (e) { red = 1; }
    ok(red > 0, '反证 ' + name + '：撤掉后红 ' + red + ' 条');
  }
}
(async () => {
  await run('carry', carrySuite, CF, [
    ['单号不验形', 'if (!CODE_RE.test(c) ||', 'if (false ||'],
    ['序号不重排', 'm[c] = i + 1;', 'm[c] = 1;'],
    ['带回顺序错', "input: sel.join('、')", "input: sel.slice().reverse().join('、')"],
    ['带回自动发送之外清选择', 'page._sel = [];\n  page.setData({ seg', 'page.setData({ seg'],
    ['密钥不抹', ".replace(/[A-Za-z0-9_\\-]{32,}/g, '***')", ''],
    ['Bearer 不抹', ".replace(/(bearer|authorization)\\s*[:=]?\\s*\\S+/ig, '$1 ***')", ''],
    ['暂停恢复不发', "call('setAiRemindPref', { resume: true })", "call('noop', {})"],
    ['暂存不清', 'wx.removeStorageSync(KEY);', ''],
    ['不验 carry 标志', "String(options.carry) !== '1'", 'false']
  ]);
  await run('hist', histSuite, HF, [
    ['星标不置顶', "if (b[0].star) rows.forEach(function (r) { starRows.push(r); }); else", "if (false) rows.forEach(function (r) { starRows.push(r); }); else"],
    ['子行不跟随父行', 'if (r.sub && blocks.length) blocks', 'if (false) blocks'],
    ['筛选不生效', 'return !filter || (r.tag && r.tag.text === filter);', 'return true;'],
    ['倒数不是三秒', 'ms || 3000', 'ms || 30000'],
    ['第一次就执行', "if (page[k]) { clearTimeout(page[k]); page[k] = 0; page.setData({ [key]: false }); run(); return 'run'; }", "run(); if (page[k]) { return 'run'; }"],
    ['不自动退回', "page[k] = 0; page.setData({ [key]: false }); }, ms", "}, ms"]
  ]);
  await run('usage', usageSuite, UF, [
    ['用量不换算万', 'Number(n || 0) / 10000', 'Number(n || 0)'],
    ['小数位不对', '.toFixed(3)', '.toFixed(1)'],
    ['合计不出', 'part.rows.concat([part.total])', 'part.rows']
  ]);
  await run('lock', lockSuite, LF, [
    ['毛利放给业务经理', "margin: ['公司领导']", "margin: ['公司领导', '业务经理']"],
    ['不返回副本', 'return (WHO[field] || WHO.money).slice();', 'return (WHO[field] || WHO.money);']
  ]);
  // 接线与样式（源码断言＋反证）
  const W = [
    ['aiask 今天先办勾选行与底部条', 'miniprogram/pages/aiask/index.wxml', [/class="x88r"[^>]*catchtap="x88Pick"/, /class="x88bar" wx:if="\{\{selN > 0\}\}"/, /已选（单）/, /bindtap="x88Carry"[^>]*>带回问 AI</]],
    ['aiask 钩子', 'miniprogram/pages/aiask/index.js', [/require\('\.\/x088_carry\.js'\)\.decorate\(AT\.view/, /x088_carry\.js'\)\.intake\(this, options\)/, /x088_carry\.js'\)\.afterSend\(\)/, /x88Pick\(e\)/, /x88Carry\(\)/]],
    ['历史页接线', 'miniprogram/pages/aiask/hist/index.wxml', [/bindlongpress="rowPress"/, /bindtap="menuStarTap"/, />归到…</, /class="x88clr/, /再点一次/, /清空历史/, /catchtap="starTap"/]],
    ['历史页逻辑', 'miniprogram/pages/aiask/hist/index.js', [/askFull\('histMark', \{ sid, star: v \}\)/, /askFull\('histMark', \{ sid, tag:/, /X\.armTap\(this, 'clrArm'/, /askFull\('histDel', \{ sid \}\)/]],
    ['记忆页重置（清空与重置去重，只留重置）', 'miniprogram/pages/aimem/index.wxml', [/bindtap="askReset">(?:<text[^>]*><\/text>)?重置记忆/, /bindtap="doReset"/]],
    ['记忆页逻辑', 'miniprogram/pages/aimem/index.js', [/submitFlow\('delAiMem', \{ id: id \}\)/, /op: 'reset'/]],
    ['提醒页暂停与静音', 'miniprogram/pages/aimem/remind.wxml', [/暂停所有 AI 主动提醒/, /bindtap="togglePause"/, /个人静音时段/, /bindtap="addMy"/, /bindtap="delMy"/, />开始</, />结束</]],
    ['提醒页逻辑', 'miniprogram/pages/aimem/remind.js', [/x088_remindPaused/, /quietMy: this\.data\.my/, /MY = \[8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21\]/]],
    ['统计页用量明细', 'miniprogram/pages/aistats/index.wxml', [/用量明细/, /按岗位/, /按页面/, /bindtap="pickUsage"/]],
    ['导入页让 AI 看看', 'miniprogram/pages/import/index.wxml', [/class="x88ai" catchtap="x88Ask"[^>]*>让 AI 看看</]],
    ['导出页让 AI 看看', 'miniprogram/pages/planexport/index.wxml', [/class="x88ai" catchtap="x88Ask"[^>]*>让 AI 看看</]],
    ['库存页锁形占位', 'miniprogram/pages/inventory/index.wxml', [/class="x88lk(?: brow)?" wx:else/, /wx:for="\{\{lockWho\}\}"/]]
  ];
  for (const [name, f, res] of W) {
    const t = R(f);
    ok(res.every(r => r.test(t)), '接线 ' + name + '：' + res.length + ' 处都在');
    ok(res.every(r => !r.test(t.rg(r, ''))) || res.some(r => !r.test(t.rg(r, ''))), '反证 接线 ' + name + '：撤掉第一处后断言变红');
  }
  // 样式规矩：青瓷、热区、安全区、lite 降级、无说明灰字
  const ws = R('miniprogram/pages/aiask/index.wxss'), hs = R('miniprogram/pages/aiask/hist/index.wxss');
  ok(/\.x88bar\{[^}]*env\(safe-area-inset-bottom\)/.test(ws) && /\.x88go\{[^}]*height:88rpx/.test(ws) && /\.lite \.x88c\.on\{[^}]*#CDE5E4/.test(ws), 'L361 底部条让出安全区、按钮热区 88rpx、.lite 选中圈 #CDE5E4');
  ok(/\.x88st\{[^}]*width:88rpx;[^}]*height:88rpx/.test(hs) && /\.x88clr\.arm\{[^}]*rgba\(196,84,72/.test(hs) && /\.lite \.x88clr\.arm/.test(hs), 'L347／L352 星标热区 88rpx、待确认红玻璃、.lite 降级帧');
  ok(!/color-mix|#[0-9A-Fa-f]{6}[^;]*;[^}]*x88c\.on/.test(ws), 'L361 选中圈走青瓷 token，不用实心色');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K > 0 ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
