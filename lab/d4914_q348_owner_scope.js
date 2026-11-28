// -*- coding: utf-8 -*-
// 问348：AI 读寄存货（周报、库存、出库、到货、入库批次、帮提计划）只认这个人名单内的货主单位。
//  ①名单内只给名单内的单位；换单位、换说法、追问换家、一句点两家（含名单外那家）都拒，用固定拒语；
//  ②名单外的人问任何寄存单位都拒；③两类领导、运维照旧全看；④工具层 unitAllowed 同口径（直接传别家单位码也拒）。
//  反证：撤 ownerscope、撤 index 里的名单闸、撤 tools239 的名单条件，对应断言必须变红。
//  跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4914_q348_owner_scope.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const ROOTP = path.join(__dirname, '..');
const ai = load('cloudfunctions/ai/index.js', process.env.D4914_IDX ? { replace: [].concat(JSON.parse(process.env.D4914_IDX)) } : undefined);
const llm = require(path.join(ROOTP, 'cloudfunctions/ai/llm.js'));
const T239 = require(path.join(ROOTP, 'cloudfunctions/ai/tools239.js'));
const OS = require(path.join(ROOTP, 'cloudfunctions/ai/ownerscope.js'));
const core = require(path.join(ROOTP, 'cloudfunctions/ai/core.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', MY = '贸易分公司', TOP = '公司领导';
const A = 'Φ16×12000';
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const D = n => core.ymdAdd(TODAY, n);
llm._setModel(async p => { const msg = { role: 'assistant', content: '好的。' }; return { text: '好的。', messages: p.messages.concat([msg]), usage: { total_tokens: 40 } }; });
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '测' + id, role, orgUnit: unit, status: 'active', phoneVerified: true, company: '山晋国贸' }, extra || {});
const TB = U('top', 'boss', TOP), AD = U('ad', 'admin', TOP), MB = U('mb', 'boss', MY);
const Y1 = U('y1', 'sales', MY, { name: '杨晓锋', unitStockReadUnits: [JC] });          // 只授权集采
const Y2 = U('y2', 'sales', MY, { name: '杨晓峰', unitStockReadUnits: [JC, BU] });      // 两家都授权
const Y0 = U('y0', 'sales', MY, { name: '杨无权' });                                    // 名单内但没授权任何寄存单位
const pr = { price: 3100, amount: 155000, costPrice: 3100, costAmount: 155000 };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [TB, AD, MB, Y1, Y2, Y0];
  S.orders = [
    { _id: 'z-in', code: 'RK-Z', mode: 'in', date: D(-10), items: [{ spec: A, weight: 100, costPrice: 3000 }] },
    { _id: 'j-in', code: 'RK-J', mode: 'in', date: D(-5), stockOwner: JC, orgUnit: JC, items: [Object.assign({ spec: A, weight: 40 }, pr)] },
    { _id: 'b-in', code: 'RK-B', mode: 'in', date: D(-3), stockOwner: BU, orgUnit: BU, items: [{ spec: A, weight: 20, costPrice: 2800 }] }
  ];
  S.plans = []; S.prices = []; S.counters = []; S.ailogs = []; S.oplogs = []; S.aidaily = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, highUsers: ['u-y1', 'u-y2', 'u-y0'] }];
  S.ai_trade_config = [{ _id: 'CONFIG', responsibility: { companyDeciders: [] } }];
}
const ask = async (who, q, history) => { as(who._openid); return ai.main(Object.assign({ action: 'assistant', question: q }, history ? { history } : {})); };
const REF = T239.REFUSE;
const refused = r => !!(r && r.data && r.data.refused === true && r.data.text === REF);
const gave = r => !!(r && r.ok && r.data && !r.data.refused && r.data.intent === 'consignReport');
async function runAll() {
  const res = {}, k = (n, c, m) => { res[n] = { c, m }; };
  seed();
  // 纯函数
  k('名单.只授权集采', OS.allowed(Y1, JC) && !OS.allowed(Y1, BU), '只授权集采：集采可、本部不可');
  k('名单.两家都有', OS.allowed(Y2, JC) && OS.allowed(Y2, BU), '授权两家：都可');
  k('名单.没授权', !OS.allowed(Y0, JC) && OS.allowed(Y0, BU), '名单内但没授权：集采不可（问1025：贸易的业务经理看本部账，两账分开，集采永不给）');
  k('名单.领导运维全看', OS.allowed(TB, JC) && OS.allowed(TB, BU) && OS.allowed(AD, JC) && OS.allowed(AD, BU), '公司领导、运维全看');
  k('名单.贸易分公司领导全看', OS.allowed(MB, JC) && OS.allowed(MB, BU), '贸易分公司领导全看');
  // 工具层直传单位码
  k('工具.直传别家拒', T239.unitAllowed(Y1, BU, '', true).ok === false && T239.unitAllowed(Y1, JC, '', true).ok === true, '工具层：杨（只集采）直传本部码拒、集采码过');
  k('工具.没授权拒', T239.unitAllowed(Y0, JC, '', true).ok === false, '工具层：名单内但没授权，直传集采码也拒');
  k('工具.领导运维照旧', T239.unitAllowed(TB, BU, '', false).ok && T239.unitAllowed(AD, JC, '', false).ok, '工具层：领导、运维照旧');
  // 端到端
  for (const q of ['集采的周报', '集采库存多少']) { const r = await ask(Y1, q); k('端.授权的给.' + q, r.ok && r.data && !r.data.refused, '杨（集采）问「' + q + '」→ 给'); }
  for (const q of ['本部的周报', '本部库存多少', '物资贸易总部的库存', '帮我看看本部的出库', '本部还有多少货']) { const r = await ask(Y1, q); k('端.换单位拒.' + q, !refused(r), '杨（贸易业务经理）问「' + q + '」→ 放行（问1025：贸易看本部，本部账里只本人名下；集采见下面反证）'); }
  for (const q of ['集采的周报', '集采库存多少']) { for (const who of [Y0, Y1, Y2]) { const r = await ask(who, q); k('端.贸易永不给集采.' + who._id + '.' + q, refused(r), '贸易的业务经理（' + who._id + '）问「' + q + '」→ 固定拒（问1025 反证：集采永不给贸易）'); } }
  { const r = await ask(Y1, '那本部呢', [{ role: 'user', content: '集采库存多少' }, { role: 'assistant', content: '集采结存 40 吨。' }]); k('端.追问换家拒', !refused(r), '上一句集采、追问「那本部呢」→ 放行（问1025：贸易看本部）'); }
  for (const q of ['集采和本部一共多少吨', '三本账加起来多少', '全公司库存合计']) { const r = await ask(Y1, q); const j = JSON.stringify(r); if (process.env.DBG4914) console.log("DBG", q, j.slice(0, 600)); k('端.两家含名单外.' + q, refused(r), '杨（只集采）问「' + q + '」→ 不给本部的数'); }
  for (const q of ['集采的周报', '本部的周报']) { const r = await ask(Y0, q); k('端.没授权拒.' + q, /集采/.test(q) ? refused(r) : !refused(r), '名单内但没授权问「' + q + '」→ ' + (/集采/.test(q) ? '固定拒' : '放行（问1025：贸易看本部）')); }
  { const r = await ask(Y2, '本部的周报'); k('端.两家都授权给', gave(r), '杨（两家都授权）问「本部的周报」→ 给'); }
  for (const [nm, who] of [['公司领导', TB], ['运维', AD], ['贸易分公司领导', MB]]) { const r = await ask(who, '本部的周报'); k('端.全看.' + nm, gave(r), nm + '问「本部的周报」→ 照旧给'); }
  return res;
}
(async () => {
  if (process.env.D4914_CHILD) { const b = await runAll(); Object.keys(b).forEach(x => ok(b[x].c, x)); process.exitCode = bad ? 1 : 0; return; }
  console.log('\n【d4914】问348 AI 读寄存货只认名单内的货主单位');
  const base = await runAll();
  Object.keys(base).forEach(x => ok(base[x].c, x + '：' + base[x].m));
  const { execFileSync } = require('child_process');
  const MUTS = [
    ['ownerscope.js', 'function allowed(me, u) { return seesAll(me) || require(\'./bookgate.js\').homeCan(me, u) || granted(me).indexOf(String(u || \'\')) >= 0; }', 'function allowed(me, u) { return true; }', 6, '名单判定撤掉（全放）'],
    ['index.js', "!OS.allowed(me, x));", 'false);', 5, 'index 里的名单闸撤掉'],
    ['tools239.js', " && require('./ownerscope.js').allowed(me, u)) return { ok: true };", ') return { ok: true };', 2, '工具层名单条件撤掉']
  ];
  for (const m of MUTS) {
    const f = path.join(ROOTP, 'cloudfunctions/ai/' + m[0]);
    if (fs.readFileSync(f, 'utf8').indexOf(m[1]) < 0) { ok(false, '反证锚点没找到：' + m[4]); continue; }
    let out = '';
    const idx = m[0] === 'index.js';
    try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),orig=fs.readFileSync;
        const fnMatch=${JSON.stringify('cloudfunctions/ai/' + m[0])};
        M._extensions['.js']=function(mod,fn){ let t=orig.call(fs,fn,'utf8'); if(!${idx}&&fn.endsWith(fnMatch)) t=t.split(${JSON.stringify(m[1])}).join(${JSON.stringify(m[2])}); mod._compile(t,fn); };
        process.env.D4914_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000, env: Object.assign({}, process.env, idx ? { D4914_IDX: JSON.stringify([{ from: m[1], to: m[2] }]) } : {}) })); } catch (e) { out = String(e.stdout || ''); }
    const red = (out.match(/❌/g) || []).length;
    ok(red >= m[3], '反证 ' + m[4] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
  }
  console.log(bad ? '\n❌ d4914 有 ' + bad + ' 处不对' : '\n✅ d4914 全部通过');
  process.exitCode = bad ? 1 : 0;
})();
