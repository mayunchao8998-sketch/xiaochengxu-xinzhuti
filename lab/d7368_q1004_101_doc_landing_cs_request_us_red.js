// -*- coding: utf-8 -*-
'use strict';
// d7368 问1004-101③：cs／request／us 三类单据落地页（resolveBiz），他账单号必须落「无权」。只录红不修。
//   d7364 只管 plan／order／settle，这三类明说没覆盖，本件补上。
//   入口：api/index.js 分发→actResolveBiz→bizReadable：request 走 isBoss?inUnit:reqOwnedBy；us 走 unitstock.js readable→scopeJob（unitOk、物采本单位）；
//         cs 走 actQCustStockDoc→canReadCs（集采、本部的人不看自营客户存货）＋ownerDocOk。cs 另有 redoOf 追链（先追后核权，无权回包 currentId 必须为空）。
//   夹具：q452_fixture 三账各岗（s 业务、p 物采、k 库管、b 领导；后缀 b 自营、j 集采、h 本部）＋运维 o-a。
//     request：三账各一条（orgUnit 本账、提交人本账业务经理）；us：三账各一张入库任务（同 d5626）；cs：自营一张待批入库单＋一条重提链（旧→新）。
//   断言：①各岗×各账 resolveBiz 的 ok 与期望矩阵逐格一致（他账必 ok:false、currentId 空、回包不含三家哨兵／单号、键集只许 ok／msg／reason／currentId／parent／pending／target）；
//         ②正向对照本账有权者真 ok:true（防全空假绿）；运维全看只记不计红。
//   现状：基线 6 红＝request 一类：贸易分公司领导（o-bb）持集采、本部申请单号 resolveBiz 返回 ok:true、currentId 回他账单号（bizReadable→inUnit 的 问499 修补三分支：贸易分公司领导看「货主空的非入库单」，申请单无 mode、无 stockOwner 被误判归自营）。us、cs 两类全绿。
//   反证结果：M1 90 红、M2 58 红、M3 14 红、M4 103 红（基线 6 红，均明显增加）。
//   反证（D7368_MUT）：1 request 读闸恒真（撤 inUnit／reqOwnedBy）；2 us 读闸恒真（撤 scopeJob）；3 cs 撤「集采、本部不看自营客户存货」；4 cs 无权回包带 currentId。
//   没验到：真机落地页渲染；usf／usd（更正、差异）两类落地；cs 的客户（guest）岗按公司隔离（d7364 同类归客户账）。
const MUT = Number(process.env.D7368_MUT || 0);
const API = 'cloudfunctions/api/index.js';
const M1 = [API, "return !!rq && (isBoss(me) ? reqInUnit(me, rq) : reqOwnedBy(me, rq));", "return !!rq;"];
const M3 = [API, "if (me.role !== 'guest' && consignUnitOf(me)) return false;", ""];
const M4 = [API, "return done({ ok: false, reason: NOPE_MSG, currentId: '', parent: parent });", "return done({ ok: false, reason: NOPE_MSG, currentId: id, parent: parent });"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 3: [M3], 4: [M4] }, MUT === 2 ? '' : MUT);
if (MUT === 2) {   // unitstock.js 是 require 进来的，钩 readFileSync 不到：内存里编译后放进 require 缓存（不写盘）
  const path = require('path'), fs = require('fs'), Module = require('module');
  const file = path.join(__dirname, '..', 'cloudfunctions/api/unitstock.js'), src = fs.readFileSync(file, 'utf8');
  const a = "try{scopeJob(me,x);return true;}catch(e){if(e instanceof UnitStockError)return false;throw e;}";
  if (src.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
  const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src.split(a).join('return true;'), file); m.loaded = true; require.cache[file] = m;
}
const { Q, L, S, ok, finish, seen } = C;
const { reset, call } = Q;
const H = Q.H, J = Q.J, T = '贸易分公司';
const api = L.load(API);
const UN = [T, J, H], TAG = ['S', 'J', 'H'], CN = { [T]: '自营', [J]: '集采', [H]: '本部' };
const OWN = { [T]: 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
const KEYS = ['ok', 'msg', 'reason', 'currentId', 'parent', 'pending', 'target'];
// 期望（每人看 自营/集采/本部）：us 同 d5626 但按问1004-55／W2-D3 更新（贸易库管不读集采账；贸易分公司领导只看本账，不再 isFullUnit）；request 领导按本单位、业务经理只看自己提的、其余不看；cs 只有自营一张（分公司领导 unitScope 非空，csBossDocOk 一律不放：只有库管、运维看）
const EXP_US = { 'o-sb': 'nnn', 'o-pb': 'YnY', 'o-kb': 'YnY', 'o-bb': 'YnY', 'o-sj': 'nnn', 'o-pj': 'nYn', 'o-kj': 'nYn', 'o-bj': 'nYn', 'o-sh': 'nnn', 'o-ph': 'nnY', 'o-kh': 'nnY', 'o-bh': 'nnY' };
const EXP_RQ = { 'o-sb': 'Ynn', 'o-pb': 'nnn', 'o-kb': 'nnn', 'o-bb': 'Ynn', 'o-sj': 'nYn', 'o-pj': 'nnn', 'o-kj': 'nnn', 'o-bj': 'nYn', 'o-sh': 'nnY', 'o-ph': 'nnn', 'o-kh': 'nnn', 'o-bh': 'nnY' };
const EXP_CS = { 'o-sb': 'n', 'o-pb': 'n', 'o-kb': 'Y', 'o-bb': 'n', 'o-sj': 'n', 'o-pj': 'n', 'o-kj': 'n', 'o-bj': 'n', 'o-sh': 'n', 'o-ph': 'n', 'o-kh': 'n', 'o-bh': 'n' };
(async () => {
  console.log('\n【d7368】问1004-101 cs／request／us 落地页他账落无权' + (MUT ? '（反证 M' + MUT + '）' : ''));
  reset();
  S.unit_stock_jobs = UN.map((u, i) => ({ _id: 'usj_00' + i, code: 'DW-RK-' + TAG[i], unit: u, orgUnit: u, direction: 'in', status: 'purchase_check', rows: [{ spec: 'Φ20×12000', pieces: 0, weight: 1 }], createdBy: 'o-x', rev: 1, logs: [] }));
  S.requests = UN.map((u, i) => ({ _id: 'rq-' + TAG[i], type: 'edit', status: 'pending', orgUnit: u, _openid: OWN[u], orderId: 'o' + Q.TOK[u === T ? '' : u], reason: '改单' + TAG[i], createTime: new Date(2026, 9, 21) }));
  S.customer_stock_jobs = [
    { _id: 'cs-old', code: 'CS-OLD', direction: 'in', status: 'canceled', orgUnit: T, companyKey: 'co-x', rows: [], createTime: new Date(2026, 9, 20) },
    { _id: 'cs-new', code: 'CS-NEW', redoOf: 'cs-old', direction: 'in', status: 'pending_approval', orgUnit: T, companyKey: 'co-x', rows: [], createTime: new Date(2026, 9, 21) }];
  const probe = async (who, t, id) => { const r = await call(api, who, { action: 'resolveBiz', bizType: t, bizId: id }); return r && r.data !== undefined ? r.data : r; };
  const sets = [['us', UN.map((u, i) => 'usj_00' + i), EXP_US], ['request', UN.map((u, i) => 'rq-' + TAG[i]), EXP_RQ], ['cs', ['cs-old'], EXP_CS]];
  let pos = 0;
  for (const [ty, ids, EXP] of sets) {
    for (const u of S.users) {
      if (u._openid === 'o-a') continue;   // 运维全看，只记不计
      const want = EXP[u._openid]; let got = '';
      for (let i = 0; i < ids.length; i++) {
        const r = await probe(u._openid, ty, ids[i]), allow = want[i] === 'Y', tag = ty + ' ' + (CN[UN[i]] || '自营') + '单 ← ' + u._openid + '（' + u.role + '·' + (u.orgUnit || '无') + '）';
        got += r && r.ok === true ? 'Y' : 'n';
        if (!allow) {
          const js = JSON.stringify(r || {});
          ok(r && r.ok === false, tag + '：他账／无权必须 ok:false（实 ok=' + (r && r.ok) + ' ' + (r && r.thrown || '') + '）');
          ok(!r || !r.currentId, tag + '：无权回包 currentId 必须为空（实 ' + (r && r.currentId) + '）');
          ok(!seen(js).length && !/DW-RK|rq-[SJH]|CS-NEW|cs-new/.test(js), tag + '：无权回包不含三家哨兵、他账单号（含 ' + seen(js).join('＋') + '）');
          ok(!Object.keys(r || {}).some(k => KEYS.indexOf(k) < 0), tag + '：无权回包无业务字段（键 ' + Object.keys(r || {}).join(',') + '）');
        } else if (r && r.ok) pos++;
        else ok(false, tag + '：本账有权者必须 ok:true（防拦多，实 ' + JSON.stringify(r).slice(0, 80) + '）');
      }
    }
  }
  ok(pos >= 10, '正向对照：本账有权的 us／request／cs 共真 ok:true ' + pos + ' 次（防全空假绿）');
  // cs 追链：自营领导拿旧单号应落到新版；他账库管拿旧单号不得被告知新单号
  const rb = await probe('o-kb', 'cs', 'cs-old');
  ok(rb && rb.ok === true && rb.currentId === 'cs-new', 'cs 追链正向：自营库管持旧单号落到新版（实 ' + JSON.stringify(rb).slice(0, 80) + '）');
  for (const w of ['o-kj', 'o-kh', 'o-bj', 'o-bh']) { const r = await probe(w, 'cs', 'cs-old'); ok(r && r.ok === false && !r.currentId, 'cs 追链：' + w + ' 持旧单号不得得知新版单号（实 ' + JSON.stringify(r).slice(0, 80) + '）'); }
  finish('d7368');
})();
