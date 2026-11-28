// d1336 · P016 直发录入（Pd 路 10-10）：定稿 14——交货地区｜车牌号并排各半、对方单位单独一行、常用客户胶囊无小标签
const fs = require('fs'); const path = require('path');
const ROOT = process.env.PD_ROOT || path.resolve(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, 'miniprogram', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const A = R('app.wxss');
// 10-18 acd65646（问044 拍照识别填数落地）：车牌／对方单位字段类名中间加了 ocf ocf-{{ocr.x.st}}（识别态）；其余类名与顺序仍逐字核
for (const pg of ['add', 'add-tool']) {
  const W = R('pages/' + pg + '/index.wxml');
  ok(/class="field nou fplate ocf ocf-\{\{ocr\.truck\.st\}\} \{\{ocrSt === 'run' \? 'skr' : ''\}\} (\{\{errKey === 'truck' \? 'err' : ''\}\} )?\{\{mode !== 'in' \? 'fp-half' : ''\}\}"/.test(W), pg + '：车牌非入库挂 fp-half');
  ok(/class="field nou f-party ocf ocf-\{\{ocr\.party\.st\}\} (\{\{errKey === 'party' \? 'err' : ''\}\} )?\{\{mode === 'direct' \? 'fp-full' : ''\}\}"/.test(W), pg + '：直发对方单位挂 fp-full');
  ok(!/常用客户<\/view>/.test(W) && /class="pills"/.test(W), pg + '：常用客户无小标签、胶囊仍在');
  ok(/class="[^"]*f-heat[^"]*"[^>]*wx:if="\{\{mode !== 'direct'\}\}"/.test(W), pg + '：炉批号直发不显、出库照显（规格 14 #4）');
}
ok(/fplate\.fp-half\{width:50%/.test(A) && /f-party\.fp-full\{width:100%/.test(A), 'app.wxss 半宽/整行规则');
ok(/\.page\.v7 \.card > \.field\.fplate,\.page\.v7 \.card > \.field\.wide/.test(A), '入库模式原大车牌整行规则保留');
console.log(bad ? `❌ d1336 ${bad} 项不过` : '✅ d1336 全过'); process.exit(bad ? 1 : 0);
