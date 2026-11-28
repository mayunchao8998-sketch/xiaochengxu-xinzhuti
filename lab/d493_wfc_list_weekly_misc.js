// d493 · wfc 二、四、五（2026-10-05 夜，审核派）
// 二 流水页·分公司领导（规格 04 §0 / §0.1）：不出「库存台账」分段、带 view=ledger 进来落回流水、不给到货通知单、台账两颗 Excel 不出
// 四 周报「等审批超过 N 小时」：实时路径（qWeeklyReport）原来不传 approvalHours → missing 永远挂 APPROVAL_HOURS_NOT_CONFIGURED、卡点永远不出；
//    封存路径同样没传。改成服务端一份 APPROVAL_HOURS，两条路都传；前端标签读 bottleneck.hours（规格 18 §5-2「正本定」→ 以服务端为准）
// 五 register 走 submitFlow 认结果未明；dayin 刷新失败留旧列表；vehicle 读失败不出「0 趟」、不露原话；invoice 删说明灰字；binder 缺件时「标记为已装订」置灰
// 每条撤修复都红（见报告）。
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = rel => fs.readFileSync(path.join(MP, rel), 'utf8');
const tick = () => new Promise(r => setTimeout(r, 5));
const S = JSON.stringify;

async function main() {
  const { mkPage } = require('./mpload');

  console.log('【d493】10-05 夜修件 二、四、五');
  console.log('\n二 流水页·分公司领导');
  const lw = rd('pages/list/index.wxml');
  const segAt = lw.indexOf('库存台账');
  const segTag = lw.slice(lw.lastIndexOf('<', lw.lastIndexOf('data-v="ledger"', segAt)), segAt);
  ok(/wx:if="\{\{!scopeTag\}\}"/.test(segTag), '「库存台账」分段带 wx:if="{{!scopeTag}}"　' + segTag.replace(/\s+/g, ' ').slice(0, 120));
  const expTags = (lw.match(/<[^>]*bindtap="(expXls|doExportSheet)"[^>]*>/g) || []);
  // 问285-02（873c2a4b6）：流水页「导出 Excel」并进 exportMenu 半屏，入口是 expXls（→ exportNow）；按日导单浮层里仍是 doExportSheet。两颗都得按 canLedgerXls 收
  ok(expTags.length >= 2 && expTags.some(t => /expXls/.test(t)) && expTags.some(t => /doExportSheet/.test(t)) && expTags.every(t => /canLedgerXls/.test(t)), '两颗 Excel 导出（expXls / doExportSheet）都按 canLedgerXls 收　' + expTags.length + ' 颗');
  ok(!/bindtap="exportNow"/.test(lw), '导出 Excel 不再有绕过半屏的裸 exportNow 入口');
  async function listAs(me, view) {
    globalThis.wx._store = { user_role: me.role };
    const calls = [];
    const pg = mkPage('pages/list/index.js', { me: me, call: async (a, d) => { calls.push(a); return /^q(Flow|Orders|Prices)$/.test(a) ? [] : {}; } });
    try { pg.onLoad({}); } catch (e) {}
    pg.setData({ view: view || 'flow' });
    try { pg.onShow(); } catch (e) { pg.__err = e.message; }
    await tick();
    return pg;
  }
  let pg = await listAs({ _id: 'u1', role: 'boss', orgUnit: '电商分公司', status: 'active', name: '甲' }, 'ledger');
  ok(!!pg.data.scopeTag, '电商分公司领导 scopeTag 非空　' + S(pg.data.scopeTag) + (pg.__err ? '　onShow 报错 ' + pg.__err : ''));
  ok(pg.data.view === 'flow', '带 view=ledger 进来落回流水　view=' + pg.data.view);
  ok(pg.data.canArrival === false, '不给到货通知单　canArrival=' + pg.data.canArrival);
  ok(pg.data.canLedgerXls === false, '台账 Excel 不给　canLedgerXls=' + pg.data.canLedgerXls);
  pg.switchView({ currentTarget: { dataset: { v: 'ledger' } } });
  ok(pg.data.view === 'flow', '点台账分段（构造调用）也切不过去');
  pg = await listAs({ _id: 'u2', role: 'boss', orgUnit: '贸易分公司', status: 'active', name: '乙' }, 'ledger');
  ok(!pg.data.scopeTag && pg.data.view === 'ledger' && pg.data.canArrival === true && pg.data.canLedgerXls === true,
    '贸易分公司领导（同公司领导）照旧：台账、到货通知单、台账 Excel 都在　' + S([pg.data.scopeTag, pg.data.view, pg.data.canArrival, pg.data.canLedgerXls]));
  pg = await listAs({ _id: 'u3', role: 'keeper', orgUnit: '仓储物流分公司', status: 'active', name: '丙' }, 'ledger');
  ok(pg.data.view === 'ledger' && pg.data.canArrival === true && pg.data.canLedgerXls === true, '库管照旧　' + S([pg.data.view, pg.data.canArrival, pg.data.canLedgerXls]));

  console.log('\n四 周报等审批超时');
  {
    const { load, S: DB, as } = require('./load');
    const api = load('cloudfunctions/api/index.js');
    Object.keys(DB).forEach(k => { if (!/^__/.test(k)) delete DB[k]; });
    DB.users = [{ _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }];
    DB.orders = []; DB.prices = []; DB.millstock = [{ _id: 'CONFIG', fundLimit: 1 }]; DB.requests = []; DB.counters = []; DB.oplogs = [];
    DB.plans = [{ _id: 'P1', status: 'pending', createTime: new Date(Date.now() - 30 * 3600000), date: '2026-10-05' },
                { _id: 'P2', status: 'pending', createTime: new Date(Date.now() - 2 * 3600000), date: '2026-10-05' }];
    as('o-a');
    const r = await api.main({ action: 'qWeeklyReport', period: { kind: 'week' } });
    const d = (r && r.data) || {};
    ok(r && r.ok && Array.isArray(d.missing) && d.missing.indexOf('APPROVAL_HOURS_NOT_CONFIGURED') < 0, '实时路径 missing 不再挂 APPROVAL_HOURS_NOT_CONFIGURED　' + S(d.missing));
    const b = (d.bottlenecks || []).find(x => x && x.code === 'APPROVAL_DELAYED');
    ok(!!b && b.count === 1 && b.hours === 24, '等审批 30 小时那张出卡点、2 小时那张不算，带 hours:24　' + S(b));
    const W = require('../cloudfunctions/api/weeklyreport');
    const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
    const seal = src.slice(src.indexOf('WSEAL.sealLastFullWeek(db, {'), src.indexOf('WSEAL.sealLastFullWeek(db, {') + 300);
    ok(W.APPROVAL_HOURS === 24 && /approvalHours: WREPORT\.APPROVAL_HOURS/.test(seal), '封存路径同一个值（WREPORT.APPROVAL_HOURS）');
    const rj = rd('pages/report/index.js');
    ok(/'等审批超过 ' \+ \(b\.hours > 0 \? b\.hours : DELAY_HOURS\) \+ ' 小时'/.test(rj), '前端标签以服务端 hours 为准、没有才退回 24');
  }

  console.log('\n五-1 register 注册提交走 submitFlow');
  {
    const seen = { modal: [], alert: [], shown: 0, cf: 0 };
    globalThis.wx._store = {};
    const oldCf = globalThis.wx.cloud.callFunction;
    globalThis.wx.cloud.callFunction = async () => { seen.cf++; return { result: { ok: false, msg: '' } }; };
    const pg = mkPage('pages/register/index.js', {
      call: async (a) => { if (a === 'register') { const e = new Error('还没确认是否提交上'); e.unknown = true; e.reqId = 'r1'; throw e; } return { found: false }; },
      alert: (t) => seen.alert.push(t), modal: (o) => seen.modal.push(o && o.title)
    });
    pg.onShow = () => { seen.shown++; };
    pg.setData({ saving: true });
    pg._submitReg({ action: 'register', name: '张三', phone: '13800000000', role: 'keeper', company: '', orgUnit: '电商分公司' });
    for (let i = 0; i < 10; i++) await tick();
    globalThis.wx.cloud.callFunction = oldCf;
    ok(seen.cf === 0, '不再裸调 wx.cloud.callFunction　' + seen.cf + ' 次');
    ok(seen.alert.indexOf('还没确认是否提交上') >= 0 && seen.modal.indexOf('提交失败') < 0, '网络断 / 超时 → 结果未明三条出路，不说「提交失败」　alert=' + S(seen.alert) + ' modal=' + S(seen.modal));
    ok(pg.data.saving === false, '按钮放开');
    const p2 = mkPage('pages/register/index.js', { call: async (a, d) => (a === 'register' ? { user: { role: 'keeper', status: 'pending', name: d.name } } : {}) });
    let s2 = 0; p2.onShow = () => { s2++; };
    p2._submitReg({ action: 'register', name: '李四', phone: '13800000001', role: 'keeper', company: '', orgUnit: '电商分公司' });
    for (let i = 0; i < 10; i++) await tick();
    ok(s2 === 1, '办成了照旧刷成「等待审批」态');
  }

  console.log('\n五-2 dayin 刷新失败留旧列表');
  {
    const dw = rd('pages/dayin/index.wxml');
    ok(/wx:if="\{\{!loading && !noPerm && \(!error \|\| orders\.length\)\}\}"/.test(dw) && /stale/.test(dw), '列表块条件改成「没出错或有旧列表」、出错时降透明度');
    const me = { _id: 'k', role: 'purchase', status: 'active', name: '物采' };   // 2026-10-10 M2路：dayin 只给物采／领导／运维，库管不看单价金额
    let fail = false;
    globalThis.wx._store = { user_role: 'purchase' };
    const pg = mkPage('pages/dayin/index.js', { me: me, fetchMe: async () => me,
      call: async (a) => { if (fail) throw new Error('cloud.callFunction:fail timeout 原始报错'); return a === 'qOrders' ? [{ _id: 'o1', mode: 'in', date: '2026-10-05', truck: '晋A1', items: [{ spec: 'HRB400E Φ16×9000', weight: 10 }] }] : []; } });
    pg.onLoad({ date: '2026-10-05' });
    for (let i = 0; i < 10; i++) await tick();
    ok(pg.data.orders.length === 1 && !pg.data.error, '先取到一单');
    fail = true;
    pg.retry();
    ok(pg.data.loading === false, '有旧列表时重试不盖骨架屏　loading=' + pg.data.loading);
    for (let i = 0; i < 10; i++) await tick();
    ok(pg.data.orders.length === 1 && pg.data.error === '没加载出来，' && !/fail|timeout/.test(pg.data.error), '刷新失败：旧列表留着、错误行「加载失败，重试」、不露原始报错　' + S(pg.data.error));
  }

  console.log('\n五-3 vehicle 读失败');
  {
    const vw = rd('pages/vehicle/index.wxml');
    ok(/class="vst[^"]*" wx:if="\{\{!loading && \(!error \|\| trips\.length\)\}\}"/.test(vw), '统计格（N 趟）读失败且没有旧数时不出');
    globalThis.wx._store = {};
    const pg = mkPage('pages/vehicle/index.js', { call: async () => { throw new Error('服务暂不可用，请稍后再试或联系管理员'); } });
    pg.onLoad({ truck: encodeURIComponent('晋A12345') });
    for (let i = 0; i < 10; i++) await tick();
    ok(pg.data.error === '加载失败，重试', '错误行写「加载失败，重试」、不露原话　' + S(pg.data.error));
  }

  console.log('\n五-4 invoice 删说明灰字');
  ok(rd('pages/invoice/index.wxml').indexOf('仅清除发票标记') < 0 && !/class="undon"/.test(rd('pages/invoice/index.wxml')), 'wxml 不再有 .undon 那行');
  ok(!/^\.undon\{/m.test(rd('pages/invoice/index.wxss')), 'wxss 的 .undon 一并删');

  console.log('\n五-5 binder 缺件时「标记为已装订」置灰');
  {
    const bw = rd('pages/binder/index.wxml');
    const marks = bw.match(/<view[^>]*bindtap="markBook"[^>]*>/g) || [];
    ok(marks.length === 2 && /stat\.out\.miss \? 'off'/.test(marks[0]) && /stat\.pickup\.miss \? 'off'/.test(marks[1]), '两本都按 miss 加 off　' + marks.length + ' 颗');
    const sent = [];
    globalThis.wx._store = {};
    const pg = mkPage('pages/binder/index.js', { call: async (a, d) => { sent.push(a); return {}; } });
    pg.load = () => {};
    // 此段只测库管缺件拦截；原夹具跳过onLoad，须显式设已获装订权限。
    // 无权岗位写入口由d1021另测，不能靠默认false替代缺件条件。
    pg.setData({ canMark: true, stat: { out: { n: 5, ok: 3, miss: 2 }, pickup: { n: 4, ok: 4, miss: 0 } }, marking: '' });
    pg.markBook({ currentTarget: { dataset: { book: 'out' } } });
    for (let i = 0; i < 5; i++) await tick();
    ok(sent.indexOf('markBinder') < 0 && pg.data.marking === '', '出库单缺 2 张：点了不发 markBinder　' + S(sent));
    pg.markBook({ currentTarget: { dataset: { book: 'pickup' } } });
    for (let i = 0; i < 5; i++) await tick();
    ok(sent.indexOf('markBinder') >= 0, '提货单齐了：照常发 markBinder');
  }

  console.log(bad ? `\n❌ d493 有 ${bad} 处不对` : '\n✅ d493 全部通过');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.log('  ❌ 演练跑不起来：' + (e && e.stack || e)); process.exit(1); });
