// d507 · 2026-10-03 V1-1 A1 ③（审核定）：settle 清单对库存 stockBySpec
// ① 规格归一改走共享规格键（shared/speckey.js 镜像）：「Φ25×9米」与「Φ25×9000」并进同一个 品类|直径|定尺
// ② 读上限 20000 条，超了失败关闭：stockBySpec 抛 tooMany，lookupStock 回 ok:false，不给半截结存
// ③ 不扣占用：锁货计划、出单中计划都不影响结存（这是实物对账，锁着的货还在库里）
// ④ 作废、直发不进
// 期望全部纸笔手算，只用合成样本。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx-js-style');
const { load, S, as, stub } = require('./load');
const st = load('cloudfunctions/settle/index.js');
S.__env = 'cloud-test';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const near = (a, b) => Math.abs(Number(a) - b) < 1e-6;

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null;
  S.users = [{ _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', phoneVerified: true }];
  S.plans = []; S.oplogs = []; S.counters = [];
  S.orders = [
    { _id: 'o1', mode: 'in', items: [{ spec: 'Φ25×9000', weight: 5 }] },
    { _id: 'o2', mode: 'out', items: [{ spec: 'Φ25×9米', weight: 2 }] },
    { _id: 'o3', mode: 'in', items: [{ spec: 'Φ20×12000', weight: 10 }] },
    { _id: 'o4', mode: 'out', voided: true, items: [{ spec: 'Φ20×12000', weight: 4 }] },
    { _id: 'o5', mode: 'direct', items: [{ spec: 'Φ20×12000', weight: 3 }] },
    { _id: 'o6', mode: 'out', items: [{ spec: 'Ф20х12000mm', weight: 1.5 }] }
  ];
  // 锁货计划、出单中计划：不扣（实物对账）
  S.plans = [
    { _id: 'P1', status: 'locked', lockMode: true, rows: [{ spec: 'Φ20×12000', weight: 6 }] },
    { _id: 'P2', status: 'pending', issuing: true, rows: [{ spec: 'Φ25×9000', weight: 1 }] }
  ];
}
const FILES = {};
stub.downloadFile = async ({ fileID }) => { if (!FILES[fileID]) throw new Error('lab 云存储里没有 ' + fileID); return { fileContent: FILES[fileID] }; };
function sheet(rows) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'S');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
const lookup = async () => { as('o-s'); return st.main({ action: 'lookupStock', fileID: 'cloud://cloud-test.bucket/lookup/q.xlsx' }); };

(async () => {
  console.log('\n【d507】A1 ③ settle 清单对库存');
  FILES['cloud://cloud-test.bucket/lookup/q.xlsx'] = sheet([['规格', '吨'], ['Φ25×9000', 1], ['Φ20×12000', 1]]);

  console.log('\n① 米写法并桶 / 作废直发不进 / ③ 不扣占用');
  seed();
  const m = await st.__stockBySpec();
  const k25 = '螺纹钢|25|9000', k20 = '螺纹钢|20|12000';
  ok(m[k25] && near(m[k25].weight, 3), 'Φ25×9000 入 5、出 2（写成「×9米」）→ 3 吨（' + (m[k25] && m[k25].weight) + '）');
  ok(!Object.keys(m).some(k => /\|25\|0$/.test(k)), '没有定尺 0 的 Φ25 桶（' + Object.keys(m).join('、') + '）');
  ok(m[k20] && near(m[k20].weight, 8.5), 'Φ20×12000 入 10、出 1.5（Ф/х/mm 写法），作废 4、直发 3 不进，锁货 6 不扣 → 8.5（' + (m[k20] && m[k20].weight) + '）');
  ok(Object.keys(m).length === 2, '只两个桶（' + Object.keys(m).length + '）');

  console.log('\n② lookupStock 端到端');
  seed();
  let r = await lookup();
  const row = l => ((r && r.rows) || []).find(x => x.label && x.label.indexOf(l) >= 0) || {};
  ok(r && r.ok === true && r.total === 2 && r.hit === 2, '回 ok、两行都有货（' + JSON.stringify(r && { ok: r.ok, total: r.total, hit: r.hit, msg: r.msg }) + '）');
  ok(near(row('25').stock, 3) && near(row('20').stock, 8.5), 'Φ25 在库 3、Φ20 在库 8.5（' + row('25').stock + '、' + row('20').stock + '）');

  console.log('\n③ 读上限：失败关闭');
  seed();
  for (let i = 0; i < 20000; i++) S.orders.push({ _id: 'z' + String(i).padStart(6, '0'), mode: 'in', items: [{ spec: 'Φ12×9000', weight: 0.001 }] });
  // 现在 20006 条 > 20000
  let thrown = null;
  try { await st.__stockBySpec(); } catch (e) { thrown = e; }
  ok(thrown && thrown.tooMany === true, '20006 条：stockBySpec 抛 tooMany（' + (thrown ? thrown.message : '没抛') + '）');
  r = await lookup();
  ok(r && r.ok === false && !r.rows && /没读全/.test(r.msg || ''), 'lookupStock 回 ok:false、不带 rows（' + JSON.stringify(r) + '）');
  seed();
  for (let i = 0; i < 19994; i++) S.orders.push({ _id: 'z' + String(i).padStart(6, '0'), mode: 'in', items: [{ spec: 'Φ12×9000', weight: 0.001 }] });
  thrown = null; let m2 = null;
  try { m2 = await st.__stockBySpec(); } catch (e) { thrown = e; }
  ok(!thrown && m2 && near(m2['螺纹钢|12|9000'].weight, 19.994), '恰好 20000 条：不报、读全（Φ12 ' + (m2 && m2['螺纹钢|12|9000'] && m2['螺纹钢|12|9000'].weight.toFixed(3)) + '）');
  seed();
  for (let i = 0; i < 2500; i++) S.orders.push({ _id: 'z' + String(i).padStart(6, '0'), mode: 'out', items: [{ spec: 'Φ20×12000', weight: 0.001 }] });
  m2 = await st.__stockBySpec();
  ok(near(m2[k20].weight, 6), '跨三页（2506 条）游标翻页一条不漏：8.5 − 2.5 = 6（' + m2[k20].weight.toFixed(3) + '）');

  console.log('\n④ 反证');
  seed();
  S.orders.push({ _id: 'o7', mode: 'in', items: [{ spec: 'Φ25×9米', weight: 1 }] });
  const m3 = await st.__stockBySpec();
  ok(near(m3[k25].weight, 4), '再入 1 吨「×9米」→ 4（并桶是双向的）（' + m3[k25].weight + '）');

  console.log(bad ? ('\n❌ d507 失败 ' + bad + ' 项') : '\n✅ d507 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
