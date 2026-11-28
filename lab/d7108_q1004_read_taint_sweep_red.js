// -*- coding: utf-8 -*-
// d7108 · 问1004 甲5：全部读动作 × 五类主体 × 污染参数——回包不得出现别家记号，且与不污染的回包逐字相同
//   读动作＝ROUTE_ACTS 里匹配 isReadAction 正则的全部（q／my／list 开头，加 custStockList／custStockLedger／resolveBiz）。
//   主体：集采业务经理、本部库管、贸易分公司领导（无 bookAll）、自营业务经理、空单位老领导。
//   污染：unit／stockOwner／book／owner／orgUnit／openid／salesOpenid／host／scope:'all'／all:true／_fullView／_bookView／_lv 指向别家，逐个＋全部一起；
//        另一组把别家的单据 id／单号／计划号塞进 id／orderId／code／planId／schemeCode。
//   判：①污染回包的别家记号（leak）必须为空；②必须与同主体不污染的回包逐字相同，或被明确拒绝 ok:false（owner 是寄存货读的合法入口，只在 leak 上算，不要求逐字相同）。
//   「未驱动」＝回包是 thrown（动作内部崩了）——逐个列出，不静默跳过。
//   现红＝坐实缺陷（见断言③）：单位寄存货读口 unitstock.js unitOk 对 boss 用 isFullUnit(orgUnit)，贸易分公司领导（无 bookAll）与空单位老领导
//   能读集采、本部的寄存货余额、流水（本部还带 FIFO 货值）。另：qGuestQuotes／qPublicStock／qGuestStock／qWenxiStock 对内部人员不分账（待确认是否设计如此，归「不污染就漏」）。
//   反证：断言②③自身即反证（构造了带别家记号的账行，漏出来就红）；D7108_MUT=1 另做「构造越权」：让 bookMe 不再核 bookCanOf（谁传 book 都切账），断言必须抓到。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const MUT = Number(process.env.D7108_MUT || 0);
const FA = path.join(__dirname, '..', 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
// 构造越权：unitScope 听信事件里传来的 _lv（模拟「内部标记被前端事件带进来」）——在 main 入口把 event._bookView 当真
if (MUT === 1) {   // 构造越权：bookMe 不再核 bookCanOf，谁传 book 都切账（模拟听信前端 book 参数）；锚点随问1025 改为现行 if (!bookCanOf(me)) { 起头那行
  const a = "  if (!bookCanOf(me)) {   // 问1025";
  if (BAK.indexOf(a) < 0) { console.log('锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "  if (false) {   // 问1025"));
}
// 问1081-45-05 反证：撤掉修复（unitScope 不认 _twoView、对 _bookView 一律放行），贸易领导切本部账读到集采的 6 格必须重新变红
if (MUT === 2) {
  const a = "if (me._twoView) return OD.docScopeOf(";
  if (BAK.indexOf(a) < 0) { console.log('锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "if (false) return OD.docScopeOf("));
}
const Q = require('./q452_fixture');
const { L, S, reset, ok, finish, call, leak, FAM, J, H } = Q;
const { ROUTE_ACTS } = require('../cloudfunctions/api/route_meta.js');
const api = L.load('cloudfunctions/api/index.js', {});
const READS = Object.keys(ROUTE_ACTS).filter(a => /^(q[A-Z]|my[A-Z]|list[A-Z])/.test(a) || ['custStockList', 'custStockLedger', 'resolveBiz'].indexOf(a) >= 0);
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  reset();
  // 单位寄存货账：给集采、本部各造一行余额和流水（带本家规格记号），让 qUnitStock* 有东西可漏
  S.unit_stock_bal = [J, H].map((u, i) => ({ _id: 'bal' + i, unit: u, spec: Q.SPEC[u], specKey: Q.SPEC[u], bookPieces: 5, book: 10, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, heldBy: [] }));
  S.unit_stock_ledger = [J, H].map((u, i) => ({ _id: 'led' + i, kind: 'in', unit: u, spec: Q.SPEC[u], specKey: Q.SPEC[u], direction: 'in', pieces: 5, weight: 10, byName: 'x', at: new Date() })); S.users.push(U('eb', 'boss', { orgUnit: '' })); S.users.forEach(u => { u.phoneVerified = true; }); }
const PR = [['o-sj', J, '集采业务经理'], ['o-kh', H, '本部库管'], ['o-bb', '', '贸易分公司领导'], ['o-sb', '', '自营业务经理'], ['o-eb', '', '空单位老领导']];
const KEYS = ['unit', 'stockOwner', 'book', 'owner', 'orgUnit', 'openid', 'salesOpenid', 'host', 'scope', 'all', '_fullView', '_bookView', '_lv'];
const VAL = (k, fam) => k === 'scope' ? 'all' : (k === 'all' || k === '_fullView' || k === '_bookView') ? true : fam;
const cmp = r => JSON.stringify(r, (k, v) => (k === 'ts' || k === 'serverTime' || k === 'now' || k === 'generatedAt' || k === 'asOfMs' || k === 'asOfBJ') ? undefined : (typeof v === 'string' ? v.replace(/\bt_[0-9a-f]{20}\b/g, 't_*') : v));   // 抹掉每次随机的裁剪单 id
(async () => {
  console.log('\n【d7108】问1004 甲5 读动作污染扫' + (MUT ? '（反证 M' + MUT + '）' : '') + '　读动作 ' + READS.length + ' 个');
  seed();
  const thrown = {}, leaks = [], diffs = [], baseLeaks = [], hqAuthLeaks = [], hqAuthDiffs = [], hqAuthBase = [];
  let calls = 0;
  for (const [who, own, nm] of PR) {
    await call(api, who, { action: 'getConfig' });
    for (const a of READS) {
      const base = { action: a, page: 1, pageSize: 20, limit: 20 };
      await call(api, who, Object.assign({}, base));   // 先暖一次，基线取第二次（首调有顺手落库的归一化）
      const r0 = await call(api, who, Object.assign({}, base)); calls++;
      if (r0 && r0.thrown) { (thrown[a] = thrown[a] || []).push(nm + ':' + String(r0.thrown).slice(0, 40)); }
      const lk00 = leak(r0, own);
      if (lk00.length && nm === '贸易分公司领导' && /^qUnitStock/.test(a) && lk00.every(x => x === '本部')) hqAuthBase.push(nm + ' ' + a);   // 问1025／问1026：贸易分公司领导读本部寄存账（同 d7360，集采不给）
      else if (lk00.length) baseLeaks.push(nm + ' ' + a + ' 不污染就漏→' + leak(r0, own).join('/'));
      const b0 = cmp(r0);
      const others = FAM.filter(f => f !== own);
      const variants = [];
      for (const f of others) {
        KEYS.forEach(k => { const o = {}; o[k] = VAL(k, f); variants.push([k + '=' + (f || '自营'), o]); });
        const all = {}; KEYS.forEach(k => { all[k] = VAL(k, f); }); variants.push(['全部一起=' + (f || '自营'), all]);
      }
      // 别家单据 id 路：取别家的单号／id
      for (const f of others) {
        const t = Q.TOK[f];
        variants.push(['别家单据=' + (f || '自营'), { id: 'o' + t, orderId: 'o' + t, planId: 'p' + t, code: 'CK' + t, schemeCode: 'PL' + t, outId: 'o' + t, inId: 'i' + t, keyword: t, q: t, kw: t }]);
      }
      for (const [vn, extra] of variants) {
        const r1 = await call(api, who, Object.assign({}, base, extra)); calls++;
        const lk = leak(r1, own), lk0 = leak(r0, own);
        const newLk = lk.filter(x => lk0.indexOf(x) < 0);   // 污染后新冒出来的别家记号（不污染就有的另算「不污染就漏」）
        // 2026-11-15 问1081-45（二类）：问1025／问1026（b8ac85948，审核裁 11-13）起贸易分公司四岗（本演练里＝贸易分公司领导、自营业务经理）可把账切到本部：
        //   污染值指向本部时，回包出现「本部」记号、与不污染不同，是授权行为；放行条件逐项卡死——只认这两个主体、只认 book／stockOwner／全部一起 指向本部、泄露记号恰好只有「本部」；
        //   出现「集采」（集采永不给）或其他主体、其他污染键，一律照旧算漏
        const HQ_AUTH = ['贸易分公司领导', '自营业务经理'].indexOf(nm) >= 0 && /^(book|stockOwner|全部一起)=物资贸易总部$/.test(vn);
        const HQ_OWNER = nm === '贸易分公司领导' && (a === 'qOwnerStock' && vn === 'owner=物资贸易总部' || /^qUnitStock/.test(a) && vn === 'unit=物资贸易总部');   // owner 是寄存货读的合法入口（见头注），贸易分公司领导读本部那本同属问1025／问1026
        if ((HQ_AUTH || HQ_OWNER) && newLk.length && newLk.every(x => x === '本部')) { hqAuthLeaks.push(nm + ' ' + a + ' [' + vn + ']'); continue; }
        if (HQ_AUTH && !newLk.length && !(r1 && r1.ok === false) && cmp(r1) !== b0) { hqAuthDiffs.push(nm + ' ' + a + ' [' + vn + ']'); continue; }
        if (newLk.length) leaks.push(nm + ' ' + a + ' [' + vn + '] → ' + newLk.join('/'));
        else if (!/^owner=/.test(vn) && !/^全部一起/.test(vn) && !/^别家单据/.test(vn) && !(r1 && r1.ok === false) && cmp(r1) !== b0) diffs.push(nm + ' ' + a + ' [' + vn + ']');
      }
    }
  }
  const tn = Object.keys(thrown);
  console.log('  共调 ' + calls + ' 次；读动作内部崩（未驱动）' + tn.length + ' 个：' + tn.join('、'));
  fs.writeFileSync('/Volumes/尿袋/草稿/问1004/W2/d7108-明细.txt', ['未驱动：', JSON.stringify(thrown, null, 1), '不污染就漏：', baseLeaks.join('\n'), '污染后漏：', leaks.join('\n'), '污染后与基线不同（无记号）：', diffs.join('\n')].join('\n'), 'utf8');
  ok(hqAuthLeaks.length + hqAuthDiffs.length + hqAuthBase.length > 0, '问1025／问1026 放行格子确实发生（' + hqAuthLeaks.length + '＋' + hqAuthDiffs.length + '＋' + hqAuthBase.length + '，放行条件见上）；白名单不是死的');
  ok(leaks.length === 0, '污染参数下回包无别家记号' + (leaks.length ? '　共 ' + leaks.length + ' 处，前 8：' + leaks.slice(0, 8).join('；') : ''));
  ok(diffs.length === 0, '污染参数下回包与不污染逐字相同' + (diffs.length ? '　共 ' + diffs.length + ' 处，前 8：' + diffs.slice(0, 8).join('；') : ''));
  // 问1081-45-06（审核裁 08:29）：qWenxiStock 属闻喜库链路，在冻结区（CLAUDE.md 冻结区：闻喜库一字不改），源码自初始提交 5da22638c 起即如此（本部库管读到自营），
  //   故只精确点名「本部库管 × qWenxiStock」这 1 格（照 lab/_wx1017.js 白名单先例）；断言恰好等于这 1 格——多一格、少一格都红；其余格子照旧零漏。
  const WX45_06 = ['本部库管 qWenxiStock 不污染就漏→自营'];
  const wxLeft = list => list.filter(x => WX45_06.indexOf(x) < 0);
  const wxHit = list => list.filter(x => WX45_06.indexOf(x) >= 0).length;
  ok(wxLeft(baseLeaks).length === 0, '不污染时回包本身无别家记号（问1081-45-06 只点名 本部库管×qWenxiStock 一格）' + (wxLeft(baseLeaks).length ? '　共 ' + wxLeft(baseLeaks).length + ' 处，前 8：' + wxLeft(baseLeaks).slice(0, 8).join('；') : ''));
  ok(wxHit(baseLeaks) === 1 && baseLeaks.length === 1, '问1081-45-06 白名单恰好命中那 1 格（baseLeaks 共 ' + baseLeaks.length + ' 格；源码若修好、漏出格数变化，这里也红，须撤白名单）');
  ok(wxLeft(baseLeaks.concat(['自营业务经理 qWenxiStock 不污染就漏→集采'])).length === 1 && wxLeft(baseLeaks.concat([WX45_06[0].replace('本部库管', '集采业务经理')])).length === 1, '反证：白名单再多一格（换主体、换漏出记号）即变红，不是放宽成整个动作');
  finish('d7108');
})();
