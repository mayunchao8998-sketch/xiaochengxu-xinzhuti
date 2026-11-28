// d2122 · A21：运维看预付额度全放开（用户 10-11 原令）——aitrade 投影对 admin 可见 availableFen；AI 日报运维版照常带预付额度；其余岗位仍隐藏
const fs = require('fs'), path = require('path');
const { load } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const an = { type: 'CASH_REVIEW', priorityClass: 'ordinary', facts: { trigger: { availableFen: 95500000, limitFen: 100000000, usedFen: 4500000, candidates: 1 }, missing: [] }, scenarios: [] };
const hasCash = o => !!o && o.facts.some(x => x.field === 'availableFen' && x.value === 95500000);
const actors = { 运维: { role: 'admin', scopeKey: 'role:admin' }, 公司领导: { role: 'boss', scopeKey: 'role:boss' },
  单位领导: { role: 'boss', scopeKey: 'unit:华东分公司', orgUnit: '华东分公司' }, 业务经理: { role: 'sales', scopeKey: 'user:s1' },
  客户: { role: 'guest', scopeKey: 'co:co-a', companyKey: 'co-a' }, 库管: { role: 'keeper', scopeKey: 'user:k1' }, 物采: { role: 'purchase', scopeKey: 'user:p1' } };
const VIEW = 'cloudfunctions/aitrade/view.js';
const check = V => {
  const r = {};
  Object.keys(actors).forEach(k => { r[k] = hasCash(V.projectForActor(actors[k], an)); });
  return r;
};
function suite(V, log) {
  const r = check(V), o = (c, m) => { if (log) ok(c, m); else if (!c) suite.fails++; };
  o(r.运维 === true, '1 运维看得到可用现金');
  o(r.公司领导 === true, '2 公司领导仍看得到');
  ['单位领导', '业务经理', '客户', '库管', '物采'].forEach((k, i) => o(r[k] === false, (3 + i) + ' ' + k + ' 仍看不到可用现金'));
  const adm = V.projectForActor(actors.运维, an);
  o(!!adm && adm.facts.every(f => f.field === 'availableFen'), '8 运维只多出额度这一项，别的经营字段不给（' + (adm && adm.facts.map(f => f.field)) + '）');
  const sf = V.projectForActor(actors.运维, { type: 'SYSTEM_FAILURE', facts: { trigger: { source: 'x', code: 'y' }, missing: [] }, scenarios: [] });
  o(!!sf && sf.facts.some(f => f.field === 'code'), '9 运维的故障技术键照旧');
}
suite.fails = 0;
suite(load(VIEW), true);
// 日报：noFund 运维那份带预付额度
const idx = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
const m = idx.match(/const noFund = (o => [^\n]*);/);
const nf = m ? eval('(' + m[1] + ')') : null;
ok(!!nf && (() => { const x = nf({ 预付额度: { a: 1 }, 资金: { b: 2 }, 日期: 'd' }); return x.预付额度 && x.资金 && x.日期 === 'd'; })(), '10 AI 日报运维版输入照常带预付额度、资金');
// 反证
const rv = (name, replace) => { suite.fails = 0; const V2 = load(VIEW, { replace }); suite(V2, false); ok(suite.fails > 0, '反证 ' + name + '：变红 ' + suite.fails + ' 条'); };
rv('运维不放开', [{ from: "ADMIN_FUND.indexOf(k) >= 0 && k in tf", to: "false" }]);
['sales', 'unit', 'purchase', 'keeper'].forEach(r => rv('现金字段误放开给 ' + r, [{ from: "availableFen: ['可用现金', 'fen', ['boss']]", to: "availableFen: ['可用现金', 'fen', ['boss', '" + r + "']]" }]));
// 客户：viewRole 对 guest 走专门分支，误放开须从 G 表给——用把 guest 分支改走业务分支来模拟
rv('客户误走业务分支', [{ from: "} else if (vr === 'guest') {", to: "} else if (false) {" }, { from: "if (!vr || vr === 'guest' && analysis.type !== 'CUSTOMER_PLAN_HELP') return null;", to: "if (!vr) return null;" }, { from: "['boss', 'unit', 'sales', 'purchase']],\n  availableFen", to: "X" }].slice(0, 2).concat([{ from: "availableFen: ['可用现金', 'fen', ['boss']]", to: "availableFen: ['可用现金', 'fen', ['boss', 'guest']]" }]));
const t = idx.replace(/const noFund = o => Object.assign\(\{\}, o\);/, 'const noFund = o => { const x = Object.assign({}, o); delete x.预付额度; delete x.资金; return x; };');
const m2 = t.match(/const noFund = (o => [^\n]*);/), nf2 = eval('(' + m2[1] + ')');
ok(t !== idx && !(nf2({ 预付额度: 1, 资金: 2 }).预付额度), '反证 日报运维版删额度恢复后：第 10 条会红');
console.log(bad ? '\n❌ d2122 有 ' + bad + ' 处不对' : '\n✅ d2122 全部通过');
process.exit(bad ? 1 : 0);
