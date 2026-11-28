// d1481 · 2026-10-10 E9（总清单九「授权撤销后全出口」，隔离专项）：export / ai 出口
// export：被撤销身份（停用 / 移除 / 驳回 / 客户 / 退出登录）调全部导出类型都拒；分公司领导换单位后导出里不带原单位的单（含隐藏列、隐藏表检查）
// ai：被撤销身份调全部 AI 动作都拒；多轮 history 的助手句签名按身份（岗位 / 公司 / 单位）绑定，换了之后验不过；通知单二维码（scene）定位对被撤销的闻喜库拒
// 对照组（在职同岗）必须放行，证明探针不是瞎的
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const fs = require('fs');
// 撤修反证：E9_UNDO=active 时 export / ai 查账号不再带 status:'active'（临时副本，进程退出即删），本演练必须红
const UNDO = process.env.E9_UNDO === 'active';
function mutated(rel, from, to) {
  if (!UNDO) return rel;
  const src = path.join(__dirname, '..', rel), tmp = src.replace(/index\.js$/, 'index.__e9undo.js');
  const t = fs.readFileSync(src, 'utf8'); if (t.indexOf(from) < 0) throw new Error('撤修找不到原文：' + from);
  fs.writeFileSync(tmp, t.split(from).join(to)); process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) {} });
  return rel.replace(/index\.js$/, 'index.__e9undo.js');
}
const ex = load(mutated('cloudfunctions/export/index.js', "{ _openid: _openid, status: 'active' }", '{ _openid: _openid }'));
const ai = load(mutated('cloudfunctions/ai/index.js', "{ _openid: openid, status: 'active' }", '{ _openid: openid }'));
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const E = '贸易分公司', TJ = '集采分公司', JIA = '山西甲钢铁有限公司', MARK = 'ZZMARK';
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true, phone: '1390000' + String(2000 + id.length * 7 + role.length) }, extra || {});
const TYPES = ['flow', 'ledger', 'sfc', 'settle', 'salebill', 'salebilldata', 'jtoutbill', 'finrecon', 'outbill', 'pickup', 'arrival', 'inbill', 'tracks', 'binder', 'unitrecon', 'custstocknotice'];
const AI_ACTS = Object.keys(ai._t.ALLOW);
function seed(v) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ad', 'admin'), v];
  S.orders = [{ _id: 'O1', code: 'SJTH-E-1', mode: 'out', voided: false, date: '2026-10-01', exported: true, salesOpenid: 'o-s1', orgUnit: E, party: MARK + '客户', items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }], totalWeight: 10, createTime: new Date() }];
  S.plans = []; S.requests = []; S.customer_stock_jobs = [{ _id: 'J1', code: 'KC-1', customerOpenid: 'o-g0', status: 'x', rows: [], companyKey: JIA, qrScene: 'a'.repeat(24), exported: true }];
  S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.prices = []; S.exports = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ailogs = []; S.aidaily = []; S.aichecks = [{ _id: 'c1', type: 'plate', orderId: 'O1', truck: MARK, status: 'ok', qa: [] }];
}
async function expOpen(t) {
  S.__uploads = [];
  as('o-v'); let r; try { r = await ex.main({ type: t, orderId: 'O1', id: t === 'custstocknotice' ? 'J1' : undefined, start: '2026-09-01', end: '2026-10-31' }); } catch (e) { r = { ok: false }; }
  return r && r.ok ? r : null;
}
function sheetFlags() {
  const X = require('xlsx-js-style'); let mark = false, hid = false;
  (S.__uploads || []).forEach(u => {
    const wb = X.read(u.content, { type: 'buffer' }); const txt = JSON.stringify(wb.Sheets);
    if (txt.indexOf(MARK) >= 0) mark = true;
    if (/"hidden":(true|1)/.test(txt) || (wb.Workbook && JSON.stringify(wb.Workbook).indexOf('"Hidden":1') >= 0) || (wb.Workbook && JSON.stringify(wb.Workbook).indexOf('"Hidden":2') >= 0)) hid = true;
  });
  return { mark, hid };
}
(async () => {
  console.log('\n【d1481】E9 授权撤销后 export / ai 出口');
  console.log('\n① export：被撤销身份');
  const SC = [['业务经理 retired', U('v', 'sales', { orgUnit: E, status: 'retired' })], ['业务经理 removed', U('v', 'sales', { orgUnit: E, status: 'removed' })],
    ['业务经理 disabled', U('v', 'sales', { orgUnit: E, status: 'disabled' })], ['业务经理 rejected', U('v', 'sales', { orgUnit: E, status: 'rejected' })],
    ['公司领导 retired', U('v', 'boss', { orgUnit: '公司领导', status: 'retired' })], ['库管 retired', U('v', 'keeper', { status: 'retired' })],
    ['库管 退出登录', U('v', 'keeper', { loggedOut: true })], ['客户 removed', U('v', 'guest', { company: JIA, companyKey: JIA, status: 'removed' })],
    ['业务经理改成客户', U('v', 'guest', { company: JIA, companyKey: JIA })]];
  for (const [n, v] of SC) {
    seed(v); const got = [];
    for (const t of TYPES) if (await expOpen(t)) got.push(t);
    ok(got.length === 0, n + '：' + TYPES.length + ' 种导出全拒' + (got.length ? '——漏：' + got.join(',') : ''));
  }
  console.log('\n② export：分公司领导换单位后，导出不带原单位的单、没有隐藏列 / 隐藏表');
  seed(U('v', 'boss', { orgUnit: TJ }));
  let any = 0, leak = [], hid = [];
  for (const t of TYPES) { const r = await expOpen(t); if (r) { any++; const f = sheetFlags(); if (f.mark) leak.push(t); if (f.hid) hid.push(t); } }
  ok(any > 0 && leak.length === 0, '换到天津的分公司领导：放行 ' + any + ' 种，都不含贸易分公司的单' + (leak.length ? '——漏：' + leak.join(',') : ''));
  ok(hid.length === 0, '导出文件无隐藏列 / 隐藏表' + (hid.length ? '——有：' + hid.join(',') : ''));
  console.log('  对照：');
  seed(U('v', 'boss', { orgUnit: E }));
  let c = 0; for (const t of TYPES) { const r = await expOpen(t); if (r && sheetFlags().mark) c++; }
  ok(c > 0, '在职贸易分公司领导：导出里读得到本单位的单（' + c + ' 种）');

  console.log('\n③ ai：被撤销身份 × 全部 AI 动作（' + AI_ACTS.length + ' 个）');
  for (const [n, v] of SC) {
    seed(v); const got = [];
    for (const a of AI_ACTS) { as('o-v'); let r; try { r = await ai.main({ action: a, orderIds: ['O1'], planIds: ['P1'], question: '库存', quick: 'month' }); } catch (e) { r = { ok: false }; } if (r && r.ok && (n !== '业务经理改成客户' || JSON.stringify(r).indexOf(MARK) >= 0)) got.push(a); }   // 改成客户后是在职客户，AI 合法放行客户那几个，只核不带旧岗位的数
    ok(got.length === 0, n + (n === '业务经理改成客户' ? '：AI 回包不带旧岗位的数' : '：AI 全拒') + (got.length ? '——漏：' + got.join(',') : ''));
  }
  seed(U('v', 'sales', { orgUnit: E }));
  as('o-v'); let r = await ai.main({ action: 'qChecks', orderIds: ['O1'] });
  ok(r.ok, '对照：在职业务经理调 qChecks 放行（探针不是瞎的）');

  console.log('\n④ ai：多轮 history 助手句签名按身份绑定');
  const me0 = { _openid: 'o-v', role: 'sales', orgUnit: E, company: '' };
  const sig = ai._t.histSig(me0, '上轮回答', Date.now());
  const m = x => ({ role: 'assistant', content: '上轮回答', sig });
  ok(ai._t.histOk(me0, m()), '对照：同一身份验得过');
  ok(!ai._t.histOk(Object.assign({}, me0, { orgUnit: TJ }), m()), '换单位：验不过');
  ok(!ai._t.histOk(Object.assign({}, me0, { role: 'keeper' }), m()), '换岗位：验不过');
  ok(!ai._t.histOk(Object.assign({}, me0, { company: JIA, role: 'guest' }), m()), '改成客户并换公司：验不过');
  ok(!ai._t.histOk(Object.assign({}, me0, { _openid: 'o-other' }), m()), '换人：验不过');

  console.log('\n⑤ 通知单二维码 scene 定位：被撤销的闻喜库');
  seed(U('v', 'wenxi', { status: 'retired' }));
  as('o-v'); r = await api.main({ action: 'qWenxiLocate', scene: 'a'.repeat(24) });
  ok(!r.ok, '闻喜库 retired：扫旧码定位拒（' + r.msg + '）');
  seed(U('v', 'sales', { orgUnit: E }));
  as('o-v'); r = await api.main({ action: 'qWenxiLocate', scene: 'a'.repeat(24) });
  ok(!r.ok, '业务经理拿别人生成的码：拒（' + r.msg + '）');
  console.log(bad ? '\n❌ d1481 有 ' + bad + ' 处不对' : '\n✅ d1481 全部通过');
  process.exit(bad ? 1 : 0);
})();
