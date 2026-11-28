// d142 · plan 提交结果卡（2026-09-20 规格 待办 14）
// 三段式：① 单号 ② 状态 ③ 等谁；「照这张再提一张」保留头部字段、清车和规格
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const js = R('pages/plan/index.js');
const wx = R('pages/plan/index.wxml');
const css = R('pages/plan/index.wxss');

console.log('【d142】plan 提交结果卡');

console.log('\n① data 里有三个状态字段');
ok(/okDone:\s*false/.test(js), 'okDone 初值 false');
ok(/doneCode:\s*''/.test(js), 'doneCode 初值空串');
ok(/doneText:\s*''/.test(js), 'doneText 初值空串');

console.log('\n② 主提交路径捕获 schemeCode');
// 2026-09-27 第 64 条：提交改成先开业务意图再交（规格-U 预付计划防重 §3.1），写法变成 send().then(res => …)；核的仍是「回调接收 res」
ok(/(call|submitFlow)\('submitPlan',\s*payload\)\)\.then\(\s*res\s*=>/.test(js) || (/submitFlow\('submitPlan', Object\.assign\(\{\}, payload/.test(js) && /send\(\)\.then\(res =>/.test(js)),
   'submitPlan 回调接收 res（原来没接返回值）');
ok(/doneCode:\s*\(res && res\.schemeCode\)/.test(js), 'doneCode 取 res.schemeCode');
ok(/okDone:\s*true/.test(js), '成功后 okDone 置 true');

console.log('\n③ 其他四条编辑路径不动（lockfill/mine/confirm/修改申请）');
const editPaths = js.match(/this\.okSign\([^)]+\)/g) || [];
ok(editPaths.length >= 4, '仍有 ' + editPaths.length + ' 处 okSign（编辑路径保留）');

console.log('\n④ wxml 结构');
ok(/class="pldone"[^>]*wx:if="\{\{okDone\}\}"/.test(wx), '结果卡 wx:if="{{okDone}}"');
ok(/class="pldt"/.test(wx), '三段式第一段：类型+单号');
ok(/\{\{doneCode\}\}/.test(wx), '单号绑定');
ok(/\{\{doneText\}\}/.test(wx), '状态文案绑定');
ok(/bindtap="doneBack"/.test(wx), '「完成」按钮');
ok(/bindtap="doneAgain"/.test(wx), '「照这张再提一张」按钮');

console.log('\n⑤ 表单在 okDone 时隐藏');
ok(/wx:if="\{\{!okDone\}\}"/.test(wx), '表单内容被 !okDone 包裹');

console.log('\n⑥ planbar 在 okDone 时隐藏');
ok(/class="planbar[^>]*!okDone/.test(wx), 'planbar 的 wx:if 含 !okDone');

console.log('\n⑦ 样式照 request 三段式');
ok(/\.pldone\{/.test(css), '.pldone 有定义');
ok(/\.pldt\{/.test(css), '.pldt 有定义');
ok(/\.plds\{/.test(css), '.plds 有定义');
ok(/\.pldb\.main\{/.test(css), '.pldb.main 有定义（主按钮）');
ok(/\.pldb\.sub\{/.test(css), '.pldb.sub 有定义（次按钮）');
ok(/rgba\(118,112,104,\.10\)/.test(css.match(/\.pldb\.sub\{[^}]+\}/)?.[0] || ''),
   '次按钮用 L3 浅灰底');

console.log('\n⑧ doneAgain 保留头部、清车和规格');
ok(/doneAgain\(\)/.test(js), 'doneAgain 方法存在');
const again = js.match(/doneAgain\(\)\s*\{[\s\S]*?\n  \},/);
if (again) {
  const body = again[0];
  ok(/customerName:/.test(body), '保留 customerName');
  ok(/projectName:/.test(body), '保留 projectName');
  ok(/salesManager:/.test(body), '保留 salesManager');
  ok(/payMode:/.test(body), '保留 payMode');
  ok(/cars:\s*\[\]/.test(body), '清空 cars');
  ok(/carCount:\s*0/.test(body), '清空 carCount');
} else {
  ok(false, '未找到 doneAgain 方法体');
}

console.log(bad ? '\n❌ d142 有 ' + bad + ' 处不对' : '\n✅ d142 全部通过');
process.exit(bad ? 1 : 0);
