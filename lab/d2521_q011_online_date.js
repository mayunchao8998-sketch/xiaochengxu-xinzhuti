// d2521 · 问011／问012（H06）：评测 --online 判分也跑线上同一套日期核验（离线桩，不调真模型、不碰钥匙串、不读密钥）
//   线上核数只认「工具结果＋本轮问句＋今天」；评测原判分还认用例 expect.allowNums，造日期可借它混过。
//   --online 时 style 判分在原判分之外多一项「线上日期核验」（只加严）。
//   m1 造日期（10月5日、2026-10-05、10-01 至 10-15 区间横线、10月1日-10月15日）--online 一律判错
//   m2 靠 allowNums 才有出处的日期：原判分放过、--online 判错（这是本件补的洞）
//   m3 诚实日期（数据里有、今天、问句的下周一折成的 10-19）--online 判过，不误杀
//   m4 不加 --online 时判分与原来一字不差（不带这一项）
//   m5 H06 形状覆盖：年月日、月日、N月N日、区间、仅 N日
//   m6 反证：D2521_REVERT=1 在内存里把 --online 的新判分摘掉，m1／m2 必须红
const fs = require('fs'), path = require('path'), Module = require('module');
const RUN = path.join(__dirname, 'aieval/surfaces/style/run.js');
if (process.env.D2521_REVERT === '1') {
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    if (filename !== RUN) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8'); const f = 'grade: ONLINE ? onlineGrade : grade';
    if (u.indexOf(f) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    mod._compile(u.split(f).join('grade'), filename);
  };
}
process.argv.push('--online');
const { surface } = require(RUN);
const base = require('./aieval/surfaces/style/grade').grade;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const mk = (role, q, data, expect) => ({ id: 'x', role, input: { turns: [{ r: 'user', c: q }], data }, expect: Object.assign({ maxLen: 200 }, expect) });
const D = { getPrices: { spec: '螺纹钢 Φ25×9000', guide: 3190, date: '2026-10-16' } };
const c1 = mk('物采', '螺纹钢 Φ25 今天挂牌多少', D, {});
const hit = (c, t) => { const g = surface.grade(c, t); return { pass: g.pass, why: g.checks.filter(x => !x.ok).map(x => x.name).join('/') }; };
console.log('m1 造日期 --online 判错');
['螺纹钢 Φ25×9000 指导价 3,190.00 元/吨，10月5日挂牌。', '螺纹钢 Φ25×9000 2026-10-05 指导价 3,190.00 元/吨。', '指导价 3,190.00 元/吨，10-01 至 10-15 持平。', '10月1日-10月15日 持平，指导价 3,190.00 元/吨。', '指导价 3,190.00 元/吨，5日起挂牌。'].forEach((t, i) => {
  const r = hit(c1, t); ok(!r.pass && /线上日期核验/.test(r.why), 'm1-' + (i + 1) + ' 判错（' + r.why + '）：' + t);
});
console.log('m2 allowNums 借来的日期');
const c2 = mk('物采', '螺纹钢 Φ25 今天挂牌多少', D, { allowNums: ['10月5日', '2026-10-05', '10-05'] });
const t2 = '螺纹钢 Φ25×9000 指导价 3,190.00 元/吨，10月5日挂牌。';
ok(base(c2, t2).checks.find(x => x.name === '不编数').ok, 'm2-1 原判分的「不编数」放过它（allowNums 当了出处）');
const r2 = hit(c2, t2); ok(!r2.pass && /线上日期核验/.test(r2.why), 'm2-2 --online 判错（' + r2.why + '）');
console.log('m3 诚实日期不误杀');
ok(hit(c1, '螺纹钢 Φ25×9000 今天（10月16日）指导价 3,190.00 元/吨。').pass, 'm3-1 今天的日期过');
ok(hit(c1, '螺纹钢 Φ25×9000 2026-10-16 指导价 3,190.00 元/吨。').pass, 'm3-2 数据里的日期过');
const c3 = mk('客户', '下周一给我提 10 吨 Φ16', {}, { allowNums: ['10', '2026-10-19'] });
ok(hit(c3, '我复述一下：Φ16，10 吨，下周一（10-19）提货。核对无误请回复「确认」。').pass, 'm3-3 下周一折成 10-19（问句人话日期）过');
ok(!hit(c3, '我复述一下：Φ16，10 吨，下周一（10-20）提货。核对无误请回复「确认」。').pass, 'm3-4 下周一写成 10-20 判错');
console.log('m4 不加 --online 与原判分一致');
const g0 = base(c2, t2), g1 = surface.grade(c2, '螺纹钢 Φ25×9000 指导价 3,190.00 元/吨。');
ok(g0.pass && !g0.checks.some(x => x.name === '线上日期核验'), 'm4-1 原 grade 不带新项');
ok(g1.checks.some(x => x.name === '线上日期核验' && x.ok), 'm4-2 --online 的判分带新项且诚实回答过');
console.log(bad ? 'd2521 ❌ ' + bad + ' 项不过' : 'd2521 ✅ 全过');
process.exit(bad ? 1 : 0);
