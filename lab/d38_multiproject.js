// ============ 演练三十八 · 一张计划跨几个项目，地址不许被第一行覆盖 ============
// 2026-09-02 用户对比自己上传的计划表和小程序导出的提货申请单，发现地址项目名全不一样。
// 华欣创 9.1 那张计划三行：第 1 行「马西乡道路建设 / 山西省吕梁市文水县马西乡」，
// 第 2、3 行「选煤厂建设项目 / 晋城市沁水县龙港镇瓦窑坡」。导出的单子上三行全成了马西乡。
// 根因在链路第一站：plan 页提交时 `const first = rows[0]`，拿第一行的项目当整单的，
// 逐行那两个值压根没往下传；后面 normPlanRows、建单 items、pickupRowsOf 三处也就无处可取。
// 按这张单发货，该去晋城的两车会拉到吕梁。
const fs = require('fs');
const H = require('path').resolve(__dirname, '../..') + '/小程序-新主体/';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };

console.log('① 链路四站都要带上行级项目名与地址');
const plan = fs.readFileSync(H + 'miniprogram/pages/plan/index.js', 'utf8');
const api  = fs.readFileSync(H + 'cloudfunctions/api/index.js', 'utf8');
const exp  = fs.readFileSync(H + 'cloudfunctions/export/index.js', 'utf8');
const mir  = fs.readFileSync(H + 'cloudfunctions/dailyExportMail/exportCore.js', 'utf8');

// 结束锚点要从起点往后找：文件前面（草稿回填那段）也有一个「delivery:」，直接 indexOf 会截出空串
const _s = plan.indexOf('rows: good.map');
const sub = plan.slice(_s, plan.indexOf('delivery:', _s));
ok(/projectName: r\.projectName/.test(sub) && /address: r\.address/.test(sub),
   '第一站 plan 页提交：每行带自己的 projectName / address');

const norm = api.slice(api.indexOf('function normPlanRows'), api.indexOf('function normPlanRows') + 1800);
ok(/projectName: String\(r\.projectName/.test(norm) && /address: String\(r\.address/.test(norm),
   '第二站 normPlanRows：不再把这两项筛掉');

const build = api.slice(api.indexOf('function planRowsToItems'), api.indexOf('function planRowsToItems') + 900);
ok(/projectName: String\(r\.projectName/.test(build) && /projectAddress: String\(r\.address/.test(build),
   '第三站 建单 items：逐行留住');

[['export', exp], ['dailyExportMail', mir]].forEach(function (x) {
  const f = x[1].slice(x[1].indexOf('function pickupRowsOf'), x[1].indexOf('function pickupRowsOf') + 900);
  ok(/proj: it\.projectName \|\| order\.projectName/.test(f) && /addr: it\.projectAddress/.test(f),
     '第四站 ' + x[0] + ' pickupRowsOf：先取行级，取不到才退回单头');
});

console.log('② 拿华欣创那张真表跑一遍：三行两个项目，不许串');
const rows = [
  { projectName: '马西乡道路建设', address: '山西省吕梁市文水县马西乡', spec: 'Φ18×12000', weight: 36 },
  { projectName: '选煤厂建设项目', address: '晋城市沁水县龙港镇瓦窑坡', spec: 'Φ18×9000', weight: 35.28 },
  { projectName: '选煤厂建设项目', address: '晋城市沁水县龙港镇瓦窑坡', spec: 'Φ18×9000', weight: 35.28 }
];
// 照真本的取值顺序算一遍（行级优先，退回单头）
const order = { projectName: rows[0].projectName, projectAddress: rows[0].address,
                items: rows.map(r => ({ spec: r.spec, weight: r.weight,
                                        projectName: r.projectName, projectAddress: r.address })) };
const out = order.items.map(it => ({
  proj: it.projectName || order.projectName || '',
  addr: it.projectAddress || it.address || order.projectAddress || ''
}));
out.forEach((o, i) => {
  const good = o.proj === rows[i].projectName && o.addr === rows[i].address;
  ok(good, '第 ' + (i + 1) + ' 行  ' + o.proj + ' / ' + o.addr);
});
ok(new Set(out.map(o => o.addr)).size === 2, '三行落成两个交付地点，没有被第一行抹平');

console.log('③ 老单据（items 里没这两个字段）必须退回单头，历史导出一个字不变');
const old = { projectName: '兴业项目', projectAddress: '山西省临汾市浮山县',
              items: [{ spec: 'Φ12×9000', weight: 5.194 }, { spec: 'Φ14×9000', weight: 28.633 }] };
const oldOut = old.items.map(it => ({
  proj: it.projectName || old.projectName || '',
  addr: it.projectAddress || it.address || old.projectAddress || ''
}));
ok(oldOut.every(o => o.proj === '兴业项目' && o.addr === '山西省临汾市浮山县'),
   '老单据两行仍取单头：兴业项目 / 山西省临汾市浮山县');

console.log(bad ? '\n❌ d38 有 ' + bad + ' 处不对' : '\n✅ d38 全过');
process.exit(bad ? 1 : 0);
