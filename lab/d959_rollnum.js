// d959 V2 丙 05 数字翻滚（盘点表 05；用户 10-05 定做）：components/roll-num 逻辑与挂载面。
//   A 组件逻辑（桩 Component/setTimeout 跑真 index.js）：首次显示不翻；变了只翻变化的位、右位先动错 70ms；
//     「—」等无数字一边不翻；.lite 不翻直接末值；同屏超 12 位直接末值；翻完回纯文字；卸载清计时与计数。
//   B 样式：过渡只在 @media (prefers-reduced-motion:no-preference) 里；只动 transform；等宽数字。
//   C 挂载面：planapprove／detail／settle 数格（吨数、金额、件数）用 roll-num；pg-approve、pg-settle 由 pgmod 同步；
//     看板 stock、客户现货 customer／pg-spot、闻喜库 wxtask／millstock 不挂。
// 用法：node lab/d959_rollnum.js（无参数跑全部并自带反证）
require('./rep_gate');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '..'), M = path.join(R, 'miniprogram');
const MUT = process.env.D959_MUT || '';
const rd = (p) => fs.readFileSync(path.join(M, p), 'utf8');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } else if (!MUT) console.log('✓ ' + m); };

// ── A 逻辑 ──
let js = rd('components/roll-num/index.js');
if (MUT === 'lite') js = js.rg('|| this.data.lite ?', '?');
if (MUT === 'cap') js = js.rg('inflight + p.cnt > 12', 'false');
function load() {
  let def; const timers = []; let tid = 0;
  const sb = {
    Component: (d) => { def = d; },
    setTimeout: (f, ms) => { const id = ++tid; timers.push({ id, f, ms }); return id; },
    clearTimeout: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
  };
  new Function('Component', 'setTimeout', 'clearTimeout', js)(sb.Component, sb.setTimeout, sb.clearTimeout);
  const mk = (lite) => {
    const inst = { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.assign(this.data, o); } };
    inst.data.lite = !!lite;
    Object.keys(def.methods).forEach((k) => { inst[k] = def.methods[k].bind(inst); });
    inst.set = (v) => def.observers.v.call(inst, v);
    inst.detach = () => def.lifetimes.detached.call(inst);
    return inst;
  };
  const tick = () => { const t = timers.shift(); if (t) t.f(); return t; };
  return { mk, tick, timers };
}
{
  const E = load();
  const a = E.mk(false);
  a.set('12.340');
  ok(a.data.s === '12.340' && a.data.cells === null && !E.timers.length, '首次显示直接末值，不翻');
  a.set('12.395');
  const c = a.data.cells;
  ok(a.data.s === '12.395' && Array.isArray(c) && c.length === 6, '值变了：逐格拆位（含小数点）');
  const ch = c.filter((x) => x.d && x.ch);
  ok(ch.length === 2 && ch.map((x) => x.k).join() === '2,1' && c.filter((x) => x.d).every((x) => x.y === x.f && !x.go), '只翻变化的两位，起点停在旧数字');
  ok(c[2].d === 0 && c[2].c === '.', '小数点不翻');
  E.tick();
  ok(a.data.cells.filter((x) => x.d).every((x) => x.y === x.t) && a.data.cells.filter((x) => x.go).length === 2, '下一拍各位落到新数字，变化位才挂过渡');
  ok(E.timers.length === 1 && E.timers[0].ms === 760 + 2 * 70 + 80, '翻完时长 760ms＋右位先动错 70ms');
  E.tick();
  ok(a.data.cells === null && a.data.s === '12.395', '翻完回纯文字末值');
  a.set('—');
  ok(a.data.cells === null && a.data.s === '—', '读不到的「—」直接显示，不翻');
  a.set('8.000');
  ok(a.data.cells === null && a.data.s === '8.000', '从「—」变回数字也不翻');
  const L = E.mk(true);
  L.set('100'); L.set('250');
  ok(L.data.cells === null && L.data.s === '250', '.lite 直接末值，不翻');
  const big = E.mk(false), big2 = E.mk(false), big3 = E.mk(false);
  big.set('111111'); big.set('999999');
  big2.set('111111'); big2.set('999999');
  big3.set('11'); big3.set('99');
  ok(Array.isArray(big.data.cells) && Array.isArray(big2.data.cells) && big3.data.cells === null && big3.data.s === '99', '同屏正在翻的位数超 12 直接末值');
  big.detach(); big2.detach();
  big3.set('55');
  ok(Array.isArray(big3.data.cells), '卸载后计数归还');
}

// ── B 样式 ──
let css = rd('components/roll-num/index.wxss');
if (MUT === 'media') css = css.rg('@media (prefers-reduced-motion:no-preference){', '@media all{');
const media = (() => { const i = css.indexOf('@media (prefers-reduced-motion:no-preference){'); if (i < 0) return ''; let d = 0; for (let j = css.indexOf('{', i); j < css.length; j++) { if (css[j] === '{') d++; else if (css[j] === '}') { d--; if (!d) return css.slice(i, j + 1); } } return ''; })();
const outside = css.replace(media, '').replace('.lite .st.ch, .lite .st{ transition:none !important; }', '');   // 2026-10-19 P094：.lite 的 transition:none 是关过渡、不是加过渡
ok(/transition:transform 760ms cubic-bezier\(\.2,\.8,\.2,1\)/.test(media), '过渡 760ms、只动 transform，写在减弱动态效果的反面媒体块里');
ok(!/transition|animation/.test(outside), '媒体块外没有过渡／动画（减弱动态效果下直接末值）');
ok(/font-variant-numeric:tabular-nums/.test(css) && /\.dg\{[^}]*overflow:hidden/.test(css), '等宽数字、位格裁切');
const wx = rd('components/roll-num/index.wxml');
ok(/<view class="rn on \{\{lite \? 'lite' : ''\}\} \{\{mo\}\}" wx:if="\{\{cells\}\}">/.test(wx) && /<text wx:else>\{\{s\}\}<\/text>\s*$/.test(wx), '不翻时就是一段纯文字');

const appWxss = rd('app.wxss');
ok(/\.lite\.mo-mid\s*\{/.test(appWxss) && /\.page\.mo-low /.test(appWxss) && /function motionCls\(\)[^}]*'mo-'/.test(rd('utils/lite.js')), '动效三档类 mo-mid／mo-low 在样式与 motionCls 里都在');

// ── C 挂载面 ──
const USE = {
  'components/pg-approve/index': ['<roll-num v="{{p.w}}" />', '<roll-num v="{{p.amt}}" />'],
  'pages/detail/index': ['<roll-num v="{{plan.weight}}" />', '<roll-num v="{{plan.review.amt}}" />'],
  'pages/settle/index': ['<roll-num v="{{r.qty}}" />', '<roll-num v="{{r.ourQty}}" />'],
};
const files = {};
for (const p of Object.keys(USE).concat(['pages/planapprove/index', 'pages/add-tool/pg-settle/index', 'pages/stock/index', 'pages/customer/index', 'components/pg-spot/index', 'pages/wxtask/index', 'pages/millstock/index']))
  files[p] = { x: rd(p + '.wxml'), j: rd(p + '.json') };
if (MUT === 'frozen') files['pages/customer/index'].x += '<roll-num v="{{x}}" />';
for (const p of Object.keys(USE)) {
  ok(USE[p].every((u) => files[p].x.includes(u)) && /"roll-num": "\/components\/roll-num\/index"/.test(files[p].j), p + '：数格挂 roll-num 并登记组件');
}
ok(!/roll-num/.test(files['pages/planapprove/index'].x) && /<pg-approve /.test(files['pages/planapprove/index'].x) && files['components/pg-approve/index'].x.includes('<roll-num v="{{p.w}}" />') && files['pages/add-tool/pg-settle/index'].x.includes('<roll-num v="{{r.qty}}" />'), 'pg-approve／pg-settle 同步');
if (!MUT) ok(cp.spawnSync('python3', ['lab/pgmod.py', '--check'], { cwd: R }).status === 0, 'pgmod --check 一致');
for (const p of ['pages/stock/index', 'pages/customer/index', 'components/pg-spot/index', 'pages/wxtask/index', 'pages/millstock/index'])
  ok(!/roll-num/.test(files[p].x + files[p].j), p + '：不挂（看板首屏／客户现货冻结、闻喜库不动）');

if (MUT) { console.log(bad ? 'RED' : 'GREEN'); process.exit(0); }
console.log('\n══ 反证 ══');
for (const k of ['lite', 'cap', 'media', 'frozen']) {
  const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D959_MUT: k }), encoding: 'utf8' });
  const red = /RED\s*$/.test((r.stdout || '').trim());
  if (!red) bad++;
  console.log((red ? '✓ ' : '✗ ') + k + ' 改坏后' + (red ? '报红' : '没报红') + (red ? '' : '：' + (r.stdout + r.stderr).trim().split('\n').slice(-2).join(' | ')));
}
console.log(bad ? '✗ d959 有 ' + bad + ' 处' : '✅ d959 全过');
process.exit(bad ? 1 : 0);
