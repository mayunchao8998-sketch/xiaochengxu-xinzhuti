// d6200 · 问795：半屏／弹窗打开，浮动问AI 小人必须真的藏起来。
// 根因：.aib.anim 的入场动画带 both，动画填充态压住 .kbhide 的 opacity:0；页签条没有这个动画所以藏得掉、小人藏不掉。
// 反证：D6200_MUT=norule（删掉 .aib.kbhide 规则）／nonone（规则里不撤动画）／nohold（确认卡不挂 tabhold）都必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D6200_MUT || '';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let css = rd('custom-tab-bar/index.wxss');
if (MUT === 'norule') css = css.replace(/\.aib\.kbhide \{[^}]*\}/, '');
if (MUT === 'nonone') css = css.replace('.aib.kbhide { animation: none;', '.aib.kbhide {');
// 极简层叠判定：同一属性后写的、优先级高的赢；动画声明（animation 且 fill 含 both/forwards）压住一切普通声明
function rules(src) {
  const out = []; const re = /([^{}]+)\{([^}]*)\}/g; let m, i = 0;
  while ((m = re.exec(src.replace(/\/\*[\s\S]*?\*\//g, '')))) { m[1].split(',').forEach(sel => out.push({ sel: sel.trim(), body: m[2], i: i++ })); }
  return out;
}
function spec(sel) { return (sel.match(/\./g) || []).length; }
function matches(sel, cls) { const need = (sel.match(/\.[A-Za-z0-9_-]+/g) || []).map(s => s.slice(1)); return /^(\.[A-Za-z0-9_-]+)+$/.test(sel) && need.every(c => cls.indexOf(c) >= 0); }
function opacityOf(cls) {
  const rs = rules(css).filter(r => matches(r.sel, cls));
  const anim = rs.filter(r => /animation:\s*[^;]*\bboth\b/.test(r.body) && !/animation:\s*none/.test(r.body));
  const lastNone = rs.filter(r => /animation:\s*none/.test(r.body)).sort((a, b) => spec(b.sel) - spec(a.sel) || b.i - a.i)[0];
  const animActive = anim.length && !(lastNone && (spec(lastNone.sel) > Math.max.apply(null, anim.map(r => spec(r.sel))) || (spec(lastNone.sel) === Math.max.apply(null, anim.map(r => spec(r.sel))) && lastNone.i > Math.max.apply(null, anim.map(r => r.i)))));
  if (animActive) return 1;   // 入场动画 to{opacity:1} 填充，压住普通声明
  const op = rs.filter(r => /(^|[;\s])opacity:\s*[0-9.]+/.test(r.body)).sort((a, b) => spec(b.sel) - spec(a.sel) || b.i - a.i)[0];
  return op ? Number(op.body.match(/(?:^|[;\s])opacity:\s*([0-9.]+)/)[1]) : 1;
}
const wx = rd('custom-tab-bar/index.wxml');
ok(/class="aib [^"]*\{\{kb \|\| hide \? 'kbhide' : ''\}\}"/.test(wx), '问AI 小人吃 hide 类（kbhide）');
['aib anim kbhide', 'aib anim lt kbhide', 'aib down anim kbhide', 'aib down kbhide'].forEach(c => {
  ok(opacityOf(c.split(' ')) === 0, '算出来的不透明度＝0：' + c);
});
ok(opacityOf(['aib', 'anim']) === 1 && opacityOf(['aib', 'down']) === 0.62, '没藏时照旧：正常 1、暂不可用 .62（不改外观）');
ok(/\.aib\.kbhide \{[^}]*pointer-events: none/.test(css), '藏起时不可点');
// 确认卡（loss-confirm）：开着就挂 tabhold，计数与 sheet 共用，最后一个收起才放出来
let lc = rd('components/loss-confirm/index.js');
if (MUT === 'nohold') lc = lc.replace(/observers: \{[^\n]*\n/, '');
ok(/tabhold\.js'\)\.hold\(this\)/.test(lc) && /tabhold\.js'\)\.release\(this\)/.test(lc), '确认卡开着挂 hold、收起 release');
ok(/detached: function \(\) \{ require\('\.\.\/\.\.\/utils\/tabhold\.js'\)\.release\(this\)/.test(lc), '确认卡被卸也 release，不留死锁的隐藏');
const TH = require(path.join(R, 'utils/tabhold.js'));
const tb = { data: {}, setData(o) { Object.assign(this.data, o); } };
global.getCurrentPages = () => [{ getTabBar: () => tb }];
const a = {}, b = {};
TH.hold(a); TH.hold(a); ok(tb.data.hide === true && tb.__sheetN === 1, '重复 hold 只计一次');
TH.hold(b); TH.release(a); ok(tb.data.hide === true, '另一个还开着时不放出来');
TH.release(b); ok(tb.data.hide === false && tb.__sheetN === 0, '最后一个收起才放出来');
TH.release(b); ok(tb.__sheetN === 0, '多余 release 不减成负数');
// 宿主页清单：浮动问AI 只在「本岗第一页签＋看板」出现。逐宿主确认其半屏／弹窗都会藏
const hosts = [
  ['pages/stock/index.wxml', 'pages/stock/index.js', '看板（库管／物采／业务经理／运维首页，客户现货也挂在这个槽）'],
  ['components/pg-approve/index.wxml', null, '领导审批（planexport 槽内模块）'],
  ['components/pg-approve/index.wxml', null, '领导审批原页'],
  ['components/pg-spot/index.wxml', null, '客户现货（stock 槽内模块）'],
  ['pages/customer/index.wxml', null, '客户现货原页']
];
hosts.forEach(([w, j, name]) => {
  const x = rd(w);
  const overlays = (x.match(/<(sheet|xsheet)\s/g) || []).length;
  ok(overlays === 0 || /sheet/.test(rd(w.replace(/index\.wxml$/, 'index.json'))), name + '：半屏壳已登记');
});
const sheetJs = rd('components/sheet/index.js');
ok(/vis\(v\) \{ if \(v\) \{ this\._tbHold\(\)/.test(sheetJs), 'sheet 组件挂上即藏页签条和问AI（宿主不用手工调）');
const st = rd('pages/stock/index.js');
['kpiSheet', 'fsShow', 'dpAddOpen', 'dpTrendOpen'].forEach(k => ok(new RegExp(k).test(st) && /_tabHide\(true\)/.test(st), '看板页 ' + k + ' 弹层开着调 _tabHide(true)'));
console.log(fail ? 'd6200 红 ' + fail : 'd6200 全绿'); process.exit(fail ? 1 : 0);
