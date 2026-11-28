// d2074 · 2026-10-16 AI 检查 B7：limit 不翻页的读取改成翻页读完。
//   coverPlans 代办人超 50 个；fillDraftPhone 历史计划超 300 张（目标车在最旧的一张）；myPlans 的 more 把代办计划算进去；
//   planDraft 给了超 20 行要明说。反证 D2074_REVERT=1
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2074_REVERT === '1';
if (REVERT) {
  const js = Module._extensions['.js'];
  const A = [[/ai\/data\.js$/, "const r = { data: await all('users', { 'away.cover': String(me._openid), status: 'active' }, null, true) };", "const r = await db().collection('users').where({ 'away.cover': String(me._openid), status: 'active' }).limit(50).get();"],
    [/ai\/assistant\.js$/, "try { r = { data: await data.all('plans', where, { trucks: true, truckNo: true, driver: true, driverPhone: true }, true) }; }", "try { r = await data.db().collection('plans').where(where).orderBy('createTime', 'desc').limit(300).get(); }"],
    [/ai\/assistant\.js$/, "(rowsGiven > 20 ?", "(false ?"]];
  Module._extensions['.js'] = function (mod, filename) {
    const hits = A.filter(x => x[0].test(filename)); if (!hits.length) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8');
    for (const [, f, t] of hits) { if (u.indexOf(f) < 0) { console.log('撤修锚点没找到：' + f); process.exit(3); } u = u.split(f).join(t); }
    mod._compile(u, filename);
  };
}
const { S } = require('./load');
const AI = path.join(__dirname, '../cloudfunctions/ai/');
const D = require(AI + 'data.js'), asst = require(AI + 'assistant.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const pad = n => String(n).padStart(5, '0');
async function main() {
  // 1) coverPlans：60 个业务经理都把活交给 me
  const me = { role: 'sales', _openid: 'me1', uid: 'me1' };
  S.users = [];
  for (let i = 0; i < 60; i++) S.users.push({ _id: 'u' + pad(i), _openid: 'ow' + i, role: 'sales', status: 'active', name: '甲' + i, away: { cover: 'me1', from: '2000-01-01', to: '2099-12-31' } });
  S.plans = [];
  for (let i = 0; i < 60; i++) S.plans.push({ _id: 'cp' + pad(i), salesOpenid: 'ow' + i, status: 'customer_submitted', planDate: today, totalWeight: 1, schemeCode: 'S' + i, rows: [] });
  const cov = await D.coverPlans(me, today);
  ok(cov.length === 60, '代办人 60 个，代办计划读到 ' + cov.length + '（要 60）');
  // 2) fillDraftPhone：350 张计划，目标车只在第一张
  S.plans = [];
  for (let i = 0; i < 350; i++) S.plans.push({ _id: 'fp' + pad(i), salesOpenid: 'me1', createTime: i, status: 'approved', truckNo: i === 0 ? '晋A12345' : '晋B' + pad(i), driver: i === 0 ? '张三' : '李四', driverPhone: i === 0 ? '13812345678' : '13900000000' });
  const a = await asst.answer(me, 'planDraft', { rows: [{ spec: 'Φ20×9000', pieces: 10 }], truckNo: '晋A12345', driver: '张三', driverPhone: '138****5678' }, today, {});
  console.log('  草稿电话=' + JSON.stringify(a.draft && a.draft.driverPhone));
  ok(a.draft && a.draft.driverPhone === '13812345678', '350 张历史计划里最旧一张的车也能代填电话');
  // 3) planDraft 超 20 行说明
  const rows = []; for (let i = 0; i < 25; i++) rows.push({ spec: 'Φ20×9000', pieces: 1 });
  const b = await asst.answer(me, 'planDraft', { rows }, today, {});
  ok(/25 行/.test(b.text) && /前 20 行/.test(b.text), '给 25 行：回答写明只放前 20 行（' + b.text + '）');
  const c = await asst.answer(me, 'planDraft', { rows: rows.slice(0, 5) }, today, {});
  ok(!/前 20 行/.test(c.text), '5 行不加这句');
  console.log(bad ? ('d2074 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2074 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
