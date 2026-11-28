// -*- coding: utf-8 -*-
// d6088（问744 存疑1）：每日批量的待办——杨晓锋（bookAll、planUnits 只含贸易分公司和物资贸易总部）读 qDaily，
//   todo.pending 与综述／周研判／月研判输入的「待审批」只含批得了的计划（自营＋本部），集采计划不进他的待办；公司领导（全公司那份）照含集采，作对照。
// 样本：自营、本部、集采各一张待审批计划。杨晓锋待审批 2；公司领导 3。老批次没有 apTxt／todoAp 给空，不拿全公司那份顶。
// 反证：D6088_MUT=1 撤掉按人换（apLim 恒假）；2 批得了的计划不筛（集采混进去）；3 qDaily 只换文字不换 todo。各自必须红。不带 MUT 时自起子进程跑。
'use strict';
const path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const MUT = String(process.env.D6088_MUT || '');
require('./clock_fixed');
const { load, S, as } = require('./load');
const MUTS = {
  '1': { from: "const apLim = me.role === 'boss' && !unit && !data.canApprove(", to: "const apLim = false && !unit && !data.canApprove(" },
  '2': { from: 'const apPls = pls.filter(p => data.inPlanUnit(apMe, p));', to: 'const apPls = pls;' },
  '3': { from: "    if (base.todo !== undefined) base.todo = d.todoAp || null;\n", to: '' }
};
const ai = load('cloudfunctions/ai/index.js', MUT ? { replace: [MUTS[MUT]] } : undefined);
const llm = require(path.join(ROOT, 'cloudfunctions/ai/llm.js'));
const LLM_IN = [];
const enc = n => String(n).replace(/\d/g, d => 'abcdefghij'[d]), dec = t => Number(t.replace(/[a-j]/g, c => 'abcdefghij'.indexOf(c)));
llm._setModel(async p => { LLM_IN.push(String(p.messages[1].content)); return { text: 'OUT_' + enc(LLM_IN.length - 1), usage: { total_tokens: 1 } }; });
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部';
const U = [
  { _id: 'u-top', _openid: 'o-top', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'u-yx', _openid: 'o-yx', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true, planUnits: ['贸易分公司', BU] }];
const PLN = (id, o) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', customerName: 'FAKE_客户', createTime: new Date(), rows: [{ spec: 'Φ16', grade: 'HRB400E', pieces: 1, weight: 1, quotePrice: 4200 }], totalWeight: 1 }, o || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U));
  ['requests', 'counters', 'oplogs', 'exports', 'uc_week_snap', 'ailogs', 'aichecks', 'aipredicts', 'aidocs', 'intents', 'fundlogs', 'orders'].forEach(c => { S[c] = []; });
  S.plans = [PLN('PS'), PLN('PB', { stockOwner: BU }), PLN('PJ', { stockOwner: JC })];
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: new Date() }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [] }];
  S.config = [{ _id: 'subscribe' }];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.aidaily = [];
}
const inOf = t => { const m = /^OUT_([a-j]+)$/.exec(String(t || '')); return m ? LLM_IN[dec(m[1])] : null; };
const num = (s, k) => { const m = new RegExp('"' + k + '":(-?[\\d.]+)').exec(s || ''); return m ? Number(m[1]) : null; };
(async () => {
  console.log('\n【d6088】问744 日报待办只含批得了的计划' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed(); LLM_IN.length = 0;
  await ai._t.dailyJob(true);
  const snap = JSON.parse(JSON.stringify(S.aidaily));
  as('o-yx'); const dy = await ai.main({ action: 'qDaily' });
  as('o-top'); const dp = await ai.main({ action: 'qDaily' });
  const Y = (dy && dy.data) || {}, P = (dp && dp.data) || {};
  ok(Y.todo && Y.todo.pending === 2, '杨晓锋 todo.pending＝2（自营＋本部，集采不算；实 ' + JSON.stringify(Y.todo) + '）');
  ok(P.todo && P.todo.pending === 3, '对照：公司领导 todo.pending＝3（含集采）');
  // 问1196-03：周分析、月分析不再喂混元（旧钉：断言这两段的模型输入里待审批＝2／3，现改钉三层，只严不松）：
  //   ① 夜批这两段一次模型都不调；② rec.briefIn（备料）里杨晓锋 2、公司领导 3；③ 落的程序句里写的张数同样是 2／3
  ok(LLM_IN.filter(t => /"周期":"[周月]"/.test(t)).length === 0, '周分析、月分析 0 次调混元（问1196-03）');
  ok(snap[0].briefIn && snap[0].briefIn.ap.week.待办.待审批 === 2 && snap[0].briefIn.ap.month.待办.待审批 === 2 && snap[0].briefIn.boss.week.待办.待审批 === 3 && snap[0].briefIn.boss.month.待办.待审批 === 3, '备料里杨晓锋待审批＝2、公司领导＝3（周、月）');
  for (const k of ['weekInsight', 'monthInsight']) {
    ok(/待审批 2 张/.test(Y[k]) && !/待审批 3 张/.test(Y[k]), '杨晓锋 ' + k + ' 程序句写待审批 2 张（实 ' + Y[k] + '）');
    ok(/待审批 3 张/.test(P[k]), '对照：公司领导 ' + k + ' 程序句写待审批 3 张');
  }
  for (const k of ['digest']) {
    const x = inOf(Y[k]), y = inOf(P[k]);
    ok(x && num(x, '待审批') === 2, '杨晓锋 ' + k + ' 的模型输入待审批＝2（实 ' + (x ? num(x, '待审批') : x) + '）');
    ok(y && num(y, '待审批') === 3, '对照：公司领导 ' + k + ' 的输入待审批＝3');
  }
  ok(Y.digest !== P.digest && Y.weekInsight !== P.weekInsight && Y.monthInsight !== P.monthInsight, '杨晓锋三段文字是另一份输入生成的，不是全公司那份');
  seed(); S.aidaily = snap.map(d => { const z = JSON.parse(JSON.stringify(d)); delete z.apTxt; delete z.todoAp; return z; });
  as('o-yx'); const dyo = await ai.main({ action: 'qDaily' });
  const O = (dyo && dyo.data) || {};
  ok(dyo && dyo.ok && O.digest === '' && O.weekInsight === '' && O.monthInsight === '' && O.todo === null, '老批次没有他那份：三段文字给空、待办给空，不拿全公司那份顶（实 ' + JSON.stringify([O.digest, O.todo]) + '）');
  if (!MUT) {
    console.log('══ 反证 ══');
    for (const m of Object.keys(MUTS)) {
      const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6088_MUT: m }), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const out = (x.stdout || '') + (x.stderr || '');
      const reds = (x.stdout || '').split('\n').filter(l => /❌/.test(l));
      ok(!/找不到原文/.test(out) && reds.length >= 1, '反证 M' + m + '：' + reds.length + ' 格红');
    }
  }
  console.log('结果：' + (bad ? '❌ ' + bad + ' / ' + n + ' 项不对' : '✅ 全部通过（共 ' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 演练崩了：' + (e && e.stack || e)); process.exit(1); });
