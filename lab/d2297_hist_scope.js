// d2297 · 2026-10-17 隔离审查 A6：问 AI 历史会话按存入时的岗位、公司、单位隔开
// 正例：同一个 openid 降级、换公司、换单位后，旧会话列不出、打不开、删不掉、同号续写不接旧回合；身份不变照常
// 反证：撤掉 scope 判断（列、取、删、续写任一处），必须有断言变红
const fs = require('fs'), path = require('path');
const P = path.join(__dirname, '../cloudfunctions/ai/history.js');
const SRC = fs.readFileSync(P, 'utf8');
require('./load');
function load(src) {
  const Module = require('module'); const m = new Module(P, module); m.filename = P; m.paths = Module._nodeModulePaths(path.dirname(P)); m._compile(src, P); return m.exports;
}
function fake() {
  const rows = []; let id = 0;
  const match = (r, q) => Object.keys(q).every(k => r[k] === q[k]);
  const c = {
    rows,
    where: q => { let lim = 1e9; const api = { orderBy: () => api, limit: n => { lim = n; return api; }, get: async () => ({ data: rows.filter(r => match(r, q)).slice(0, lim).map(r => JSON.parse(JSON.stringify(r))) }) }; return api; },
    doc: _id => ({ update: async ({ data }) => { const r = rows.find(x => x._id === _id); Object.assign(r, data); }, remove: async () => { const i = rows.findIndex(x => x._id === _id); if (i >= 0) rows.splice(i, 1); } }),
    add: async ({ data }) => { rows.push(Object.assign({ _id: 'r' + (++id) }, data)); }
  };
  return c;
}
const d1 = { text: '本月毛利 12.345 万元' };
async function run(H) {
  let bad = 0; const ok = (c, m) => { if (!c) bad++; return { c, m }; }; const res = [];
  const boss = { _openid: 'o1', role: 'boss', orgUnit: '' }, sales = { _openid: 'o1', role: 'sales', orgUnit: '' };
  const unitA = { _openid: 'o2', role: 'boss', orgUnit: 'uA' }, unitB = { _openid: 'o2', role: 'boss', orgUnit: 'uB' };
  const gA = { _openid: 'o3', role: 'guest', _coKey: 'cA' }, gB = { _openid: 'o3', role: 'guest', _coKey: 'cB' };
  const c = fake();
  await H.save(c, boss, 'sidBoss001', '这个月毛利多少', d1);
  await H.save(c, unitA, 'sidUnit001', '本单位毛利', d1);
  await H.save(c, gA, 'sidGst0001', '我的计划', d1);
  res.push(ok((await H.list(c, boss)).length === 1 && !!(await H.get(c, boss, 'sidBoss001')), 'h1 身份不变：列得出、打得开'));
  res.push(ok((await H.list(c, sales)).length === 0, 'h2 降成业务经理：列不出旧会话'));
  res.push(ok((await H.get(c, sales, 'sidBoss001')) === null, 'h3 降成业务经理：拿 sid 打不开'));
  res.push(ok((await H.del(c, sales, 'sidBoss001')) === false, 'h4 降成业务经理：删不掉旧会话'));
  res.push(ok((await H.get(c, unitB, 'sidUnit001')) === null && (await H.list(c, unitB)).length === 0, 'h5 换单位：打不开、列不出'));
  res.push(ok((await H.get(c, gB, 'sidGst0001')) === null && (await H.list(c, gB)).length === 0, 'h6 客户换公司：打不开、列不出'));
  await H.save(c, sales, 'sidBoss001', '我的销售', { text: '本月销售 3.000 吨' });
  const g = await H.get(c, sales, 'sidBoss001');
  res.push(ok(!!g && g.turns.length === 1 && !/毛利/.test(JSON.stringify(g)), 'h7 新身份同号续写：不接旧身份的回合'));
  res.push(ok(c.rows.every(r => typeof r.scope === 'string' && r.scope.length === 24 && !/boss|uA|cA/.test(r.scope)), 'h8 存的是指纹，不存明文岗位以外的公司、单位'));
  return { bad, res };
}
const MUTS = {
  no_list: [' && x.scope === scopeOf(me)', ''],
  no_get: [" || x.scope !== scopeOf(me)) return null;", ") return null;"],
  no_del: [" || x.scope !== scopeOf(me)) return false;", ") return false;"],
  no_resume: ["if (cur && cur.scope !== scopeOf(me))", "if (false)"]
};
(async () => {
  console.log('\n【d2297】问 AI 历史会话按岗位、公司、单位隔开');
  const r = await run(load(SRC));
  r.res.forEach(x => console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m));
  let bad = r.bad;
  for (const k of Object.keys(MUTS)) {
    const [a, b] = MUTS[k];
    if (SRC.indexOf(a) < 0) { console.log('  ❌ 反证 ' + k + '：锚点没找到'); bad++; continue; }
    const m = await run(load(SRC.split(a).join(b)));
    console.log('  ' + (m.bad ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后' + (m.bad ? '变红' : '没变红'));
    if (!m.bad) bad++;
  }
  console.log(bad ? '\n❌ d2297 有 ' + bad + ' 处不过' : '\n✅ d2297 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
