// d1832 · 2026-10-15 E02 正式报告开关：export 的 report（经营报告 Word）、batchpnl（批次涨跌 Excel）读 switches/formalReport
// 规则（手写标准答案）：
//   开关只有 { open: true } 才放；文档不存在、open 不是 true（false/"true"/1）、集合读出错 一律「正式报告暂停导出」。
//   开着也只放原来看得到这两页的岗位：report＝公司领导 boss、运维 admin；batchpnl＝运维、没有单位范围的 boss。
//   业务经理、库管、采购、客户、闻喜库无论开关怎样都拒；分公司领导（boss 且有单位）导批次涨跌 Excel 也拒（同一句，不泄露开关状态）。
//   被拒的零副作用：不上传、不写 exports / oplogs / exportLogs。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const SDK = require('wx-server-sdk');
const { load, S, as, FORMAL_OFF } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, x || {});
const S20 = 'Φ20×12000';
const P = (date, guide) => ({ diameter: 20, category: '螺纹钢', date, mill: guide + 103, spread: 103 });
const ORDERS = [
  { _id: 'i1', code: 'SJ-RK0911-03', mode: 'in', date: '2026-09-11', items: [{ spec: S20, weight: 30, settled: true, costPrice: 3420 }] },
  { _id: 'o1', code: 'XS-0916-01', mode: 'out', date: '2026-09-16', party: '甲', items: [{ spec: S20, weight: 12, saleAmount: 42720 }] }];
const PRICES = [P('2026-09-10', 3380), P('2026-09-16', 3440), P('2026-09-22', 3500)];
const reset = sw => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('bb', 'boss', { orgUnit: '电商分公司' }), U('a', 'admin'), U('s', 'sales', { orgUnit: '电商分公司' }), U('k', 'keeper'), U('p', 'purchase'), U('g', 'guest', { company: 'x', companyKey: 'x' }), U('w', 'wenxi')];
  S.orders = JSON.parse(JSON.stringify(ORDERS)); S.prices = JSON.parse(JSON.stringify(PRICES));
  S.oplogs = []; S.exportLogs = []; S.exports = [];
  if (sw !== undefined) S.switches = sw;
};
const REP = { title: '经营周报', sub: '2026-09-15 — 2026-09-21', sections: [{ key: 'sum', h: '一、经营概况', lines: ['x'] }] };
const OFFMSG = '正式报告暂停导出';

(async () => {
  console.log('\n【d1832】E02 formalReport 开关 + 岗位');
  reset();
  const api = load('cloudfunctions/api/index.js'), ex = load('cloudfunctions/export/index.js');
  const up = []; const _up = SDK.uploadFile; SDK.uploadFile = async o => { up.push(o); return _up(o); };
  const snap = () => JSON.stringify([(S.exports || []).length, (S.oplogs || []).length, (S.exportLogs || []).length, up.length]);
  const voucher = async (who) => { as(who || 'o-bt'); const q = await api.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' }); return q && q.ok && q.data && q.data.voucher; };
  const WHO = ['o-bt', 'o-a', 'o-bb', 'o-s', 'o-k', 'o-p', 'o-g', 'o-w'];
  const VS = {};
  const run = async (who, type) => { as(who); const ev = type === 'report' ? { type: 'report', report: REP, fileName: '经营周报' } : { type: 'batchpnl', voucher: VS[who] || V, fileName: '批次价格涨跌' }; const s0 = snap(); const r = await ex.main(ev); return { r, fx: snap() !== s0 }; };

  // 开关关（不存在）：所有岗位都拒
  reset(); let V = await voucher(); ok(!!V, '0 前提：公司领导拿到批次凭证');
  let allOff = true, fxOff = [], fid = [];
  for (const w of WHO) for (const t of ['report', 'batchpnl']) { const x = await run(w, t); if (!(x.r && x.r.ok === false && (x.r.msg === OFFMSG || w === 'o-g' || w === 'o-w'))) allOff = false; if (x.fx) fxOff.push(w + t); if (x.r && x.r.fileID) fid.push(w + t); }
  ok(allOff && !fxOff.length && !fid.length, '1 缺数：没有 switches 文档（集合都没建）：8 个岗位 × 2 种导出 全拒（客户、闻喜库在更前面的闸被拒，其余回「' + OFFMSG + '」），零副作用，无 fileID');
  // 不是 { open:true } 的值
  for (const bad1 of [{ _id: 'formalReport', open: false }, { _id: 'formalReport', open: 'true' }, { _id: 'formalReport', open: 1 }, { _id: 'formalReport' }, { _id: 'formalReport', paused: false }]) {
    reset([bad1]); V = await voucher();
    const a1 = await run('o-bt', 'report'), a2 = await run('o-a', 'batchpnl');
    ok(a1.r.ok === false && a1.r.msg === OFFMSG && a2.r.ok === false && a2.r.msg === OFFMSG && !a1.fx && !a2.fx, '2 负例：开关文档 ' + JSON.stringify(bad1) + ' → 公司领导、运维也拒');
  }
  // 别的开关文档开着不算
  reset([{ _id: 'entry', open: true }, { _id: 'guestRead', open: true }]); V = await voucher();
  const o1 = await run('o-bt', 'report');
  ok(o1.r.ok === false && o1.r.msg === OFFMSG, '3 负例：只有别的开关（entry/guestRead）开着，formalReport 没建 → 仍拒');

  // 开关开：只放原来看得到的岗位
  reset([{ _id: 'formalReport', open: true }]); V = await voucher(); ok(!!V, '4 前提：开关开，公司领导拿到凭证');
  const rep = {}, bp = {};
  for (const w of ['o-a', 'o-bb']) { as(w); const q = await api.main({ action: 'qBatchPnl', start: '2026-09-15', end: '2026-09-24' }); if (q && q.ok && q.data && q.data.voucher) VS[w] = q.data.voucher; }
  for (const w of WHO) { up.length = 0; rep[w] = await run(w, 'report'); bp[w] = await run(w, 'batchpnl'); }
  ok(rep['o-bt'].r.ok === true && !!rep['o-bt'].r.fileID, '5 正例：开关开，公司领导导经营报告 Word 出文件（' + JSON.stringify(rep['o-bt'].r).slice(0, 80) + '）');
  ok(rep['o-a'].r.ok === true && !!rep['o-a'].r.fileID, '5b 正例：运维导经营报告出文件');
  ok(bp['o-bt'].r.ok === true && !!bp['o-bt'].r.fileID, '6 正例：开关开，公司领导导批次涨跌 Excel 出文件（' + JSON.stringify(bp['o-bt'].r).slice(0, 80) + '）');
  ok(bp['o-a'].r.ok === true && !!bp['o-a'].r.fileID, '6b 正例：运维导批次涨跌出文件（凭证是公司领导本人的？' + JSON.stringify(bp['o-a'].r).slice(0, 80) + '）');
  const deny = ['o-s', 'o-k', 'o-p', 'o-g', 'o-w'];
  ok(deny.every(w => [rep[w].r, bp[w].r].every(r => r && r.ok === false && !r.fileID)) && deny.every(w => !rep[w].fx && !bp[w].fx),
    '7 越权：开关开着，业务经理／库管／采购／客户／闻喜库 两种导出都拒、零副作用');
  ok(bp['o-bb'].r.ok === false && !bp['o-bb'].r.fileID && !bp['o-bb'].fx, '8 越权：开关开着，分公司领导（boss 且有单位）导批次涨跌 Excel 拒（' + bp['o-bb'].r.msg + '）');
  ok(rep['o-bb'].r.ok === true, '8b 分公司领导导经营报告 Word 维持原权限（原来就能导，批次那一节服务端丢）');
  ok(['o-s', 'o-k', 'o-p'].every(w => rep[w].r.msg === OFFMSG && bp[w].r.msg === OFFMSG) && bp['o-bb'].r.msg === OFFMSG, '8c 越权岗位的拒绝语与开关关时同一句（不泄露开关状态）');
  // 读开关出错 → 关
  reset([{ _id: 'formalReport', open: true }]); V = await voucher();
  const exErr = load('cloudfunctions/export/index.js');
  const dbm = SDK.database();
  const orig = dbm.collection.bind(dbm);
  const boom = { where() { return { limit() { return { get: async () => { throw new Error('演练：读开关超时'); } }; } }; } };
  dbm.collection = name => name === 'switches' ? boom : orig(name);
  as('o-bt'); const ee = await exErr.main({ type: 'report', report: REP, fileName: 'x' });
  dbm.collection = orig;
  ok(ee && ee.ok === false && ee.msg === OFFMSG, '9 缺数：读开关出错（超时）→ 按关处理，公司领导也拒（失败关闭）');
  // 反证：撤掉开关判断 → 关着也放
  reset(); V = await voucher();
  const exNo = load('cloudfunctions/export/index.js', { drop: [FORMAL_OFF] });
  as('o-s'); const rn = await exNo.main({ type: 'report', report: REP, fileName: 'x' });
  ok(rn && rn.ok === false, '10 反证：撤掉那一行后业务经理仍被后面的岗位闸拦（双保险，msg：' + rn.msg + '）');
  as('o-bt'); const rn2 = await exNo.main({ type: 'report', report: REP, fileName: 'x' });
  ok(rn2 && rn2.ok === true, '10b 反证：撤掉开关那一行，开关没建公司领导也放行 → 说明 1/2 的红绿确由这一行决定');
  SDK.uploadFile = _up;
  console.log(bad ? '\n❌ d1832 有 ' + bad + ' 处不对' : '\n✅ d1832 全部 ' + n + ' 条通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
