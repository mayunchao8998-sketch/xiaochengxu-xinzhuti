// d117 · 结算对账弹层组件（2026-09-20 弹层化第四页 · A 第一段）。
// settle 对物采是「场所」（整页保留），被别的角色"顺手来对个账"那一半是「中转站」→ 抽成弹层。
// **这一块是算钱的**，所以除了结构断言，另加两道：
//   ① 搬过来的逻辑与 pages/settle 那份**逐字一致**（只允许两处记录在案的改写）；
//   ② groupRows 的归类结果搬前搬后**逐组一致**（归错组不会崩，会悄悄把一车货归错）。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d117】结算对账弹层组件');

const base = 'pages/add-tool/sheets/settle-sheet/';
const js = R(base + 'index.js'), wxml = R(base + 'index.wxml'), wxss = R(base + 'index.wxss'), json = R(base + 'index.json');
const pjs = R('pages/settle/index.js');

console.log('\n① 四件套齐、是组件、身份靠宿主传');
ok(js && wxml && wxss && json, '四个文件都在');
ok(/Component\(\{/.test(js) && /"component":\s*true/.test(json), '是 Component');
ok(/"sheet"\s*:\s*"\/components\/sheet\/index"/.test(json), '注册了通用壳');
ok(/canWrite\s*:\s*\{\s*type:\s*Boolean/.test(js), 'canWrite 由宿主 properties 传');
const jsNc = js.replace(/\/\/[^\n]*/g, '');   // 注释里可以写"宿主传 isPurchase()"，看的是真调用
ok(!/isPurchase\(\)|getRole\(\)/.test(jsNc), '组件不自查角色（服务端 apply 仍逐行复核，不靠前端）');
ok(/inline\s*:\s*\{\s*type:\s*Boolean/.test(js) && /wx:if="\{\{inline\}\}"/.test(wxml), 'inline 属性在：true 平铺、否则套壳（一份实现两种呈现）');

console.log('\n② 七个方法都搬过来了');   // 2026-09-28 0929 定版候选 5（P1，用户 09-28 定）：createOne（补录登记）页面和弹层一起撤掉
['choose', 'upload', 'reparse', 'render', 'toggleOk', 'exportSettle', 'apply'].forEach(m => {
  ok(new RegExp('\\n    ' + m + '\\s*\\(').test(js), '有 ' + m);
});
ok(/observers[\s\S]{0,120}show\(v\)[\s\S]{0,80}this\.reset\(\)/.test(js), '每次打开回初始态，不带上次残留');

console.log('\n③ 服务端四个调用一个字不改');
// 2026-09-27 第 74 条：回填 apply 改走共用层编号 settleFlow('apply', …)（规格-74 §4），sniff / parse 两个只读调用原样
["action: 'sniff'", "action: 'parse'", "settleFlow('apply'"].forEach(a => {
  ok(js.indexOf(a) >= 0 && pjs.indexOf(a) >= 0, '云函数调用原样保留：' + a);
});
ok(/exportXls\(\{ type: 'settle', data: this\._raw \}\)/.test(js), '导出对账表原样');
ok(/dropCache\(\);/.test(js), '回填前作废查询缓存这一步没丢');

console.log('\n④ 逐字一致：只允许两处记录在案的改写');
const norm = s => s.replace(/\r/g, '').replace(/^\s+/gm, '').replace(/\n+/g, '\n');
const grab = (src, name) => {
  const m = src.match(new RegExp('\\n\\s{2,4}' + name + '\\s*\\([^\\n]*\\)\\s*\\{[\\s\\S]*?\\n\\s{2,4}\\},'));
  return m ? norm(m[0]) : '';
};
['choose', 'upload', 'reparse', 'render', 'exportSettle'].forEach(m => {
  const a = grab(js, m), b = grab(pjs, m);
  ok(a && b && a === b, m + ' 与 pages/settle 那份逐字一致');
});
// createOne：2026-09-28 0929 定版候选 5（P1，用户 09-28 定）弹层和结算页一起撤掉「补录登记」
ok(!/createOne|补录登记/.test(js + wxml) && !/createOne/.test(pjs), '弹层和结算页都没有 createOne / 补录登记');
// apply：宿主那两块刷新改成发事件
const a1 = grab(js, 'apply') || norm((js.match(/\n    apply\(\)[\s\S]*$/) || [''])[0]);
ok(/this\.triggerEvent\('done'\)/.test(a1) && !/loadSettled|loadPre/.test(a1),
   'apply 里宿主那两块刷新（已结算/预结算）改成 triggerEvent(done) 交给宿主');

console.log('\n⑤ 归类结果搬前搬后逐组一致（算钱的，不许悄悄归错组）');
const pick = (src) => {
  const m = src.match(/function groupRows\(list\)[\s\S]*?\n\}/);
  return m ? m[0] : '';
};
const gA = pick(js), gB = pick(pjs);
ok(gA && gB && norm(gA) === norm(gB), 'groupRows 源码两边一致');
const fixture = [
  { truck: '晋M12345', date: '2026-09-02', spec: 'Φ16×9000', qty: '10.000', amount: '32000.00', project: '一号工地', area: 'A', code: 'JL-1' },
  { truck: '晋M12345', date: '2026-09-02', spec: 'Φ20×9000', qty: '5.500', amount: '17600.00', project: '', area: '', code: 'JL-1' },
  { truck: '晋M67890', date: '2026-09-03', spec: '盘螺Φ8', qty: '3.250', amount: '10400.00', project: '二号工地', area: '', code: 'JL-2' },
  { truck: '晋M12345', date: '2026-09-04', spec: 'Φ16×9000', qty: '1.000', amount: '3200.00', project: '', area: '', code: 'JL-3' }
];
const run = (srcFn) => {
  const f = new Function(srcFn + '\nreturn groupRows;')();
  return JSON.stringify(f(fixture.map(x => Object.assign({}, x))));
};
const rA = run(gA), rB = run(gB);
ok(rA === rB, '同一份比对数据，两边归出的车组逐字一致');
const got = JSON.parse(rA);
ok(got.length === 3, '按「车号+日期」归堆：同车不同日算两组　得 ' + got.length + ' 组');
const g1 = got.find(g => g.key === '晋M12345|2026-09-02');
ok(g1 && g1.n === 2 && g1.qty === '15.500' && g1.amount === '49600.00' && g1.project === '一号工地',
   '同车同日两行合一组，吨数/金额求和、工地取第一条非空　得 ' + (g1 && g1.qty) + ' / ' + (g1 && g1.amount));

console.log('\n⑥ 老路保留（回退用）');
ok(/choose\(\)/.test(pjs) && /apply\(\)/.test(pjs), 'pages/settle 自己那份一个字没动（A 第二段才切 inline，今晚不动算钱的主页）');

console.log('\n⑦ 宿主接线（A 第一段：只改"顺手来对个账"那几条路，settle 页不动）');
const impJs = R('pages/import/index.js'), impW = R('pages/import/index.wxml');
ok(!/navigateTo\([^)]*pages\/settle/.test(impJs), 'import 认出结算单后不再跳结算整页');
ok(/seOpen: true/.test(impJs) && /<settle-sheet/.test(impW), 'import 改成就地开结算弹层');
ok(/file-id="\{\{seFile\}\}"/.test(impW) && /fileId\s*:\s*\{/.test(js), '把已传上云的 fileID 交进去，打开直接比对，不用再选一遍文件');
ok(!/_wentSettle/.test(impJs), '"从结算页返回复位"那段陈旧逻辑随之清掉（没有这条路了）');
const ivJs = R('pages/add-tool/sheets/invoice-sheet/index.js');
ok(!/reLaunch\([^)]*pages\/settle/.test(ivJs), 'invoice-sheet 不再 reLaunch 去结算整页（清栈、回不来）');
ok(/triggerEvent\('gosettle'\)/.test(ivJs), '改成发 gosettle 事件交给宿主');
['add', 'mine', 'settle'].forEach(pg => {   // stock 2026-09-20 起不挂弹层（看板是秀场，见下）
  ok(/bind:gosettle="onIvGoSettle"/.test(R('pages/' + pg + '/index.wxml')) && /onIvGoSettle\s*\(\)/.test(R('pages/' + pg + '/index.js')),
     pg + ' 接住了 gosettle');
});
ok(!/onIvGoSettle[\s\S]{0,160}seOpen: true/.test(R('pages/settle/index.js')), 'settle 页接住后只关进项票弹层（人已经在结算页，不用再开一层）');
const mnJs = R('pages/mine/index.js');
// 2026-09-20 用户定：「看板是展示我们的秀场，其他的是操作的地方」——看板不挂任何办事弹层
const stW = R('pages/stock/index.wxml'), stN = R('pages/stock/index.json'), stJ = R('pages/stock/index.js');
ok(!/<invoice-sheet|<settle-sheet|<saleinvoice-sheet/.test(stW), '看板不挂任何办事弹层（秀场不办事）');
ok(!/-sheet"/.test(stN), '看板 json 也不注册这些组件');
ok(!/goInvoice\s*\(\)|onIvGoSettle\s*\(\)/.test(stJ), '连带的方法清干净，不留孤儿');
ok(!/bindtap="goInvoice"/.test(stW) && !/pill2 nt/.test(stW) && !/未核发票/.test(stW), '「未核发票」胶囊已删（问821），看板上不再有它');
ok(!/\.pill2\.nt/.test(R('pages/stock/index.wxss')), '不可点的胶囊连同按压态样式一起删（问821）');
// 2026-09-20：全项目跳转改走 utils/go.js 的 go()（失败不许静默），原来钉 `wx.navigateTo` 的写法过期了。
// **这条要钉的一直是「跳整页、不开弹层」这件事**，不是用哪个 API 跳 —— 判据跟着改，意思不变。
ok(/goSettle\(\) \{ go\('navigateTo', '\/pages\/settle\/index'/.test(mnJs)
   && !/seOpen: true[\s\S]{0,80}canSettle/.test(mnJs),
   '「我的→结算」仍跳整页——那个入口是给业务经理的（canSettle=isSales），他要的是销售侧那半页，不是物采的对账弹层');

console.log(bad ? `\n❌ d117 有 ${bad} 处不对` : '\n✅ d117 全部通过');
process.exit(bad ? 1 : 0);
