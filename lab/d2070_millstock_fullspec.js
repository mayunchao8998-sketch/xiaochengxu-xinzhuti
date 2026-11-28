// d2070 · 2026-10-16 AI 检查 H01/H02：厂库存按完整规格键（直径、长度、品类）匹配。
//   修前：只比直径数字，Φ20×12米 也算进 Φ20×9000；盘螺Φ8 和 高线Φ8 混；认不出规格时等于不过滤，把全厂当「这一档」
//   m1 Φ20×9000 只算 9 米那行；m2 盘螺Φ8 与 高线Φ8 分开；m3 带牌号 HRB400E 20*9 能认；
//   m4 认不出明说、不出全厂合计；只给直径有歧义时带回问题；m5 没有这一档明说；m6 反证 D2070_REVERT=1
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2070_REVERT === '1';
const ANCHORS = [["const rows = want ? m.rows.filter(r => rowSpec(r) === want) : m.rows;", "const rows = m.rows.filter(r => !want || Number((String(r.name || '').match(/(\\d+)/) || [])[1] || 0) === Number((want.match(/(\\d+)/) || [])[1] || 0));"]];
if (REVERT) {
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    if (!/cloudfunctions\/ai\/tools2\.js$/.test(filename)) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8');
    for (const [f, t] of ANCHORS) { if (u.indexOf(f) < 0) { console.log('撤修锚点没找到：' + f); process.exit(3); } u = u.split(f).join(t); }
    mod._compile(u, filename);
  };
}
const { S } = require('./load');
const T = require(path.join(__dirname, '../cloudfunctions/ai/tools2.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
S.millstock = [{ _id: 'LATEST', asOf: '2026-10-15', rows: [
  { cat: '螺纹钢', name: 'Φ20×9米', multi: false, stock: 100 },
  { cat: '螺纹钢', name: 'Φ20×12米', multi: false, stock: 40 },
  { cat: '盘螺', name: '盘螺Φ8', multi: false, stock: 7 },
  { cat: '高线', name: '高线Φ8', multi: false, stock: 3 }] }];
const boss = { role: 'boss' };
async function main() {
  const q = a => T.ANSWER.millStock(boss, a);
  let r = await q({ spec: 'Φ20×9000' }); console.log('  ' + r.text);
  ok(r.data && r.data.tons === 100 && r.table.length === 1, 'Φ20×9000 只算 9 米那行 100 吨');
  r = await q({ spec: '盘螺Φ8' }); ok(r.data && r.data.tons === 7, '盘螺Φ8 只 7 吨，不混高线');
  r = await q({ spec: '高线Φ8' }); ok(r.data && r.data.tons === 3, '高线Φ8 只 3 吨');
  r = await q({ spec: 'HRB400E 20*9' }); console.log('  ' + r.text); ok(r.data && r.data.tons === 100, '带牌号 HRB400E 20*9 认作 Φ20×9000');
  r = await q({ spec: '乱七八糟' }); console.log('  ' + r.text);
  ok(/认不出规格/.test(r.text) && !(r.data && r.data.tons), '认不出明说，不出全厂合计');
  r = await q({ spec: 'Φ20' }); console.log('  ' + r.text); ok(/9000.*12000/.test(r.text) && !(r.data && r.data.tons), '只给直径有歧义：带回问题、不出吨数');
  r = await q({ spec: 'Φ25×9000' }); console.log('  ' + r.text); ok(/没有 Φ25×9000 这一档/.test(r.text), '没有这一档明说');
  r = await q({}); ok(r.data && r.data.tons === 150, '不带规格合计 150 吨');
  console.log(bad ? ('d2070 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2070 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
