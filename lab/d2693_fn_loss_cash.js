// -*- coding: utf-8 -*-
// d2693 · 问089-2-5／089-2-6：亏本单判断、可用现金够不够
//   种子：Φ18×9000 最老批 3000；额度 500 万元、已用 96.6 万元（可用 403.4 万元）
//   l1 20 吨按 2900 现在卖：亏 2000 元（每吨亏 100）→ 「亏本」「须领导确认」「成交后只能记账」
//   l2 20 吨按 3000 卖：不亏（0）；按 3100：赚 2000
//   l3 缺吨数或报价：不给结论（sellHold 的缺项话术原样）
//   l4 权限：领导、运维、物采、业务经理（问736）给；库管、客户拒
//   c1 要 100 万：够，剩 303.400；要 450 万：不够，差 46.600
//   c2 额度给公司领导、运维、业务经理（问736，只看）：物采、库管、客户、电商分公司领导拒
//   反证：D2693_MUT=1 亏本不提示领导、=2 够不够比较写反、=3 差额算反，各自必须变红
const { mutate } = require('./d2690_common');
const MUT = process.env.D2693_MUT || '';
const FN = /cloudfunctions\/ai\/finnum\.js$/;
if (MUT === '1') mutate(FN, [["if (loss) t += '须领导确认；事前可以拦，成交后只能记账。';", '']]);
if (MUT === '2') mutate(FN, [['ok = need <= left;', 'ok = need > left;']]);
if (MUT === '3') mutate(FN, [["'，不够，差 ' + wan(need - left)", "'，不够，差 ' + wan(left - need)"]]);
const { run, T } = require('./d2690_fn_common');
(async () => {
  const cell = (r, k) => ((r.table || []).find(x => x.项目 === k) || {});
  let r = await run('o-bT', 'getLossJudge', { spec: 'Φ18×9000', tons: 20, quote: 2900 });
  T.ok(/^亏本：/.test(r.text || '') && cell(r, '现在卖').元 === '-2,000.00' && /每吨亏 100\.00 元/.test(r.text) && /须领导确认/.test(r.text) && /成交后只能记账/.test(r.text), 'l1 2900 卖 20 吨亏 2000、每吨亏 100、须领导确认：' + String(r.text).slice(0, 70));
  r = await run('o-bT', 'getLossJudge', { spec: 'Φ18×9000', tons: 20, quote: 3000 });
  T.ok(/^不亏：/.test(r.text || '') && !/须领导确认/.test(r.text), 'l2 3000 卖：不亏（0）');
  r = await run('o-bT', 'getLossJudge', { spec: 'Φ18×9000', tons: 20, quote: 3100 });
  T.ok(/^不亏：/.test(r.text || '') && cell(r, '现在卖').元 === '2,000.00', 'l2 3100 卖：赚 2000');
  r = await run('o-bT', 'getLossJudge', { spec: 'Φ18×9000', tons: 20 });
  T.ok(!/^亏本|^不亏/.test(r.text || '') && !(r.table || []).length, 'l3 缺报价：不给亏不亏的结论：' + String(r.text).slice(0, 40));
  for (const [w, nm, want] of [['o-bT', '领导', true], ['o-a', '运维', true], ['o-p', '物采', true], ['o-sA', '业务经理', true], ['o-k', '库管', false], ['o-g', '客户', false]]) {
    const q = await run(w, 'getLossJudge', { spec: 'Φ18×9000', tons: 20, quote: 2900 });
    T.ok(want ? /^亏本/.test(q.text || '') : !!q.error, 'l4 ' + nm + (want ? ' 能看' : ' 拒绝'));
  }
  r = await run('o-bT', 'getCashEnough', { amountWan: 100 });
  T.ok(/^要 100\.000 万元，可用 403\.400 万元，够，剩 303\.400 万元/.test(r.text || ''), 'c1 要 100 万：够，剩 303.400：' + String(r.text).slice(0, 50));
  r = await run('o-bT', 'getCashEnough', { amountWan: 450 });
  T.ok(/^要 450\.000 万元，可用 403\.400 万元，不够，差 46\.600 万元/.test(r.text || ''), 'c1 要 450 万：不够，差 46.600：' + String(r.text).slice(0, 50));
  r = await run('o-a', 'getCashEnough', { amountWan: 100 });
  T.ok(/^要 \d.*，够，/.test(r.text || ''), 'c2 运维能看');
  r = await run('o-sA', 'getCashEnough', { amountWan: 100 });
  T.ok(/^要 100\.000 万元，可用 403\.400 万元，够，剩 303\.400 万元/.test(r.text || ''), 'c2 业务经理能看（问736）');
  for (const [w, nm] of [['o-p', '物采'], ['o-k', '库管'], ['o-g', '客户'], ['o-bE', '电商分公司领导']]) {
    const q = await run(w, 'getCashEnough', { amountWan: 100 });
    T.ok(!!q.error || q.refused === true || /这一项看不了/.test(q.text || ''), 'c2 ' + nm + ' 拒绝：' + (q.error || String(q.text).slice(0, 14)));
  }
  T.end();
})();
