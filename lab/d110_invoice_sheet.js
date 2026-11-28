// d110 · 进项发票核销弹层组件（2026-09-19 弹层化第二页）静态骨架断言。照 d109 套路。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d110】进项发票核销弹层组件');

const base = 'pages/add-tool/sheets/invoice-sheet/';
const js = R(base + 'index.js'), wxml = R(base + 'index.wxml'), wxss = R(base + 'index.wxss'), json = R(base + 'index.json');

console.log('\n① 四件套齐、注册壳与 oksign');
ok(js && wxml && wxss && json, '四个文件都在');
ok(/"sheet"\s*:\s*"\/components\/sheet\/index"/.test(json), 'json 注册了通用壳 sheet');
ok(/"oksign"/.test(json), 'json 注册了 oksign（核销成功对勾）');

console.log('\n② 用了壳、接口接对');
ok(/<sheet\b/.test(wxml), '内容包在 <sheet> 里');
// 2026-09-20 改：原断言钉的是 `{{!busy}}`/`{{!applying&&!loading}}`——**只挡住了「上传中」那一半**。
// 填/选/传了一半、手指偏一点落在遮罩上，弹层照样静默关掉。现在一律 false（preflight 第二十七条扫同类）。
ok(/mask-close="\{\{\s*false\s*\}\}"/.test(wxml), 'mask-close={{false}}：点遮罩一律不关（传上来的票和核对结果不许被误触清掉）');
ok(/bind:close="onSheetClose"/.test(wxml) && /onSheetClose\s*\(/.test(js), 'bind:close→onSheetClose→triggerEvent(close)');

console.log('\n③ 是组件、身份靠 properties');
ok(/Component\(\{/.test(js), '是 Component 不是 Page');
ok(/canWrite\s*:\s*\{\s*type:\s*Boolean/.test(js), 'canWrite 由宿主传（物采 isPurchase()）');
ok(!/require\([^)]*role/.test(js), '组件里不 require role（不自查角色，isPurchase 交给宿主）');

console.log('\n④ 逻辑方法齐、服务端调用在');
['choose', 'upload', 'render', 'apply', 'unapply', 'doApply', 'toggleRows', 'goSettle', 'okSign'].forEach(function (m) {
  ok(new RegExp('\\b' + m + '\\s*\\(').test(js), '方法 ' + m + ' 在');
});
ok(/invoiceParse/.test(js) && /invoiceApply/.test(js) && /invoiceUnapply/.test(js), '服务端调用（invoiceParse/Apply/Unapply）都在');

console.log('\n⑤ 打开即重置 + 核销/撤销后通知宿主刷新');
ok(/observers[\s\S]*show\s*\(\s*v\s*\)\s*\{\s*if\s*\(\s*v\s*\)\s*this\.reset\(\)/.test(js), 'show 变 true 时 reset()');
ok((js.match(/triggerEvent\('done'/g) || []).length >= 2, '核销成功与撤销都 triggerEvent(done) 让宿主刷新待办');

console.log('\n⑥ 三宿主都挂了 invoice-sheet + 待办 go=invoice 就地开');
['mine', 'settle', 'add'].forEach(function (p) {
  const j = R('pages/' + p + '/index.json'), w = R('pages/' + p + '/index.wxml'), s = R('pages/' + p + '/index.js');
  ok(/"invoice-sheet"/.test(j) && /<invoice-sheet\b/.test(w), p + ' 挂了 invoice-sheet');
  ok(/go === 'invoice'/.test(s) && /ivOpen:\s*true/.test(s), p + ' 待办 go=invoice 就地开弹层');
});

console.log('\n⑦ settle 入口断干净：不再有 navigator 跳 pages/invoice');
ok(!/url="\/pages\/invoice\/index"/.test(R('pages/settle/index.wxml')), 'settle 的发票对账入口改成本页开弹层');

console.log('\n⑧ 原 page 保留不删');
ok(R('pages/invoice/index.js') && R('pages/invoice/index.wxml'), 'pages/invoice 还在');

console.log(bad ? '\nd110 不通过：' + bad + ' 项' : '\nd110 通过');
process.exit(bad ? 1 : 0);
