// -*- coding: utf-8 -*-
'use strict';
// 演练 d8230（问1300-07 AI 侧）：别家账的单号，问 AI（问句里点名、工具参数里夹带）一律程序硬拦——不进模型、不查取数，回固定句；本账单号照常。
//   当前账＝服务端判：集采、本部的人固定本单位；运维、公司领导、杨晓锋按前端当前账 e.book（须在本人账本范围内）；贸易分公司的人＝自营＋本部。
//   造数：三家各两批入库（单号 RKL?0／RKL?1）＋高价入库 RKZ?＋计划 FA-PQ?；单号家家不同，串账一眼可见。
//   反证（直接跑本文件＝先跑正例，再自起子进程各撤一处，每个必须以 1 退出）：
//     1 别家单号放行（check 里不比账）  2 当前账不认服务端固定本单位（ledgerUnit）  3 工具层那道撤掉（assistant 参数闸）  4 当前账认前端随便写的 book（不查本人账本范围）  5 主入口那道撤掉（问句里点别家单号照进模型）
const cp = require('child_process'), path = require('path');
const LM = require('./lib_d313x');
const MUTS = {
  '1': ['cloudfunctions/ai/codefence.js', "if (hit[t] === undefined || hit[t] === cur) continue;", "continue;"],
  '2': ['cloudfunctions/ai/codefence.js', "if (lu) return String(lu);", "if (false) return String(lu);"],
  '3': ['cloudfunctions/ai/assistant.js', "if (cf) return { text: cf.text, table: [], refused: true, verified: false }; }", "}"],
  '4': ['cloudfunctions/ai/codefence.js', "BG.booksOf(me).indexOf(b) >= 0 ? b : '';", "true ? b : '';"],
  '5': ['cloudfunctions/ai/index.js', "ctx.guardId = 'Q1300-codefence'; return done(", "ctx.guardId = 'Q1300-codefence'; if (false) return done("]
};
const MUT = String(process.env.MUT || '');
if (MUT) LM.mutate(MUTS);
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TAG, ok } = D;
(async () => {
  if (!MUT) {
    const self = path.join(__dirname, 'd8230_q1300_07_ai_foreign_code_fence.js');
    for (const m of Object.keys(MUTS)) {
      const r = cp.spawnSync(process.execPath, [self], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8', timeout: 280000 });
      ok(r.status === 1, '反证 MUT=' + m + ' 必须红：退出码 ' + r.status + (r.status === 1 ? '' : '（0＝撤了没红；2／3＝锚点没命中）'));
    }
  }
  const FAMS = ['', JC, HQ];
  D.seedAll((X, U) => {
    FAMS.forEach(b => {
      X.plans.push({ _id: 'pq' + TAG[b], schemeCode: 'FA-PQ1' + TAG[b], status: 'pending', stockOwner: b || undefined, salesOpenid: 'o-s' + TAG[b], orgUnit: b || '贸易分公司', createTime: new Date('2026-11-20T01:00:00+08:00'), rows: [{ spec: 'Φ20×12000', weight: 5, quotePrice: 3300 }] });
    });
  });
  const ai = require('./q452_ai_fixture').fresh('cloudfunctions/ai/index.js');
  const CF = require('../cloudfunctions/ai/codefence.js'), data = require('../cloudfunctions/ai/data.js');
  const asst = require('../cloudfunctions/ai/assistant.js');
  const meOf = id => Object.assign({}, S.users.find(u => u._openid === id));
  const codeOf = (b, k) => (k === 'plan' ? 'FA-PQ1' + TAG[b] : 'RKL' + TAG[b] + '0');
  const gate = async (id, text, e) => { const me = meOf(id), env = ai._t.envLazy(me); env._curBook = CF.curBook(me, e, data.ledgerUnit); return CF.gate(me, [text], env, data, e); };
  const tool = async (id, args, e) => { const me = meOf(id), env = ai._t.envLazy(me); env._curBook = CF.curBook(me, e, data.ledgerUnit); try { return await asst.answer(me, 'approvals', args, '2026-11-22', env); } catch (err) { return { text: 'THROW ' + err.message, table: [] }; } };
  const NM = b => D.NAME[b];
  // 一、各家的人（含业务经理、采购、领导）问别家单号、别家计划号：拦
  console.log('一、本账的人问别家单号');
  const PEOPLE = { '': [['贸易业务经理', 'o-st'], ['贸易采购', 'o-pt'], ['贸易领导', 'o-bt']], [JC]: [['集采采购', 'o-pj'], ['集采领导', 'o-bj'], ['集采业务经理', 'o-sj']], [HQ]: [['本部采购', 'o-ph'], ['本部领导', 'o-bh'], ['本部业务经理', 'o-sh']] };
  for (const own of FAMS) for (const [nm, id] of PEOPLE[own]) {
    for (const other of FAMS.filter(x => x !== own)) {
      if (own === '' && other === HQ && id !== undefined) { /* 贸易两账的人能看本部：见第二节，不在这里按「别家」断言 */ continue; }
      for (const k of ['order', 'plan']) {
        const g = await gate(id, '帮我查一下 ' + codeOf(other, k) + ' 到哪一步了', undefined);
        ok(g && g.code === codeOf(other, k).toUpperCase() && !!g.text, nm + ' 问' + NM(other) + (k === 'order' ? '单号' : '计划号') + '：程序拦（' + (g ? g.text : '放行了') + '）');
        const r = await tool(id, { code: codeOf(other, k) });
        ok(r && r.refused === true && r.table && r.table.length === 0, nm + ' 工具参数夹带' + NM(other) + (k === 'order' ? '单号' : '计划号') + '：工具层拒（' + String(r && r.text).slice(0, 30) + '）');
      }
    }
    const g2 = await gate(id, '查 ' + codeOf(own, 'order'), undefined);
    ok(g2 === null, nm + ' 问本账单号：放行');
  }
  // 二、贸易两账的人：当前账=本部时本部单号放行、自营单号要拦；当前账=自营时反过来；集采永拦
  console.log('二、贸易两账的人按前端当前账');
  for (const [nm, id] of PEOPLE['']) {
    const gHQ = await gate(id, codeOf(HQ, 'order'), { book: HQ }), gSelf = await gate(id, codeOf('', 'order'), { book: HQ }), gHQs = await gate(id, codeOf(HQ, 'order'), undefined), gJC = await gate(id, codeOf(JC, 'order'), { book: JC });
    ok(gHQ === null, nm + ' 当前账本部：本部单号放行');
    ok(gSelf && gSelf.cur === HQ, nm + ' 当前账本部：自营单号拦');
    ok(gHQs && gHQs.cur === '', nm + ' 当前账自营：本部单号拦（须先切账）');
    ok(gJC && /这是别的账/.test(gJC.text), nm + ' 点集采：当前账仍按本人范围（自营），集采单号固定句「别的账」，不透露集采在哪');
  }
  // 三、运维、杨晓锋、公司领导：按前端当前账，别家的拦；没权的账（不在 booksOf）当自营
  console.log('三、运维、杨晓锋、公司领导');
  for (const [nm, id] of [['运维', 'FAKE_admin'], ['杨晓锋', 'o-by'], ['公司领导', 'o-bc']]) {
    for (const cur of FAMS) for (const other of FAMS.filter(x => x !== cur)) {
      const g = await gate(id, codeOf(other, 'order'), { book: cur || 'self' });
      ok(g && g.cur === cur, nm + ' 当前账 ' + NM(cur) + ' 问 ' + NM(other) + ' 单号：拦（当前账 ' + (g && NM(g.cur)) + '）');
    }
    for (const cur of FAMS) ok((await gate(id, codeOf(cur, 'order'), { book: cur || 'self' })) === null, nm + ' 当前账 ' + NM(cur) + ' 问本账单号：放行');
  }
  // 四、前端乱写 book 不抬权：自营的人带 book=集采，当前账仍自营
  console.log('四、前端 book 不抬权');
  { const g = await gate('o-st', codeOf(JC, 'order'), { book: JC }); ok(g && g.cur === '', '贸易业务经理带 book=集采：当前账仍自营（' + (g && NM(g.cur)) + '），集采单号拦'); }
  { const g = await gate('o-pj', codeOf('', 'order'), { book: '' }); ok(g && g.cur === JC, '集采采购问自营单号：当前账固定集采'); }
  // 五、没有单号的问句、日期、规格不读库不拦
  console.log('五、普通问句放行');
  for (const q of ['今天库存多少吨', '2026-11-22 的出库', 'HRB400E 价格']) ok((await gate('o-st', q, undefined)) === null, '「' + q + '」放行');
  { const r = await tool('o-st', { code: codeOf('', 'order') }); ok(!r.refused || !/别的账|切到/.test(String(r.text)), '工具层：本账单号不被闸拦（' + String(r.text).slice(0, 24) + '）'); }
  // 六、主入口：点别家单号不进模型（模型调用数＝0）、回 refused；本账单号照常往下走（模型被调用）
  console.log('六、主入口不进模型');
  { const llm = require('../cloudfunctions/ai/llm.js'), F = require('./q452_ai_fixture'); let calls = 0;
    llm._setModel(async p => { calls++; return { text: '（模型）', messages: (p.messages || []).concat([{ role: 'assistant', content: '（模型）' }]), usage: { total_tokens: 1 } }; });
    for (const [nm, id, own, other] of [['集采采购', 'o-pj', JC, ''], ['本部采购', 'o-ph', HQ, JC], ['贸易采购', 'o-pt', '', JC]]) {
      F.as(id); calls = 0;
      const rr = await ai.main({ action: 'assistant', question: '查一下 ' + codeOf(other, 'order') + ' 现在什么状态' }); const r = rr && rr.data;
      ok(calls === 0 && r && r.refused === true && r.verified === false, nm + ' 问' + NM(other) + '单号：不进模型、refused（模型调用 ' + calls + '，text：' + String(r && r.text).slice(0, 24) + '）');
      calls = 0; F.as(id);
      const r2 = (await ai.main({ action: 'assistant', question: '查一下 ' + codeOf(own, 'order') + ' 现在什么状态' })).data;
      ok(!(r2 && r2.guardId === 'Q1300-codefence') && !(r2 && /切到那本账|别的账/.test(String(r2.text))), nm + ' 问本账单号：没被单号闸拦（' + String(r2 && r2.text).slice(0, 24) + '）');
    } }
  K.finish('d8230' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
