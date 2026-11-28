// d109 · 销项发票导入弹层组件（2026-09-19 弹层化第一页）静态骨架断言。
// 组件是 js+wxml+wxss 一整块、逻辑一份界面一份；宿主页一行 <saleinvoice-sheet> 即可挂。
// 运行期 UI 跑不进 node，这里守结构：文件齐、壳接对、逻辑方法在、原 page 保留不删。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d109】销项发票导入弹层组件');

const base = 'pages/add-tool/sheets/saleinvoice-sheet/';
const js = R(base + 'index.js'), wxml = R(base + 'index.wxml'), wxss = R(base + 'index.wxss'), json = R(base + 'index.json');

console.log('\n① 四件套齐、注册了壳');
ok(js && wxml && wxss && json, '四个文件都在');
ok(/"sheet"\s*:\s*"\/components\/sheet\/index"/.test(json), 'json 注册了通用壳 sheet');
ok(/"ai-confirm"/.test(json), 'json 注册了 ai-confirm（照片校对浮层）');

console.log('\n② 用了壳、接口接对');
ok(/<sheet\b/.test(wxml), '内容包在 <sheet> 里');
// 2026-09-20 改：原断言钉的是 `{{!busy}}`——**那只挡住了「上传中」那一半**。
// 他勾了一半、手指偏一点落在遮罩上，弹层照样静默关掉，勾的全没了。现在一律 false（见 preflight 第二十七条）。
ok(/mask-close="\{\{\s*false\s*\}\}"/.test(wxml), 'mask-close={{false}}：点遮罩一律不关（勾了一半不许被误触清空）');
ok(/bind:close="onSheetClose"/.test(wxml) && /onSheetClose\s*\(/.test(js), 'bind:close→onSheetClose→triggerEvent(close) 通知宿主');
ok(/slot="foot"/.test(wxml), '底部「回填」栏放进壳的 foot slot');

console.log('\n③ 是组件、身份靠 properties 传（不自查角色）');
ok(/Component\(\{/.test(js), '是 Component 不是 Page');
ok(/canWrite\s*:\s*\{\s*type:\s*Boolean/.test(js), 'canWrite 由宿主 properties 传进来');
ok(!/require\([^)]*role/.test(js) || !/isSales\(\)/.test(js), '组件里不自己查角色（isSales 交给宿主）');

console.log('\n④ 逻辑方法都在（原样从 page 搬来）');
['chooseFile', 'chooseImage', 'onParsed', 'load', 'toggle', 'calc', 'confirm', 'again', 'back', 'aiShadow', 'onCfConfirm'].forEach(function (m) {
  ok(new RegExp('\\b' + m + '\\s*\\(').test(js), '方法 ' + m + ' 在');
});
ok(/markSaleInvoiceBatch/.test(js) && /qSaleUninvoiced/.test(js) && /saleInvoiceParse/.test(js), '服务端调用（qSaleUninvoiced/saleInvoiceParse/markSaleInvoiceBatch）都在');

console.log('\n⑤ 打开即重置 + 成功回填通知宿主刷新');
ok(/observers[\s\S]*show\s*\(\s*v\s*\)\s*\{\s*if\s*\(\s*v\s*\)\s*this\.reset\(\)/.test(js), 'show 变 true 时 reset()，不带上次残留');
ok(/triggerEvent\('done'/.test(js), '回填成功 triggerEvent(done) 让宿主刷新待办/列表');

console.log('\n⑥ 原 page 路径保留不删（弹层跑通前老路照走）');
ok(R('pages/saleinvoice/index.js') && R('pages/saleinvoice/index.wxml'), 'pages/saleinvoice 还在');

console.log('\n⑦ 内容样式搬了、且去掉了整页专用样式');
ok(/\.card\{/.test(wxss) && /\.orow\b/.test(wxss), '卡片/勾选行样式搬进组件 wxss');
ok(!/\.foot\s*\{[^}]*position\s*:\s*fixed/.test(wxss), '.foot 去掉了 position:fixed（壳的 foot 区负责底部与安全区）');

console.log('\n⑧ 宿主挂载：mine + settle 都挂了、待办改成本页开弹层、settle 入口断干净');
const mineJson = R('pages/mine/index.json'), mineJs = R('pages/mine/index.js'), mineWxml = R('pages/mine/index.wxml');
const stJson = R('pages/settle/index.json'), stJs = R('pages/settle/index.js'), stWxml = R('pages/settle/index.wxml');
ok(/"saleinvoice-sheet"/.test(mineJson) && /<saleinvoice-sheet\b/.test(mineWxml), 'mine 挂了 saleinvoice-sheet');
ok(/"saleinvoice-sheet"/.test(stJson) && /<saleinvoice-sheet\b/.test(stWxml), 'settle 挂了 saleinvoice-sheet');
ok(/go === 'saleinvoice'/.test(mineJs) && /siOpen:\s*true/.test(mineJs), 'mine 的待办 go=saleinvoice 改成本页开弹层（零跳转）');
ok(/go === 'saleinvoice'/.test(stJs) && /openSi\(\)/.test(stJs), 'settle 的待办 go=saleinvoice 改成本页开弹层');
ok(!/url="\/pages\/saleinvoice\/index"/.test(stWxml), 'settle 入口断干净：不再有 navigator 跳 pages/saleinvoice（不留两条路）');
ok(/bind:done="onSiDone"/.test(mineWxml) && /loadTodo\(\)/.test(mineJs.split('onSiDone')[1] || ''), 'mine 回填完 onSiDone 刷新待办');
// add 也渲染待办卡（goTodoDetail），同样要挂 + 拦（审核 2026-09-19：哪里有待办卡哪里就能就地开）
const addJson = R('pages/add/index.json'), addJs = R('pages/add/index.js'), addWxml = R('pages/add/index.wxml');
ok(/"saleinvoice-sheet"/.test(addJson) && /<saleinvoice-sheet\b/.test(addWxml), 'add 也挂了 saleinvoice-sheet');
ok(/go === 'saleinvoice'/.test(addJs) && /siOpen:\s*true/.test(addJs), 'add 的待办 go=saleinvoice 也改成本页开弹层');

// ══ 空态不许对钱说假话（2026-09-20 审核插队，设计 1 在第 9 组图上看到的）══
// 现象：一张单都没勾，底部红字「与票面差 409,610.00 元」——那正好是整张票的钱，因为已选是 0。
// 算术没错（差 = 票面 − 0），但**屏幕在陈述一件假事实**：它说「有 40 万对不上」，真相是他还没开始。
// 这是业务经理每次打开这个弹层看到的第一眼，红的、四十万：他要么以为账出了问题，
// 要么下次看见红字就不当真了——两种都伤「让人信这些数」。判据 skill §0.3 视觉错 ＝ 数据错。
console.log('\n⑤ 空态不报差（一张没勾的时候，屏幕不许对钱说假话）');
ok(/const started = sel\.length > 0;/.test(js), 'calc 里先判「他开始了没有」');
ok(/diffBad: started &&/.test(js), '没勾任何一单时不进红字那一支');
ok(/diff: \(started && iv\.inc > 0\)/.test(js), '没勾时连差额本身都不算出来');
ok(/wx:if="\{\{!selN\}\}">勾选要开票的单/.test(wxml), '空态给一句中性的「勾选要开票的单」，不红、不超 10 字');
ok(/wx:elif="\{\{diffBad\}\}">与票面差/.test(wxml) && /wx:elif="\{\{cur\.inc > 0\}\}">与票面一致/.test(wxml),
   '已选 > 0 时两支逻辑一个字没改（红字报差 / 绿字一致）');
ok(!/wx:if="\{\{diffBad\}\}"/.test(wxml), '空态那一支必须排在最前，否则「与票面一致」同样是假话');
// ★ 另一半：pages/saleinvoice 是这个弹层的**兜底路**（todonav 的 PAGE_OF.saleinvoice，
// 宿主没接住 go='saleinvoice' 时就落到那一页）。只改弹层不改它 ＝ 降级之后那句假话又回来。
// 闸扫两处，不钉一处：以后谁只改一边，这里当场红。
const pgJs = R('pages/saleinvoice/index.js'), pgWxml = R('pages/saleinvoice/index.wxml');
ok(/const started = sel\.length > 0;/.test(pgJs) && /diffBad: started &&/.test(pgJs), '兜底那一页 pages/saleinvoice 同样不报空态差');
ok(/wx:if="\{\{!selN\}\}">勾选要开票的单/.test(pgWxml) && !/wx:if="\{\{diffBad\}\}"/.test(pgWxml), '兜底那一页的空态句也排在最前');

console.log(bad ? '\nd109 不通过：' + bad + ' 项' : '\nd109 通过');
process.exit(bad ? 1 : 0);
