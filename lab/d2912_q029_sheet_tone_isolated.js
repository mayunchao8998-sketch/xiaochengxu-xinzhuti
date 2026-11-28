// -*- coding: utf-8 -*-
// d2912 · 问029 退改：sheet 组件的青瓷头靠自己的 tone 属性，不靠 styleIsolation 把宿主样式放进来
//   ① sheet 的 json 不得有 styleIsolation 为 apply-shared 或 shared；② 不传 tone 时 .sheet 的类名与改前（起点 6e6fb09e）逐组合相同；
//   ③ 除 report 页两处外，没有任何使用方传 tone；④ sheet wxss 起点部分逐字不变，新增规则的选择器全带 tone-（不传 tone 的方不受影响）；⑤ report 页样式不再留 .cer 宿主类。
//   反证：逐条撤修再跑自己，必须全红（退出码非 0 且不是 3）。用法：node lab/d2912_q029_sheet_tone_isolated.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2912_MUT ? JSON.parse(process.env.D2912_MUT) : null;
const ROOT = path.join(__dirname, '..'), BASE = '6e6fb09e', SH = 'miniprogram/components/sheet/';
const rd = f => {
  let t = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (MUT && MUT.file === f) { if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到：' + f); process.exit(3); } t = t.split(MUT.from).join(MUT.to); }
  return t;
};
const base = f => { const q = cp.spawnSync('git', ['show', BASE + ':' + f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }); if (q.status !== 0) { console.log('读不到起点 ' + f); process.exit(3); } return q.stdout; };
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('不通过：' + m); } };
// ① json
{ const j = rd(SH + 'index.json'); let o = {}; try { o = JSON.parse(j); } catch (e) {}
  ok(o.component === true && !('styleIsolation' in o) && !/apply-shared|"shared"/.test(j), '1 sheet 的 json 无 styleIsolation（apply-shared／shared 都不许）：' + j.replace(/\s+/g, ' ')); }
// ② 类名逐组合相同
const clsExpr = w => { const m = /<view class="(sheet \{\{neutral[^"]*)" wx:if="\{\{vis\}\}"/.exec(w); return m && m[1]; };
const evalCls = (expr, d) => expr.replace(/\{\{([^}]*)\}\}/g, (_, e) => { with (d) { return String(eval(e)); } });   // eslint-disable-line no-with
{ const ne = clsExpr(rd(SH + 'index.wxml')), be = clsExpr(base(SH + 'index.wxml'));
  ok(!!ne && !!be, '2 取得 .sheet 类名表达式');
  let same = 0, tot = 0, diff = '';
  const B = ['neutral', 'show', 'out', 'lite', 'pull', 'tall'];
  for (let m = 0; ne && be && m < 64; m++) for (const tone of [undefined, '']) {
    const d = {}; B.forEach((k, i) => { d[k] = !!(m >> i & 1); }); const nd = Object.assign({}, d, { tone });
    const x = evalCls(ne, nd), y = evalCls(be, Object.assign({}, d)); tot++;
    if (x === y) same++; else if (!diff) diff = JSON.stringify(x) + ' ≠ ' + JSON.stringify(y);
  }
  ok(tot === 128 && same === tot, '2b 不传 tone（undefined／空串）128 种组合类名与改前逐字相同：' + same + '/' + tot + ' ' + diff);
  ok(ne && /tone-cer/.test(evalCls(ne, { neutral: true, show: true, out: false, lite: false, pull: false, tall: false, tone: 'cer' })), '2c 传 tone="cer" 才出 tone-cer 类'); }
// ③ 使用方
{ const out = cp.spawnSync('grep', ['-rl', '<sheet', 'miniprogram'], { cwd: ROOT, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
  const users = out.filter(f => /\.wxml$/.test(f)), withTone = users.filter(f => /<sheet[^>]*\btone=/.test(rd(f)) || /<sheet[^>]*\btone=/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  ok(users.length >= 30, '3 找到使用方 ' + users.length + ' 个');
  // 问1081-46-16：问805（750ddcdd4，规格批次半屏面板不透明暖白）授权 specbatch 传 tone="solid"；白名单＝report 页＋specbatch 且 specbatch 的值只许 solid，再多一处、值不对都红
  const TONE_OK = ['miniprogram/components/specbatch/index.wxml', 'miniprogram/pages/report/index.wxml'];
  const toneOk = (list, spec) => list.slice().sort().join() === TONE_OK.join() && /<sheet[^>]*\btone="solid"/.test(spec);
  const sbTxt = fs.readFileSync(path.join(ROOT, TONE_OK[0]), 'utf8');
  ok(toneOk(withTone, sbTxt), '3b 只有 report 页与 specbatch（问805 授权，值 solid）传 tone：' + withTone.join(','));
  ok(!toneOk(withTone.concat('miniprogram/pages/x/index.wxml'), sbTxt) && !toneOk(withTone.slice(0, 1), sbTxt) && !toneOk(withTone, sbTxt.replace('tone="solid"', 'tone="cer"')), '3b 反证：多一处传 tone、少一处、specbatch 值改成 cer 都判红');
  const spot = fs.readFileSync(path.join(ROOT, 'miniprogram/components/pg-spot/index.wxml'), 'utf8');
  ok(/<sheet/.test(spot) && !/<sheet[^>]*\btone=/.test(spot), '3c 客户现货首屏（pg-spot）不传 tone');
  const rw = rd('miniprogram/pages/report/index.wxml');
  ok((rw.match(/<sheet[^>]*\btone=/g) || []).length === 1, '3d report 页只剩压库半屏传 tone（价/成本/量并入统一半屏，问094-8-08／问110 中性玻璃；其余半屏一律不传）'); }
// ④ wxss（问110-03：半屏无需加背景色，青瓷头带整段撤掉；改成更严：壳里不许有 tone 规则、青瓷色、头带底色，面板 alpha ≤ .8）
{ const nw = rd(SH + 'index.wxss').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/tone-cerf?\b/.test(nw), '4 sheet wxss 没有 tone-cer／cerf 规则（tone 属性保留，但不产生底色）');
  ok(!/rgba\(\s*(?:92|66),\s*(?:170|146),\s*(?:172|150)/.test(nw), '4b sheet wxss 没有青瓷色');
  ok(!/\.sheet-band\{[^}]*background/.test(nw), '4c 头带无底色');
  // 问111-03 落地（问116-1 审核令）后 .sheet 底改为三段白色渐变玻璃，不再是单个 rgba；判据不松：背景值里**每一个** rgba 的 alpha 都得 ≤ .8，且至少有一个、并且全是中性白（255,255,255）
  const pn = (nw.match(/\.sheet\{[^}]*\}/) || [''])[0], bg = (pn.match(/background:\s*([^;]*(?:\([^)]*\)[^;]*)*);/) || [])[1] || '';
  const als = (bg.match(/rgba\(\s*\d+,\s*\d+,\s*\d+,\s*[\d.]+\)/g) || []).map(x => x.replace(/\s/g, ''));
  const alpha = x => Number(x.match(/,([\d.]+)\)$/)[1]), white = x => /^rgba\(255,255,255,/.test(x);
  const judge = a => a.length > 0 && a.every(x => alpha(x) <= 0.8 && white(x));
  ok(judge(als), '4d 面板底每段 rgba 的 alpha ≤ .8 且为中性白：' + als.join(' '));
  ok(!judge(['rgba(255,255,255,.62)', 'rgba(255,255,255,.9)']) && !judge(['rgba(66,146,150,.5)']) && !judge([]), '4e 反证：有一段 alpha > .8、带青瓷色、取不到背景，判据都必须红'); }
// ⑤ report 页不留宿主类
{ const rs = rd('miniprogram/pages/report/index.wxss'), rw = rd('miniprogram/pages/report/index.wxml');
  ok(!/\.cer\b/.test(rs) && !/class="cer"|sd\.press \? 'cer'/.test(rw), '5 report 页不再用宿主类 .cer 影响 sheet 内部'); }
const MUTS = [
  ['1 加回 apply-shared', SH + 'index.json', '"component": true,', '"component": true, "styleIsolation": "apply-shared",'],
  ['2 改成 shared', SH + 'index.json', '"component": true,', '"component": true, "styleIsolation": "shared",'],
  ['3 类名不传 tone 也出 tone- 类', SH + 'index.wxml', "{{tone ? ' tone-' + tone : ''}}", ' tone-cer'],
  ['4 类名多一个空格', SH + 'index.wxml', "{{tone ? ' tone-' + tone : ''}}", "{{tone ? ' tone-' + tone : ''}} "],
  ['5 头带加回底色', SH + 'index.wxss', '.sheet-band{ flex:0 0 auto;', '.sheet-band{ background:#EAF1F0; flex:0 0 auto;'],
  ['6 pg-spot 传 tone', 'miniprogram/components/pg-spot/index.wxml', '<sheet', '<sheet tone="cer"'],
  ['7 青瓷加回', SH + 'index.wxss', '半屏一律中性玻璃 ==== */', '半屏一律中性玻璃 ==== */\n.sheet.tone-cer{ background:rgba(92,170,172,.34); }'],
  ['8 面板改近实白', SH + 'index.wxss', 'linear-gradient(180deg,rgba(255,255,255,.62) 0%,', 'linear-gradient(180deg,rgba(255,255,255,.95) 0%,'],
  ['9 report 页回到宿主类', 'miniprogram/pages/report/index.wxss', '/* 问029-2/3/5 半屏青瓷头带已移进', '.cer.cer .sheet{ color:red; }\n/* 问029-2/3/5 半屏青瓷头带已移进'],
];
if (!MUT) {
  console.log('d2912：通过 ' + (n - bad) + '、失败 ' + bad);
  if (bad) process.exit(1);
  let red = 0;
  for (const [nm, file, from, to] of MUTS) {
    const q = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2912_MUT: JSON.stringify({ file, from, to }) }), encoding: 'utf8' });
    const hit = q.status !== 0 && q.status !== 3; if (hit) red++; else console.log('  反证没红：' + nm + '（退出码 ' + q.status + '）');
  }
  console.log('d2912 反证 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exit(1);
} else { if (bad) process.exit(1); }
