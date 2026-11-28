// d4062 · 2026-10-31 问205-27～31（问187 落地核）：正式报告的周报研判／月报种类、业务经理渲染、亏损单版式、集采不见资金（问199）
//   1 exportBrief kind=weekly 出「周报研判报告」，不带 kind 出「经营盈利分析报告」；两份 docx 合法
//   2 业务经理（sales）按岗位裁：无成本、毛利列，且 exportBrief 能导
//   3 有亏损单时：四（四）亏损与低毛利订单 列出该单，附表 3 带该单号
//   4 集采分公司 boss／sales：exportBrief、exportBiz 一律拒，拒绝语是围栏说明 FENCE_ACT（问1127 起，旧「集采账只记数量」已随问449 放开资金退出集采出口）
//   5 集采 boss／sales 拿不到表与取数签名，冒用他人签名导出表格被拒
//   6 本部（物资贸易总部）能导，且不被集采闸误伤
const fs = require('fs'), cp = require('child_process');
const K = require('./d1900_common');
const { U, ok, S } = K;
const llm = require('../cloudfunctions/ai/llm.js');
const TMP = '/private/tmp/claude-501/-Users-machao-Desktop----------claude-worktrees-funny-volhard-18cfdb/d001cfc3-56d1-4585-b709-046f2032b0e9/scratchpad/r187/';
fs.mkdirSync(TMP, { recursive: true });
llm._setModel(async () => ({ text: '（模型）', usage: { total_tokens: 1 } }));
const fileOf = f => K.store[String(f.fileID).replace('cloud://lab/', '')];
const docTxt = (buf, tag) => {
  const p = TMP + 'd4062_' + tag + '.docx'; fs.writeFileSync(p, buf);
  const r = cp.spawnSync('unzip', ['-p', p, 'word/document.xml'], { maxBuffer: 1 << 26 });
  const x = r.stdout.toString('utf8'); fs.writeFileSync(TMP + 'd4062_' + tag + '.xml', x);
  return { x, ok: r.status === 0 && cp.spawnSync('xmllint', ['--noout', TMP + 'd4062_' + tag + '.xml']).status === 0, t: x.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|') };
};
const JC = { _id: 'jc', _openid: 'o-jc', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' };
const JS = { _id: 'js', _openid: 'o-js', name: '集采业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '集采分公司' };
const BZ = { _id: 'bz', _openid: 'o-bz', name: '本部领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' };
(async () => {
  K.setExport(); K.seed(); [JC, JS, BZ].forEach(u => S.users.push(Object.assign({}, u)));
  const ai = K.mkAi();
  K.as(U.b._openid);
  const q = await ai.main({ action: 'assistant', quick: 'month' });
  const d = q.data || {};
  const w = await ai.main({ action: 'exportBrief', bx: d.bx, bsig: d.bsig, kind: 'weekly' });
  const m = await ai.main({ action: 'exportBrief', bx: d.bx, bsig: d.bsig });
  const W = w.ok && w.data.report ? docTxt(fileOf(w.data.report), 'weekly') : { t: '', ok: false };
  const M = m.ok && m.data.report ? docTxt(fileOf(m.data.report), 'month') : { t: '', ok: false };
  ok('1a', W.ok && W.t.indexOf('周报研判报告') >= 0 && W.t.indexOf('经营盈利分析报告') < 0, 'kind=weekly：周报研判报告，文档合法');
  ok('1b', M.ok && M.t.indexOf('经营盈利分析报告') >= 0 && M.t.indexOf('周报研判报告') < 0, '不带 kind：经营盈利分析报告，文档合法');
  // 2 业务经理
  K.as(U.s._openid);
  const sq = await ai.main({ action: 'assistant', quick: 'mySales' });
  const sd = sq.data || {};
  const sb = await ai.main({ action: 'exportBrief', bx: sd.bx, bsig: sd.bsig });
  const S2 = sb.ok && sb.data.report ? docTxt(fileOf(sb.data.report), 'sales') : { t: '', ok: false };
  ok('2a', S2.ok && S2.t.length > 500, 'sales exportBrief 出报告且文档合法');
  ok('2b', S2.t.indexOf('FIFO 成本（元/吨）') < 0 && S2.t.indexOf('毛利（万元）') < 0 && S2.t.indexOf('单吨毛利（元/吨）') < 0, 'sales 报告无成本、毛利列');
  // 3 亏损单：boss 期间内加一张售价远低于成本的出库单
  const base = S.orders.find(o => o.mode === 'out' && !o.voided);
  const lossCode = 'TH-LOSS1';
  const it = base.items[0];
  S.orders.push(Object.assign(JSON.parse(JSON.stringify(base)), { _id: 'oloss', code: lossCode, totalSale: 1000, payStatus: 'paid', saleSettleStatus: 'settled',
    items: [Object.assign({}, it, { salePrice: 1000, saleAmount: 1000 * (it.weight || 1) })] }));
  K.as(U.b._openid);
  const lq = await ai.main({ action: 'assistant', quick: 'month' });
  const lb = await ai.main({ action: 'exportBrief', bx: lq.data.bx, bsig: lq.data.bsig });
  const L3 = lb.ok && lb.data.report ? docTxt(fileOf(lb.data.report), 'loss') : { t: '', ok: false };
  const sec = L3.t.indexOf('（四）亏损与低毛利订单');
  ok('3a', L3.ok && sec >= 0 && L3.t.indexOf(lossCode, sec) > sec, '有亏损单：（四）小节里列出 ' + lossCode);
  const a3 = L3.t.indexOf('附表 3');
  ok('3b', a3 >= 0 && L3.t.indexOf(lossCode, a3) > a3, '附表 3 带该亏损单');
  // 4 集采拒
  let refused = 0, note = '';
  const notes = [];
  for (const u of [JC, JS]) {
    K.as(u._openid);
    const x = await ai.main({ action: 'exportBrief', bx: d.bx, bsig: d.bsig });
    const y = await ai.main({ action: 'exportBiz', bx: d.bx, bsig: d.bsig });
    if (!x.ok && !y.ok) refused++;
    note = String(x.msg || x.message || x.error || JSON.stringify(x));
    notes.push(String(y.msg || y.message || y.error || JSON.stringify(y)), note);
  }
  ok('4a', refused === 2, '集采 boss、sales 的 exportBrief 与 exportBiz 均被拒');
  // 2026-11-17 问1127：问449（11-02）集采放开资金、钱照本部，moneyOff 对集采为假，程序拒走 FENCE_ACT（与本部同一句）；「集采账只记数量」说明（NOTE）已不再对集采出口。断言跟到现行拒绝语，仍要求是拒绝语而不是验签失败，且不得带金额
  const CGx = require('../cloudfunctions/ai/consign.js');
  // 问1184-03：consign.moneyHit 随去钱机制已删；金额写法正则在演练里自留一份（取自删前 AMT_RE，不放宽）
  const AMT_RE = /[¥￥]|人民币|RMB|\d\s*(?:元|万元|块钱|块|元\/吨|万(?!吨))|(?:元|块)\s*\/\s*吨|\d\s*\/\s*吨|吨价|单价|[零一二三四五六七八九十百千两]\s*(?:万(?!吨)|亿|块钱|元(?!素))|(?:销售额|销售收入|营业额|营收|收入|货款|金额|毛利|利润|成本|货值|回款|进价|售价)[^\n。；]{0,6}\d/;
  ok('4b', notes.length === 4 && notes.every(n => n === CGx.FENCE_ACT && !/签名|验签|bsig|无权限/.test(n) && !AMT_RE.test(n)), 'exportBrief、exportBiz 的拒绝语都是围栏说明 FENCE_ACT（不是验签失败、不带金额）');
  // 5 集采拿不到表与签名；冒用 boss 的表签名导出表格、导出对话也被拒（调度层 BLOCK_ACTIONS 整体拦）
  for (const u of [JC, JS]) {
    K.as(u._openid);
    const sq2 = await ai.main({ action: 'assistant', quick: 'stock' });
    const t2 = sq2.data || {};
    ok('5a-' + u._id, !t2.tsig && !t2.bsig && !(t2.table || []).length, u.name + ' 问库存拿不到表签名、取数签名');
    K.as(U.b._openid);
    const bs = await ai.main({ action: 'assistant', quick: 'stock' });
    K.as(u._openid);
    const et = await ai.main({ action: 'exportTable', table: (bs.data || {}).table, tsig: (bs.data || {}).tsig, title: (bs.data || {}).ttl });
    ok('5b-' + u._id, !et.ok, u.name + ' 冒用他人表签名导出被拒');
  }
  // 6 本部：不被集采闸误伤，走本部自己的拒绝语
  K.as(BZ._openid);
  const bq = await ai.main({ action: 'assistant', quick: 'month' });
  const bb = await ai.main({ action: 'exportBrief', bx: bq.data.bx, bsig: bq.data.bsig });
  ok('6', !!bq.data.bx && !!bq.data.bsig && !bb.ok && /本部账/.test(String(bb.msg)) && !/集采账只记数量/.test(String(bb.msg)), '本部领导：拿得到签名、导出走本部自己的拒绝语，不是集采说明');
  K.done('d4062');
})().catch(e => { console.error(e); process.exit(2); });
