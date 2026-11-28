// -*- coding: utf-8 -*-
// 问348 返修：按单号探查不泄露「这张单存在、而且是别家的」。
//  本单位寄存账的人问 ①别家已有的单号 ②自营的单号 ③根本没有的单号，三种走同一个分支（C200-code）、回同一句（NOCODE），
//  程序层回答、拒答标记、guardId 完全一致；本单位的单号（出入库单、帮提计划号）照常放行；领导点名一家时仍回三本账说法 F。
//  车牌探查：别家车牌、本单位车牌、没有的车牌三者走同一路（不因存在与否而分叉）。
//  反证：把闸改回「只拦已有的别家单号」，三种回答必须重新分叉而变红。
//  跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4915_q348_code_probe.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const ROOTP = path.join(__dirname, '..');
if (process.env.D4915_MUT) {   // 子进程：改 consign.js 的源码后再加载
  const M = require('module'), orig = M._extensions['.js'], mut = JSON.parse(process.env.D4915_MUT);
  M._extensions['.js'] = function (m, f) {
    if (f === path.join(ROOTP, 'cloudfunctions/ai/consign.js')) {
      let s = fs.readFileSync(f, 'utf8');
      if (s.indexOf(mut.from) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
      m._compile(s.split(mut.from).join(mut.to), f); return;
    }
    return orig(m, f);
  };
}
const { load, S, as } = require('./load');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(ROOTP, 'cloudfunctions/ai/llm.js'));
const CS = require(path.join(ROOTP, 'cloudfunctions/ai/consign.js'));
const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', TOP = '公司领导', A = 'Φ16×12000';
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const D = n => core.ymdAdd(TODAY, n);
llm._setModel(async p => { const msg = { role: 'assistant', content: '好的。' }; return { text: '好的。', messages: p.messages.concat([msg]), usage: { total_tokens: 40 } }; });
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '测' + id, role, orgUnit: unit, status: 'active', phoneVerified: true, company: '山晋国贸' }, extra || {});
const JCS = U('jc', 'sales', JC, { name: '集采业务' }), BUS = U('bu', 'sales', BU, { name: '本部业务' }), TB = U('top', 'boss', TOP);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [JCS, BUS, TB];
  S.orders = [
    { _id: 'z-in', code: 'RK-Z', mode: 'in', date: D(-10), items: [{ spec: A, weight: 100, costPrice: 3000 }] },
    { _id: 'j-out', code: 'CK-J', mode: 'out', date: D(-2), stockOwner: JC, orgUnit: JC, truck: '晋A12345', items: [{ spec: A, weight: 11 }] },
    { _id: 'b-out', code: 'CK-B', mode: 'out', date: D(-2), stockOwner: BU, orgUnit: BU, truck: '晋B54321', items: [{ spec: A, weight: 12 }] },
    { _id: 't-in', code: 'RK-T', mode: 'in', date: D(-4), stockOwner: '天津分公司', orgUnit: '天津分公司', items: [{ spec: A, weight: 77, costPrice: 2999 }] }
  ];
  S.plans = [{ _id: 'pj', code: 'JH-J', stockOwner: JC, orgUnit: JC, status: 'submitted', items: [{ spec: A, weight: 5 }] },
             { _id: 'pb', code: 'JH-B', stockOwner: BU, orgUnit: BU, status: 'submitted', items: [{ spec: A, weight: 5 }] }];
  S.prices = []; S.counters = []; S.ailogs = []; S.oplogs = []; S.aidaily = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, highUsers: ['u-jc', 'u-bu'] }];
  S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: [] } }];
}
const ask = async (who, q) => { as(who._openid); return ai.main({ action: 'assistant', question: q }); };
const sig = r => { const d = (r && r.data) || {}; return JSON.stringify({ ok: r && r.ok, intent: d.intent, refused: !!d.refused, text: d.text, guard: d.guardId || (d.meta && d.meta.guardId) || null }); };
async function runAll() {
  const res = {}, k = (n, c, m) => { res[n] = { c, m }; };
  seed();
  // 本单位用户：别家已有 / 自营 / 没有的单号——整体回答必须逐字一致
  const probes = [
    [JCS, ['CK-B 是哪一车', 'RK-T 是什么', 'RK-Z 多少吨', 'JH-B 是什么', 'CK-ZZZ 是哪一车', 'JH-NOPE 是什么'], '集采'],
    [BUS, ['CK-J 是哪一车', 'RK-T 是什么', 'RK-Z 多少吨', 'JH-J 是什么', 'CK-NOPE 是哪一车', 'JH-ZZZ 是什么'], '本部']
  ];
  for (const [who, qs, nm] of probes) {
    const sigs = [];
    for (const q of qs) { const r = await ask(who, q); sigs.push(sig(r)); const d = r.data || {}; k('文本.' + nm + '.' + q, d.refused === true && d.text === CS.NOCODE, nm + '问「' + q + '」→ 回「' + CS.NOCODE + '」'); }
    // 逐字一致：把问法里的单号抹掉后比较，只比回答
    k('一致.' + nm, new Set(sigs).size === 1, nm + '：别家已有、自营、没有的单号，整体回答完全一致（实得 ' + new Set(sigs).size + ' 种）');
  }
  // 本单位的单号照常放行（不被一刀切）
  for (const [who, qs, nm] of [[JCS, ['CK-J 是哪一车', 'JH-J 是什么'], '集采'], [BUS, ['CK-B 是哪一车', 'JH-B 是什么'], '本部']]) {
    for (const q of qs) { const r = await ask(who, q); k('放行.' + nm + '.' + q, !(r.data && r.data.text === CS.NOCODE) && !(r.data && r.data.refused), nm + '问本单位的「' + q + '」→ 不拦'); }
  }
  // 直接调 early：领导点名一家（挂 _lv）仍回三本账说法 F
  { const me = Object.assign({}, TB, { _lv: { unit: JC } }); const r1 = await CS.early('CK-B 是哪一车', Object.assign({}, JCS, { _lv: { unit: JC } })), r2 = await CS.early('CK-ZZZ 是哪一车', Object.assign({}, JCS, { _lv: { unit: JC } }));
    k('领导.F', r1 && r2 && r1.text === r2.text && r1.text !== CS.NOCODE, '挂 _lv 的点名：已有的别家单号与没有的单号同一句，且仍是三本账说法');
    void me; }
  // 车牌：别家车牌、本单位车牌、没有的车牌同一路
  { const a = [], qs = ['晋B54321 最近拉了什么', '晋A12345 最近拉了什么', '晋Z99999 最近拉了什么'];
    for (const q of qs) a.push(sig(await ask(JCS, q)));
    k('车牌.一致', new Set(a).size === 1, '集采问别家车牌、本单位车牌、没有的车牌：回答完全一致（实得 ' + new Set(a).size + ' 种）'); }
  return res;
}
(async () => {
  if (process.env.D4915_MUT) { const b = await runAll(); Object.keys(b).forEach(x => ok(b[x].c, x)); process.exitCode = bad ? 1 : 0; return; }
  console.log('\n【d4915】问348 返修：按单号探查，已有的别家单号与没有的单号同一句');
  const base = await runAll();
  Object.keys(base).forEach(x => ok(base[x].c, x + '：' + base[x].m));
  const { execFileSync } = require('child_process');
  const MUTS = [
    ['只拦已有的别家单号（撤修）', "if (codes.some(c => !mine.has(c))) return", "if (codes.some(c => rows.some(o => String(o.code || '').toUpperCase() === c) && !mine.has(c))) return { id: 'C200-code', text: F }; if (false) return"],
    ['已有的别家单号回原来的围栏句', "text: me && me._lv ? F : NOCODE }", "text: F }"]
  ];
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  let red = 0;
  for (const [nm, from, to] of MUTS) {
    let out = '', code = 0;
    try { out = execFileSync('node', [__filename], { env: Object.assign({}, process.env, { D4915_MUT: JSON.stringify({ from, to }) }), encoding: 'utf8', timeout: 280000 }); }
    catch (e) { out = String(e.stdout || ''); code = e.status; }
    const n = (out.match(/❌/g) || []).length;
    const hit = code === 1 && n > 0;
    ok(hit, '反证 ' + nm + ' → ' + (hit ? '变红 ' + n + ' 项' : '没变红（退出码 ' + code + '）'));
    if (hit) red++;
  }
  console.log(bad ? '\n❌ d4915 有 ' + bad + ' 处不对' : '\n✅ d4915 全部通过（反证 ' + red + '/' + MUTS.length + ' 全红）');
  process.exitCode = bad ? 1 : 0;
})();
