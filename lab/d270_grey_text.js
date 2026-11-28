// d270 · 说明性灰字复扫防回潮（docs/说明性灰字复扫-20260924.md，审核 09-24 定 #220；2026-09-24 代码）
// ① 删掉的 7 处不许回来；② 合规 5 条一字不动；③ 回补名单里审核定留的照在；④ 闻喜库冻结页那两句不动（不在本次范围，只核没被误删）
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const R = f => fs.readFileSync(path.join(MP, f), 'utf8');
// 去掉注释再核（注释里写着「原句 X 删」是给后人看的，不算界面上的字）
const RC = f => R(f).replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d270】说明性灰字防回潮');

console.log('\n① 删掉的不许回来');
[['pages/import/index.wxml', /入库请使用建龙发货明细表/],
 ['pages/register/index.wxml', /一般当天处理|着急可以直接联系公司领导/],
 ['pages/plan/index.wxml', /自提无需填写/],
 ['pages/register/index.js', /公司是固定的|不用选，也不能改/],
 ['pages/register/index.js', /没开通知也不影响审批/],
 ['pages/mine/index.js', /为保证一人一号/],
 ['pages/millstock/index.wxml', /仅供参考/],
 ['pages/add/index.js', /刚填的内容还在|不用重填/]].forEach(([f, re]) => ok(!re.test(RC(f)), f + ' 没有「' + re.source + '」（不算注释）'));

console.log('\n② 合规 5 条一字不动');
{ // 问267-18 定稿图去掉这句（隐私提示不再显示在界面上）：由 3 处改为 0 处；撤修反证＝加回任一处则转红
  const cnt = (a, b) => (a.match(/按规定需经司机本人同意后填写/g) || []).length + (b.match(/按规定需经司机本人同意后填写/g) || []).length;
  const pw = R('pages/plan/index.wxml'), ew = R('pages/planexport/index.wxml');
  ok(cnt(pw, ew) === 0, '「按规定需经司机本人同意后填写」0 处（问267-18 定稿去掉）');
  ok(cnt(pw + '按规定需经司机本人同意后填写', ew) === 1 && cnt(pw, ew + '按规定需经司机本人同意后填写') === 1, '撤修反证：任一页加回这句则计数转红');
}
ok(['components/ai-confirm/index.wxml', 'pages/aiask/index.wxml', 'utils/ai.js'].every(f => /AI 建议，需人工确认/.test(R(f))), '「AI 建议，需人工确认」在 ai-confirm、aiask、utils/ai.js');
ok(/（仅提示，不影响操作）/.test(R('components/ai-note/index.wxml')), 'ai-note「（仅提示，不影响操作）」');

console.log('\n③ 审核 09-24 定留的（回补名单）照在');
const D = R('pages/detail/index.wxml');
ok(/这一笔已经结算，数改不了/.test(D) && /这一笔已经封账，原始记录不能动/.test(D) && /这张单已经订正过一笔/.test(D), 'detail:206 / 218 / 226（被拦 + 出路）');
ok(/装订清单由库管导出/.test(R('pages/binder/index.wxml')), 'binder:5（找谁）');
ok(/车辆较多，请点对应车牌那一行上传/.test(R('pages/detail/index.js')), 'detail.js:263（点了没反应的出路）');
ok(/仅供公司员工与合作客户使用/.test(R('pages/browse/index.js')), 'browse.js:16（使用范围声明）');

console.log('\n④ 闻喜库冻结页不动');
ok(/装车以库房实数为准/.test(R('pages/wxtask/index.wxml')) || /装车以库房实数为准/.test(R('pages/wxtask/index.js')), 'wxtask:119 照旧（冻结页，本次不动）');

console.log(bad ? '\n❌ d270 有 ' + bad + ' 处不对' : '\n✅ d270 全部通过');
process.exit(bad ? 1 : 0);
