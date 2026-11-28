// d3271 · 2026-10-19 问088 L410 疑似重复计划：同客户同规格同吨数 30 分钟内再提，先出提示、由人决定（判据在服务端，沿用第 64 条）
// L410-1 提计划页：原系统弹窗改半屏「疑似与 JH-xx 重复」＋客户　规格副行＋本次｜那一张两格（数量（吨）、提交时间）＋「去看 JH-xx」｜「不是重复，继续提交」
// L410-2 AI 帮提计划：草稿里标一条琥珀「疑似与 JH-xx 重复」，「忽略」一键认定不是重复，再点提交带 dupOk
// 反证：撤掉任一处修复，对应断言必须红
const L = require('./lib_d313x');
const { ok } = L;
const MUTS = {
  title: ['miniprogram/pages/pickup-tool/sheets/dup-sheet/dupview.js', "title: '疑似与 ' + (no || '那一张') + ' 重复'", "title: ''"],
  thenAt: ['miniprogram/pages/pickup-tool/sheets/dup-sheet/dupview.js', 'thenAt: hm(s.at)', "thenAt: ''"],
  sheetHook: ['miniprogram/pages/plan/index.js', "this.setData({ dupShow: true, dup: { sim: sim,", "this.setData({ dupShow: false, dup: { sim: sim,"],
  calcHook: ['miniprogram/pages/pickup-tool/sheets/dup-sheet/index.js', "this.setData({ v: d ? V.planDup(d.sim, d, d.at) : {} })", "this.setData({ v: {} })"],
  goOnce: ['miniprogram/pages/plan/index.js', "const f = this._dupGo; this._dupGo = null; f();", "const f = this._dupGo; f();"],
  goDupOk: ['miniprogram/pages/plan/index.js', "this._dupGo = () => { this.setData({ dupShow: false, submitting: true }); this._tabHide(false); send({ dupOk: true })", "this._dupGo = () => { this.setData({ dupShow: false, submitting: true }); this._tabHide(false); send({})"],   // 10-24 跟上 d478 加的 _tabHide(false)，否则替换落空、反证假过
  viewNav: ['miniprogram/pages/plan/index.js', "if (sim.id) go('navigateTo', '/pages/detail/index?plan=' + sim.id + '&from=plan', { what: '那一张计划' }); },\n  dupClose", "},\n  dupClose"],
  aiMark: ['miniprogram/pages/aiask/index.js', "if (err && err.dupMark) { g.form.err = ''; g.form.dupNo = err.dupMark; this._put(g.i, g.form); return; }", ''],
  aiOk: ['miniprogram/pages/aiask/index.js', "sendIt(form.dupOk ? { dupOk: true } : {})", 'sendIt({})'],
  aiIgnore: ['miniprogram/pages/aiask/index.js', "g.form.dupOk = true; g.form.dupNo = '';", "g.form.dupNo = '';"],
  aiBar: ['miniprogram/pages/aiask/index.wxml', '<view class="dupbar {{lite ? \'lite\' : \'\'}}" wx:if="{{item.form.dupNo}}">', '<view class="dupbar" wx:if="{{false}}">'],
};
L.mutate(MUTS);
require('./h83_common'); require('./mpload');
const { mkPage } = require('./mpload');
(async () => {
  console.log('① 半屏要显示的数（pickup-tool/sheets/dup-sheet/dupview.js）');
  const V = require('../miniprogram/pages/pickup-tool/sheets/dup-sheet/dupview.js');
  const at0 = Date.parse('2026-10-12T10:15:00+08:00'), now = Date.parse('2026-10-12T10:42:00+08:00');
  const d = V.planDup({ id: 'P0', no: 'JH-1012-03', tons: 40, at: new Date(at0).toISOString() }, { customer: '某某钢构', trucks: [{ rows: [{ spec: '三级螺纹 25', weight: 40 }] }] }, now);
  ok(d.title === '疑似与 JH-1012-03 重复', 'L410-1 标题「疑似与 JH-1012-03 重复」（' + d.title + '）');
  ok(d.sub === '某某钢构　三级螺纹 25', 'L410-1 副行「客户　规格」（' + d.sub + '）');
  ok(d.nowTons === '40.000' && d.thenTons === '40.000', 'L410-1 两格数量吨 3 位小数（' + d.nowTons + '／' + d.thenTons + '）');
  ok(d.nowAt === '10:42' && d.thenAt === '10:15', 'L410-1 两格提交时间按北京时刻（' + d.nowAt + '／' + d.thenAt + '）');
  ok(d.no === 'JH-1012-03' && d.id === 'P0', 'L410-1 带上那一张的单号和 id（去看用）');
  const d3 = V.planDup({ no: 'JH-1' }, { customer: '', trucks: [{ rows: [{ spec: 'A', weight: 1 }, { spec: 'B', weight: 1 }] }, { rows: [{ spec: 'C', weight: 1.5 }] }] }, now);
  ok(d3.sub === 'A、B 等 3 种' && d3.nowTons === '3.500' && d3.thenAt === '', '多规格副行收成「A、B 等 3 种」，没客户名不留空位，读不到时刻不编（' + d3.sub + '）');

  console.log('\n② 提计划页：近似回包 → 半屏，两条出路');
  const navs = [];
  globalThis.wx.navigateTo = o => { navs.push(o && o.url); if (o && o.success) o.success(); };
  // mkPage 直接读文件不走 require：让它读到撤修后的真本（反证才作数）
  const fs = require('fs'), rf = fs.readFileSync; let inSrc = false;
  fs.readFileSync = function (f, enc) { if (!inSrc && typeof f === 'string' && /miniprogram\/pages\/plan\/index\.js$/.test(f)) { inSrc = true; try { return L.src('miniprogram/pages/plan/index.js'); } finally { inSrc = false; } } return rf.apply(this, arguments); };
  const P = mkPage('pages/plan/index.js', { call: async () => ({}) });
  fs.readFileSync = rf;
  const sent = [];
  P._dupSim = { id: 'P0', no: 'JH-1012-03' };
  P._dupGo = () => { sent.push(1); };
  P.setData({ dupShow: true, submitting: false });
  P.dupContinue(); P.dupContinue();
  ok(sent.length === 1, 'L410-1「不是重复，继续提交」连点两下只交一次（' + sent.length + '）');
  P._dupGo = () => { sent.push(2); };
  P.setData({ dupShow: true });
  P.dupView();
  ok(P.data.dupShow === false && navs.some(u => /\/pages\/detail\/index\?plan=P0/.test(u || '')), 'L410-1「去看 JH-xx」关半屏、去那一张详情（' + navs.join() + '）');
  P.dupContinue();
  ok(sent.length === 1, 'L410-1 去看以后不会再偷偷提交');
  P._dupGo = () => { sent.push(3); }; P.setData({ dupShow: true }); P.dupClose(); P.dupContinue();
  ok(P.data.dupShow === false && sent.length === 1, 'L410-1 关掉半屏＝这次不提交');
  const pj = L.src('miniprogram/pages/plan/index.js'), pw = L.src('miniprogram/pages/plan/index.wxml');
  ok(/this\.setData\(\{ dupShow: true, dup: \{ sim: sim, customer: /.test(pj) && !/dupview/.test(pj) && !/cancelText: '去看那一张'/.test(pj), 'L410-1 近似回包开半屏，原系统弹窗撤掉');
  ok(/this\._dupGo = \(\) => \{ this\.setData\(\{ dupShow: false, submitting: true \}\); this\._tabHide\(false\); send\(\{ dupOk: true \}\)/.test(pj), 'L410-1 继续提交走同一意图、带 dupOk，关半屏同时把页签显回来');   // 2026-10-24 审核：m1024-rc d478 修红给 _dupGo 加了 _tabHide(false)（半屏藏页签），判据跟着收严为必须带这句
  ok(/<dup-sheet show="\{\{dupShow\}\}" lite="\{\{lite\}\}" dup="\{\{dup\}\}" busy="\{\{submitting\}\}"/.test(pw) && /"dup-sheet": "\/pages\/pickup-tool\/sheets\/dup-sheet\/index"/.test(L.src('miniprogram/pages/plan/index.json')) && JSON.parse(L.src('miniprogram/pages/plan/index.json')).componentPlaceholder['dup-sheet'] === 'view', 'L410-1 提计划页挂半屏组件');
  ok(L.src('miniprogram/pages/add-tool/logic-plan.js').indexOf('dup: { sim: sim,') > 0 && /dup-sheet/.test(L.src('miniprogram/pages/add-tool/pg-plan/index.wxml')) && JSON.parse(L.src('miniprogram/pages/add-tool/pg-plan/index.json')).componentPlaceholder['dup-sheet'] === 'view', 'L410-1 槽内模块（pg-plan）同步生成');
  // 2026-10-25 合入问113-I：按钮文案「去看 单号」改「查看」，断言跟新词且要求旧词不再出现（判定更严）
  const cw = L.src('miniprogram/pages/pickup-tool/sheets/dup-sheet/index.wxml');
  const texts = (cw.match(/>([^<{}]+)</g) || []).map(x => x.slice(1, -1).trim()).filter(Boolean);
  ok(texts.length && texts.every(t => ['本次', '数量（吨）', '提交时间', '查看', '不是重复，继续提交'].indexOf(t) >= 0), 'L410-1 半屏文字只有图上那几句，不加说明性灰字（' + texts.join('、') + '）');
  ok((/>查看</.test(cw) && !/去看/.test(cw)) && /不是重复，继续提交/.test(cw) && /sub="\{\{v\.sub\}\}"/.test(cw), 'L410-1 两个按钮文案、副行');
  const cs = L.src('miniprogram/pages/pickup-tool/sheets/dup-sheet/index.wxss');
  ok(/\.lite \.cc/.test(cs) && /\.dfoot\.lite \.cbtn\{[^}]*backdrop-filter:none/.test(cs) && /min-height:88rpx/.test(cs), 'L410-1 .lite 降级帧、按钮热区 88rpx');

  console.log('\n③ AI 帮提计划：草稿里标疑似重复，一键忽略');
  const aj = L.src('miniprogram/pages/aiask/index.js'), aw = L.src('miniprogram/pages/aiask/index.wxml');
  ok(/throw \{ dupMark: String\(\(err\.similar && err\.similar\.no\) \|\| '那一张'\) \}/.test(aj) && /if \(err && err\.dupMark\) \{ g\.form\.err = ''; g\.form\.dupNo = err\.dupMark; this\._put\(g\.i, g\.form\); return; \}/.test(aj), 'L410-2 近似回包写进草稿（不弹窗、不当失败）');
  ok(/sendIt\(form\.dupOk \? \{ dupOk: true \} : \{\}\)/.test(aj) && /g\.form\.dupOk = true; g\.form\.dupNo = '';/.test(aj), 'L410-2「忽略」后再点提交带 dupOk');
  ok(/<view class="dupbar \{\{lite \? 'lite' : ''\}\}" wx:if="\{\{item\.form\.dupNo\}\}"><text class="dupt">疑似与 \{\{item\.form\.dupNo\}\} 重复<\/text><view class="dupx" data-id="\{\{item\.id\}\}" bindtap="onDupIgnore">忽略<\/view>/.test(aw), 'L410-2 草稿里琥珀条「疑似与 JH-xx 重复」＋「忽略」');
  ok(/\.dupbar\.lite\{[^}]*backdrop-filter:none/.test(L.src('miniprogram/pages/aiask/index.wxss')), 'L410-2 .lite 降级帧');
  // 行为：onDupIgnore
  const A = { data: { msgs: [{ id: 'm1', form: { dupNo: 'JH-1', busy: false, cars: [] } }] }, setData(o) { Object.keys(o).forEach(k => { const m = /^msgs\[(\d+)\]\.form$/.exec(k); if (m) this.data.msgs[+m[1]].form = o[k]; }); } };
  const am = /\n  onDupIgnore\(e\) \{([\s\S]*?)\n/.exec(aj);
  const fn = am && new Function('e', am[1].replace(/\},\s*$/, ''));
  A._form = id => { const i = A.data.msgs.findIndex(x => x.id === id); return i < 0 ? null : { i, form: A.data.msgs[i].form, m: A.data.msgs[i] }; };
  A._put = (i, form) => A.setData({ ['msgs[' + i + '].form']: form });
  if (fn) fn.call(A, { currentTarget: { dataset: { id: 'm1' } } });
  ok(!!fn && A.data.msgs[0].form.dupOk === true && A.data.msgs[0].form.dupNo === '', 'L410-2 点「忽略」：条消失、这张草稿记下不是重复');
  {
    const cp = require.resolve('../miniprogram/pages/pickup-tool/sheets/dup-sheet/index.js'), oc = global.Component; let def = null;
    global.Component = d => { def = d; }; delete require.cache[cp]; require(cp); global.Component = oc;
    const inst = { data: {}, setData(o) { Object.assign(this.data, o); } };
    def.observers.dup.call(inst, { sim: { id: 'P9', no: 'JH-9', tons: 40, at: Date.now() - 600e3 }, customer: '甲方', trucks: [{ rows: [{ spec: 'A', weight: 40 }] }], at: Date.now() });
    const v = inst.data.v || {};
    ok(v.title === '疑似与 JH-9 重复' && v.thenTons === '40.000' && v.nowTons === '40.000' && v.sub === '甲方　A' && /^\d\d:\d\d$/.test(v.thenAt), 'L410-1 半屏组件自己把原始回包算成对照数（主包不带 dupview）');
  }
  ok(!/闻喜/.test(L.src('miniprogram/pages/pickup-tool/sheets/dup-sheet/dupview.js') + L.src('miniprogram/pages/pickup-tool/sheets/dup-sheet/index.js')), '新模块不出现冻结区字样');
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
