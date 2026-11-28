// d1462 · E8（上线总清单 十三「钱账口径」：定:20 全库已锁和可售、定:48 客户存货照片鉴权、定:49 最近用车、定:53 _other 车牌行、定:116 涨跌 A）
//   出处：docs/任务书/整体任务书-定稿-20261003.md 行 20（③）、行 48（甲二 4）、行 49（甲二 5）、行 53（_other 车牌行）、行 116（第 20 条选 A）；
//   待用户定-擅自推后与增减-20261004.md §八-17（_other 只去车牌的保守做法）
//   这些口径已有正向演练（d518 d232 d283 d960 d961 d263 d104 d186 d266b），但除 d518 外没有一份带反证。本份补反证：
//   对每条口径在内存里把云函数改坏一处（只改读入的文本，不写盘），原演练必须转红；原样跑必须绿。
//   修前红：不适用（口径早已落地）；撤修红：即下面各变异体（改坏＝撤掉该口径的实现）
// 跑法：node lab/d1462_e8_fixed_decisions_mutation.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1462_MUT ? JSON.parse(process.env.D1462_MUT) : null;
if (MUT) {   // 预加载模式：node -r 本文件 目标演练
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { process.stderr.write('D1462 反证锚点没找到：' + MUT.from + '\n'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
  return;
}
if (require.main !== module) return;
const API = 'cloudfunctions/api/index.js', AID = 'cloudfunctions/ai/data.js';
const MUTANTS = [
  ['定:48 M1 客户下发多带单据照片', 'd232_c9_c10_c11.js', API, 'photos: { head: fids(wb.head), tail: fids(wb.tail) },', 'photos: { head: fids(wb.head), tail: fids(wb.tail), bill: fids(wb.bill) },'],
  ['定:48 M2 客户下发多带章面照片', 'd232_c9_c10_c11.js', API, 'photos: { head: fids(wb.head), tail: fids(wb.tail) },', 'photos: { head: fids(wb.head), tail: fids(wb.tail), stamp: fids(wb.stamp) },'],
  ['定:48 M3 历史材料带上传人', 'd283_f7_retake.js', API, "current: !!(b && b === curWxBill(j.wenxiBills)) }; }).reverse(),", "current: !!(b && b === curWxBill(j.wenxiBills)), by: String((b && b.by) || '') }; }).reverse(),"],
  ['定:53 M4 _other 单带回车牌', 'd961_other_no_truck.js', API, 'return { _id: o._id, _other: true, mode: o.mode,', 'return { truck: o.truck, _id: o._id, _other: true, mode: o.mode,'],
  ['定:49 M5 提醒不核本人能否看到那张单', 'd960_a28_plate_scope.js', API, "&& plateKey(x.truck) === k && (new Date(x.createTime || 0).getTime() || 0) <= t0 && csInternalDocOk(me, x); })", "&& plateKey(x.truck) === k && (new Date(x.createTime || 0).getTime() || 0) <= t0; })"],
  ['定:49 M6 提醒露别家公司名', 'd263_c11_plate.js', API, "return ['这辆车上一单', String(prev.code || ''),", "return ['这辆车上一单', String(prev.company || ''), String(prev.code || ''),"],
  ['定:116 M7 客户涨跌表下发绝对价 mill', 'd104_guest_noprice.js', AID, 'return { spec: x.spec, chg: m.chg, dir: m.dir }; });', 'return { spec: x.spec, mill: m.mill, chg: m.chg, dir: m.dir }; });'],
];
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = (drill, env) => cp.spawnSync(process.execPath, ['-r', __filename, path.join(__dirname, drill)], { env: Object.assign({}, process.env, env || {}), encoding: 'utf8', timeout: 180000 });
console.log('\n【d1462】定:20／48／49／53／116 反证');
const drills = Array.from(new Set(MUTANTS.map(m => m[1])));
drills.forEach(d => { const r = run(d); ok(r.status === 0, '原样：' + d + ' 绿'); });
MUTANTS.forEach(([name, drill, file, from, to]) => {
  const r = run(drill, { D1462_MUT: JSON.stringify({ file, from, to }) });
  ok(r.status !== 0 && r.status !== 3, name + ' → ' + drill + ' 转红（退出码 ' + r.status + (r.status === 3 ? '，锚点没找到' : '') + '）');
});
{ const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'd518_locked_global_for_unit.js')], { encoding: 'utf8', timeout: 180000 }); ok(r.status === 0, '定:20 d518 自带反证（M1～M3）原样全过'); }
console.log(bad ? '\n❌ d1462 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d1462 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
