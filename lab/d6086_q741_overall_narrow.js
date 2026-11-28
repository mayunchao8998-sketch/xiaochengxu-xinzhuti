// -*- coding: utf-8 -*-
// 演练 d6086（问741 R1／问726 五）：收窄「全公司」触发三行库存表
//   「全公司」类范围词只有同时带库存收发类词（库存、在库、入库、出库、吨、收发存）才出自营／本部／集采三行；问毛利、金额、待审单等走原流程；「三本账」等带账字的问法不变
//   光说「那全公司呢」的追问，库存话题随上一句；上一句没提库存则不出三行
// 反证：把条件改回无条件（范围词一律触发）→ 反例必须变红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { ok } = F;
const { load } = require('./load');
const REL = 'cloudfunctions/ai/ledgerview.js';
const OLD_RE = "const OVERALL_RE = /三本账|三本帐|三个账|全公司|公司整体|整个公司|公司全部|全部账|所有账|各本账|每本账/;";
const isThree = (LV, q, prev) => { const d = LV.decide(q, prev || ''); return !!d && !!d.fence && JSON.stringify(d.books) === JSON.stringify(['自营', '本部', '集采']); };
const POS = ['全公司库存多少', '全公司本月出库多少吨', '公司整体在库多少', '整个公司本月入库', '全公司收发存', '三本账', '三本账加起来多少', '各本账现在怎样'];
const NEG = ['全公司本月毛利', '全公司本月销售额', '全公司待审单有几个', '整个公司这个月赚了多少', '公司整体利润怎么样'];
(async () => {
  console.log('══ ① 修后 ══');
  const LV = load(REL);
  POS.forEach(q => ok(isThree(LV, q), '「' + q + '」→ 三行库存表'));
  NEG.forEach(q => ok(!isThree(LV, q) && LV.decide(q, '') === null, '「' + q + '」→ 不出三行，走原流程'));
  ok(isThree(LV, '那全公司呢', '集采库存多少'), '追问「那全公司呢」上一句问库存 → 三行');
  ok(!isThree(LV, '那全公司呢', '集采本月毛利'), '追问「那全公司呢」上一句问毛利 → 不出三行');
  ok(!isThree(LV, '那全公司呢', ''), '追问「那全公司呢」没有上一句 → 不出三行');
  ok(!isThree(LV, '全公司客户欠款有多少吨', ''), '全公司客户欠款（与账本无关的主题）仍不出三行');
  ok(LV.decide('集采库存多少', '') && LV.decide('集采库存多少', '').unit === '集采分公司', '点名集采一家的问法不受影响');
  console.log('\n══ ② 反证：改回范围词无条件触发 ══');
  const LV0 = load(REL, { replace: [{ from: "const OVERALL_RE = /三本账|三本帐|三个账|全部账|所有账|各本账|每本账|^(?=[\\s\\S]*(?:库存|在库|入库|出库|吨|收发存))[\\s\\S]*(?:全公司|公司整体|整个公司|公司全部)/;", to: OLD_RE }] });
  ok(isThree(LV0, '全公司本月毛利'), '撤修后「全公司本月毛利」又被劫持成三行（反证变红）');
  ok(isThree(LV0, '整个公司这个月赚了多少'), '撤修后「整个公司这个月赚了多少」又被劫持成三行（反证变红）');
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d6086 有 ' + bad + ' 处不对') : '✅ d6086 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6086 异常'); process.exit(1); });
