// -*- coding: utf-8 -*-
// d4870 问237 审核三裁定（A1／A2）：
//   A1 集采、本部开放查「本单位寄存货」的入库（到货）吨数——只出车数、吨数，一个钱键都不带；查别单位（贸易分公司、另一家、全公司）照旧拒；
//   A2 集采、本部账不出「按客户」分组（内部寄存没有客户公司）：回答文字、data.byParty、逐车行、表格客户列、追问胶囊「按客户看」都不出；自营账照旧。
//   先红后绿：子进程撤修反证——撤掉任何一处，本演练对应断言必红（ok 条数 ≥ 下表数）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4870_q237_unit_arrivals_nobyparty.js
'use strict';
const path = require('path'), fs = require('fs');
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const FU = require('../cloudfunctions/ai/followups.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const U = (id, name, role, unit) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: unit });
const it = (w, x) => Object.assign({ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: 3300, saleAmount: w * 3300, costPrice: 3000, costAmount: w * 3000 }, x || {});
const MONEY = /万元|[金价额利]|\d[\d,]*\.\d{2}\s*元|costPrice|salePrice|amount|price/;
function mk() {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin', '公司领导'), U('jc', '集采业务', 'sales', '集采分公司'), U('jb', '集采领导', 'boss', '集采分公司'), U('bb', '本部业务', 'sales', '物资贸易总部'),
      U('bbb', '本部领导', 'boss', '物资贸易总部'), U('my', '贸易业务', 'sales', '贸易分公司'));
    S2.orders = [
      { _id: 'i1', code: 'RK-1', mode: 'in', voided: false, date: d(30), warehouse: '闻喜一库', truck: '晋M00001', verified: true, items: [it(100)], totalWeight: 100 },
      { _id: 'c1', code: 'JC-OUT1', mode: 'out', wxStatus: 'done', voided: false, date: d(2), stockOwner: '集采分公司', salesOpenid: 'o-jc', party: '集采客户', truck: '晋B11111', totalWeight: 12, items: [it(12, { truck: '晋B11111' })] },
      { _id: 'c2', code: 'JC-IN1', mode: 'in', voided: false, date: d(5), stockOwner: '集采分公司', warehouse: '闻喜一库', truck: '晋B22222', items: [it(60)] },
      { _id: 'b1', code: 'BB-OUT1', mode: 'out', wxStatus: 'done', voided: false, date: d(2), stockOwner: '物资贸易总部', salesOpenid: 'o-bb', party: '本部客户', truck: '晋C11111', totalWeight: 8, items: [it(8, { truck: '晋C11111' })] },
      { _id: 'b2', code: 'BB-IN1', mode: 'in', voided: false, date: d(4), stockOwner: '物资贸易总部', truck: '晋C22222', totalWeight: 25, items: [it(25)] },
      { _id: 'o1', code: 'SJTH-1', mode: 'out', wxStatus: 'done', voided: false, date: d(3), party: '甲客户有限公司', truck: '晋A11111', salesOpenid: 'o-my', orgUnit: '贸易分公司', totalWeight: 30, items: [it(30, { truck: '晋A11111' })] }
    ];
  });
}
const REFUSE = '这个单位的账你看不了，只能看本单位的。';
async function tool(who, name, args, q) {
  mk(); as(who); const rec = {}; fake([{ call: name, args: args || {} }, { call: name, args: args || {} }, { say: '好的。' }], rec);
  const r = await ai.main({ action: 'assistant', question: q || '看一下' }); return { r: r, dt: (r && r.data) || {}, seen: rec.seen.join('\n') };
}
(async () => {
  // ---- A1：本单位入库吨数 ----
  for (const [who, unit, tons, cars] of [['o-jc', '集采分公司', '60.000', '1'], ['o-jb', '集采分公司', '60.000', '1'], ['o-bb', '物资贸易总部', '25.000', '1'], ['o-bbb', '物资贸易总部', '25.000', '1']]) {
    for (const args of [{}, { unit: unit }]) {
      const x = await tool(who, 'getArrivals', Object.assign({ from: d(30), to: d(0) }, args));
      ok(x.seen.indexOf(tons + ' 吨') >= 0 && x.seen.indexOf('到货 ' + cars + ' 车') >= 0 && !/无权限|看不了/.test(x.seen), who + ' ' + JSON.stringify(args) + '：本单位入库 ' + tons + ' 吨查得到 ' + x.seen.slice(0, 60).replace(/\n/g, '|'));
      ok(!MONEY.test(x.seen.replace(/寄存货只记吨数，不算钱/g, '')), who + ' ' + JSON.stringify(args) + '：入库回包无钱键');
    }
    // 别单位照旧拒
    for (const other of ['贸易分公司', unit === '集采分公司' ? '物资贸易总部' : '集采分公司']) {
      const x = await tool(who, 'getArrivals', { from: d(30), to: d(0), unit: other });
      ok(x.seen.indexOf(REFUSE) >= 0 && !/60\.000|25\.000|100\.000/.test(x.seen), who + ' 查 ' + other + '：拒，不漏别家吨数');
    }
    const w = await tool(who, 'getArrivals', { from: d(30), to: d(0), unit: '全公司' });
    ok(!/100\.000/.test(w.seen) && /贸易分公司：看不了/.test(w.seen), who + ' 查全公司：自营行看不了、不漏 100.000 ' + w.seen.slice(0, 80).replace(/\n/g, '|'));
  }
  // 入库批次（带成本价）仍不开放给两单位
  let x = await tool('o-jb', 'getInboundBatches', {});
  // 问1188 起表里有「成本价／当日采购价」两列，寄存账一律占位「—」：列名不算泄露，值必须是「—」，除此之外不许再出现成本字样或 3000
  const PH = /"(?:成本价|当日采购价)（元\/吨）":"—"/g;
  ok(!/costPrice|成本|3000/.test(x.seen.replace(PH, '')) && (x.seen.match(/"(?:成本价|当日采购价)（元\/吨）":"[^"]*"/g) || []).every(c => /":"—"$/.test(c)), '集采领导走入库批次：仍无成本价（只开放到货吨数）');
  // 自营照旧：贸易分公司业务（无到货权限）不变，运维看全公司 100 吨
  x = await tool('o-ad', 'getArrivals', { from: d(30), to: d(0), unit: '贸易分公司' });
  ok(/100\.000/.test(x.seen), '自营照旧：运维查贸易分公司到货 100.000 吨');
  // 到货快捷胶囊不因开放而多出
  const Q = require('../cloudfunctions/ai/index.js');
  // ---- A2：不出按客户分组 ----
  // 问495（审核裁定）：本部、集采人员不带 unit 查自家出库，必须和带本单位 unit 的回包逐字一致（以带 unit 的为准），出库、到货两个工具都验
  for (const [who, unit] of [['o-jc', '集采分公司'], ['o-jb', '集采分公司'], ['o-bb', '物资贸易总部'], ['o-bbb', '物资贸易总部']]) {
    for (const tn of ['getOutbound', 'getArrivals']) {
      const n0 = await tool(who, tn, { from: d(30), to: d(0) }), n1 = await tool(who, tn, { from: d(30), to: d(0), unit: unit });
      ok(n0.seen && n0.seen === n1.seen, who + ' ' + tn + '：不带 unit 与带本单位 unit 回包逐字一致');
    }
  }
  for (const [who, unit, tons] of [['o-jc', '集采分公司', '12.000'], ['o-jb', '集采分公司', '12.000'], ['o-bb', '物资贸易总部', '8.000'], ['o-bbb', '物资贸易总部', '8.000'], ['o-ad', '集采分公司', '12.000']]) {
    for (const args of [{}, { unit: unit }]) {
      if (who === 'o-ad' && !args.unit) continue;
      const y = await tool(who, 'getOutbound', Object.assign({ from: d(30), to: d(0) }, args), '按客户看出库');
      const j = y.seen;
      ok(j.indexOf(tons) >= 0 && !/按客户/.test(j) && !/byParty/.test(j) && !/集采客户|本部客户|未填公司的客户/.test(j), who + ' ' + JSON.stringify(args) + '：出库有吨数 ' + tons + '、无按客户分组、逐车行无客户名');
      ok(!/"客户"/.test(j), who + ' ' + JSON.stringify(args) + '：表格无客户列');
    }
  }
  // ③ 自营业务岗（非名单内）问别单位寄存账：只出固定拒绝句，不漏别家吨数；运维照旧能看（unitAllowed 业务岗须 topStaff）
  for (const other of ['集采分公司', '物资贸易总部']) {
    for (const tn of ['getOutbound', 'getArrivals']) {
      const q = await tool('o-my', tn, { from: d(30), to: d(0), unit: other });
      // 问1025／问1011：注册在贸易分公司的业务经理可看本部账（范围叠「本人名下」）；o-my 在本部没有名下的单，getOutbound 查本部＝「没有出库」，仍不漏 8.000 吨
      if (tn === 'getOutbound' && other === '物资贸易总部') ok(/没有出库/.test(q.seen) && q.seen.indexOf(REFUSE) < 0 && !/12\.000|60\.000|8\.000|25\.000/.test(q.seen), '自营业务 ' + tn + ' 查 ' + other + '：本人名下为空→没有出库，不漏别家吨数（问1025 同岗看本部）');
      else ok((q.seen.indexOf(REFUSE) >= 0 || (tn === 'getArrivals' && /没有权限|无权限/.test(q.seen))) && !/12\.000|60\.000|8\.000|25\.000/.test(q.seen), '自营业务 ' + tn + ' 查 ' + other + '：拒，不漏别家吨数');
    }
  }
  const z = await tool('o-my', 'getOutbound', { from: d(30), to: d(0) });
  // 问1180／问1181 工具侧统一格式：总数问句只报「最多的客户」、表带客户列；点了按客户分组才出分组表（客户列＋吨）
  ok(/最多的客户 甲客户有限公司 30\.000 吨/.test(z.seen) && /"客户"/.test(z.seen), '自营账照旧：最多的客户、客户列都在（byParty 不进工具回包，由 d4660 断言寄存账无 byParty）');
  const zg = await tool('o-my', 'getOutbound', { from: d(30), to: d(0), groupBy: 'party' });
  ok(/按客户共 1 项/.test(zg.seen) && /"客户":"甲客户有限公司"/.test(zg.seen) && /"吨":"30\.000"/.test(zg.seen), '自营账照旧：点按客户分组出分组表（客户列、吨数都在）');
  // 追问胶囊
  const outs = [{ tool: 'getOutbound', args: { from: d(5), to: d(0) }, result: { text: '发货 1 车', table: [{ 吨: '1' }], data: { rows: 1 } } }];
  const base = { INTENTS: require('../cloudfunctions/ai/assistant.js').INTENTS, qText: '集采分公司出库' };
  const f1 = FU.build({ role: 'boss' }, outs, Object.assign({}, base, { ledger: true })), f0 = FU.build({ role: 'boss' }, outs, base);
  ok(!f1.some(f => /按客户/.test(f.label || f.q || '')) && f0.some(f => /按客户/.test((f.label || '') + (f.q || ''))), '追问胶囊：寄存账不出「按客户看」，自营照旧出');
  console.log(bad ? '未通过 ' + bad : '全部通过');
  if (!process.env.D4870_CHILD) {
    const { execFileSync } = require('child_process');
    const MUTS = [
      ['assistant.js', "arrivals: 1, planProgress", "planProgress", 4, 'A1 撤：到货不在两单位白名单'],
      ['assistant.js', "arrivals: ['sales'] };", "};", 4, 'A1 撤：集采业务岗不放到货'],
      ['assistant.js', " && !data.ledgerUnit(me)) return { text: '无权限或不存在。'", ") return { text: '无权限或不存在。'", 2, 'A1 撤：两单位领导被到货闸挡'],
      ['tools239.js', "OU.isFullUnit(me.orgUnit) && topStaff === true && require('./ownerscope.js').allowed(me, u)) return { ok: true };", "OU.isFullUnit(me.orgUnit)) return { ok: true };", 1, '③ 撤：自营业务岗不在名单也能看别单位寄存账', ['自营业务 getOutbound 查 集采分公司：拒，不漏别家吨数']],
      ['tools239.js', "if (ledgerUnit && (u === '*' || u === WH.SELF)) return { ok: false };", "", 4, 'A1 撤：两单位问自营／全公司不拒'],
      ['tools239.js', "o.totalWeight === undefined || o.totalWeight === null ? (o.items", "false ? (o.items", 4, 'A1 撤：寄存账到货吨数算成 0'],
      ['tools239.js', "if (!r.unit && !u0 && lu) r.unit = lu;", "", 8, '问495 撤：不带 unit 的本单位人员又走自营路径'],
      ['tools2.js', "const ledgerAcct = !!sc.unitMode;", "const ledgerAcct = false;", 8, 'A2 撤：寄存账又出按客户']
    ];
    for (const m of MUTS) {
      const f = path.join(__dirname, '../cloudfunctions/ai/' + m[0]);
      if (fs.readFileSync(f, 'utf8').indexOf(m[1]) < 0) { ok(false, '反证锚点没找到：' + m[4]); continue; }
      let out = '';
      try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),orig=M._extensions['.js'],rd=fs.readFileSync;
        M._extensions['.js']=function(m,fn){ if(fn.endsWith(${JSON.stringify('cloudfunctions/ai/' + m[0])})){ let t=rd.call(fs,fn,'utf8'); t=t.split(${JSON.stringify(m[1])}).join(${JSON.stringify(m[2])}); return m._compile(t,fn); } return orig(m,fn); };
        process.env.D4870_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 250000, env: process.env })); } catch (e) { out = String(e.stdout || ''); }
      const red = (out.match(/^FAIL/gm) || []).length;
      if (m[5]) {
        // 问1081-26：闸③的反证按名字精确匹配——撤掉后变红的恰是这一条、不多不少（原写「≥2」与实测 1 条不符，且不认名字）
        const names = (out.match(/^FAIL (.*)$/gm) || []).map(x => x.replace(/^FAIL /, '').trim());
        ok(names.length === m[5].length && m[5].every(n => names.indexOf(n) >= 0), '反证 ' + m[4] + '：变红恰为 ' + JSON.stringify(m[5]) + '，实际 ' + JSON.stringify(names));
      } else ok(red >= m[3], '反证 ' + m[4] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
    }
    console.log(bad ? '未通过 ' + bad : '全部通过');
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
