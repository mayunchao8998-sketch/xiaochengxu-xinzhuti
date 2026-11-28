// d1410 · Pe2 路 P019 胶囊按钮材质（危险红玻璃、禁用灰玻璃、按下深一层）与 P090② 主按钮扫光压回弹扩到全站（lab/v2btnx.py → app.wxss「V2 按钮扩展」段）
// 静态核：每个点名的页根挂标记类、按钮类在 wxml 里；段里有该选择器的材质（主/次/红/灰）、按下深一层、扫光压回弹，且在 prefers-reduced-motion:no-preference 内；.lite 降级帧齐；
//   add 坞 .save.off 保持 .55 透明度（规格 14 号）；冻结面（stock、wxtask、millstock、customer、pg-spot）不进；生成器与 app.wxss 一致。
// 自带反证：末尾逐个变异，每个必须红。D1410_ROOT 可指向另一份仓。
const fs = require('fs'), cp = require('child_process'), path = require('path');
const R = process.env.D1410_ROOT || path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 2026-10-10 P019（wp6）：按压、禁用、缩放的值照定稿换了一档，断言同步；v2btnx.py --check 在 f6018c59 就已不一致（生成器过时，app.wxss 手改）
// 页 → {P 主, S 次, D 危险, O 禁用}（选择器与 lab/v2btnx.py 的表同口径，这里独立写一遍当对照）
const T = [
  ['pages/approve/index.wxml', { P: ['.acts>.pass', '.rs-foot>.pass', '.rs-ok'], D: ['.acts>.deny:not(.c1go)', '.rs-ok.red'], O: ['.rs-ok.off', '.pass.off'] }],
  ['pages/aistats/index.wxml', { P: ['.qbtn.main', '.aubtn'], S: ['.qbtn.ghost'], O: ['.aubtn.off'] }],
  ['pages/opsfix/plan.wxml', { P: ['.btn'], O: ['.btn.off'] }],
  ['pages/opsfix/merge.wxml', { P: ['.btn'], D: ['.btn.danger'], O: ['.btn.off'] }],
  ['pages/opsfix/phone.wxml', { P: ['.btn'], O: ['.btn.off'] }],
  ['pages/opsfix/transfer.wxml', { P: ['.btn'], D: ['.btn.danger'], O: ['.btn.off'] }],
  ['pages/detail/index.wxml', { P: ['.actconfirm-btn.primary'], S: ['.actconfirm-btn.cancel'], D: ['.actconfirm-btn.danger', '.btn.ghost.red-text', '.fixsub.rej'], O: ['.abtn.off', '.fixsub.off'] }],
  ['pages/register/index.wxml', { D: ['.go.dgr'], O: ['.submit.off', '.go.off'] }],
  ['pages/binder/index.wxml', { D: ['.save.dg'], O: ['.save.off'] }],
  ['pages/climit/index.wxml', { O: ['.save.off'] }],
  ['pages/sfc/index.wxml', { O: ['.save.off'] }],
  ['pages/plan/index.wxml', { O: ['.pbtn.off'] }],
  ['pages/planexport/index.wxml', { O: ['.pbtn.off'] }],
  ['components/pg-approve/index.wxml', { D: ['.pbtn.rej'], O: ['.pbtn.off'] }],
  ['pages/add-tool/sheets/arrival-sheet/index.wxml', { O: ['.dbtn.off'] }],
  ['pages/add-tool/sheets/inbound-hold-sheet/index.wxml', { O: ['.ihok.off', '.ihno.off'] }],
  ['pages/add-tool/sheets/saleinvoice-sheet/index.wxml', { O: ['.fb.off'] }],
  ['pages/saleinvoice/index.wxml', { O: ['.fb.off'] }],
  ['pages/request/index.wxml', { O: ['.save.off'] }],
  ['pages/reqverify/index.wxml', { O: ['.b.off'] }],
  ['pages/aiask/index.wxml', { O: ['.dtsub.off'] }],
  ['pages/mine/index.wxml', { O: ['.fixsub.off'] }],
];
// pgmod 拷贝：根上的标记类要和源页一致，才吃得到同一份材质
const COPY = [['pages/pickup-tool/index.wxml', 'pages/planexport/index.wxml'], ['pages/add-tool/pg-plan/index.wxml', 'pages/plan/index.wxml'], ['components/pg-approve/index.wxml', 'components/pg-approve/index.wxml']];

function parse(text) {   // 平铺规则：{sel[], body, media}
  const out = []; let i = 0, media = '';
  text = text.replace(/\/\*[\s\S]*?\*\//g, '');
  while (i < text.length) {
    const b = text.indexOf('{', i); if (b < 0) break;
    const head = text.slice(i, b).trim();
    if (head.startsWith('@media')) { media = head; i = b + 1; continue; }
    if (head.startsWith('@keyframes')) { let d = 1, j = b + 1; while (d) { if (text[j] === '{') d++; else if (text[j] === '}') d--; j++; } i = j; continue; }
    const e = text.indexOf('}', b);
    if (e < 0) break;
    const after = text.slice(i, b);
    if (!head && text[b - 1] !== undefined) { i = b + 1; continue; }
    out.push({ sel: head.split(',').map(s => s.trim()), body: text.slice(b + 1, e), media });
    i = e + 1;
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] === '}') { media = ''; i++; }
  }
  return out;
}
const rootMark = wx => { const m = wx.match(/<(?:view|sheet)[^>]*class="((?:v\d+|vb\d+)) [^"]*\{\{lite \? 'lite' : ''\}\}/); return m ? m[1] : ''; };
const allMarks = wx => [...wx.matchAll(/<(?:view|sheet)[^>]*class="((?:v\d+|vb\d+)) [^"]*\{\{lite \? 'lite' : ''\}\}/g)].map(m => m[1]);

function checks(app, wxOf) {
  const o = [], t = (c, m) => o.push([!!c, m]);
  const A = app.indexOf('/* ==V2 按钮扩展 begin'), Z = app.indexOf('/* ==V2 按钮扩展 end== */');
  t(A > 0 && Z > A, 'app.wxss 有 V2 按钮扩展段');
  if (!(A > 0 && Z > A)) return o;
  const R_ = parse(app.slice(A, Z));
  const has = (sel, pred, inMedia) => R_.some(r => r.sel.includes(sel) && !!r.media === !!inMedia && pred(r.body) && (!inMedia || /no-preference/.test(r.media)));
  for (const [file, d] of T) {
    const wx = wxOf(file), mk = rootMark(wx);
    t(mk, file + ' 根上有页标记类（' + mk + '）');
    if (!mk) continue;
    const m = '.' + mk + '.' + mk + ' ';
    for (const s of [...(d.P || []), ...(d.S || []), ...(d.D || []), ...(d.O || [])]) {
      const cls = [...s.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(x => x[1]);
      t(cls.every(c => wx.includes(c)), file + ' wxml 里有 ' + s);
    }
    for (const s of d.P || []) {
      const k = m + s;
      t(has(k, b => /position:relative/.test(b) && /overflow:hidden/.test(b)), k + ' 主胶囊材质');
      t(has(k + '::after', b => /mask-image/.test(b)), k + ' 主胶囊高光层');
      // 问1044（用户「1044通过」，35b300c30）：主胶囊统一中性玻璃，底 --g1、字深灰 --cel-ink；按下深一层＝换 --g3（白度更低一档），.lite 帧按下回 --g1；不再有青瓷渐变与深绿实心
      t(has(k, b => /--pbg:var\(--g1\);--psh:var\(--g2\);--ts:none;color:var\(--cel-ink\)/.test(b)), k + ' 主胶囊底＝中性玻璃 g1、深灰字');
      t(has(k + ':active', b => /--pbg:var\(--g3\);--psh:var\(--g2\);--ts:none;color:var\(--cel-ink\)/.test(b) && !/rgba\(92,170,172|#34463C/.test(b)), k + ' 按下深一层');
      t(has('.lite.lite' + k + ':active', b => /--pbg:var\(--g1\)/.test(b) && !/#34463C|rgba\(92,170,172/.test(b)), k + ' 按下 .lite 帧');
      t(has(k, b => /transition:transform 440ms/.test(b), true), k + ' 压回弹（no-preference 内）');
      t(has(k + ':active', b => /transform:var\(--fx,scale\(\.97\)\)/.test(b), true), k + ' 按下缩放 .lite 走 --fx');
      t(has(k + '::before', b => /translateX\(300%\) skewX\(-18deg\)/.test(b) && /display:var\(--af,block\)/.test(b), true), k + ' 扫光层（.lite 走 --af）');
      t(has(k + ':active::before', b => /translateX\(-140%\)/.test(b), true), k + ' 按下扫光扫过');
    }
    for (const s of d.S || []) {
      const k = m + s;
      t(has(k, b => /position:relative/.test(b) && /var\(--sbg/.test(b)), k + ' 次胶囊材质');
      t(has(k + ':active', b => /scale\(\.97\)/.test(b) && /transform 120ms cubic-bezier\(\.2,0,0,1\)/.test(b), true), k + ' 次钮按下回弹（no-preference 内）');
    }
    for (const s of d.D || []) {
      const k = m + s;
      // 问1044：危险钮＝中性玻璃 g1 ＋红字（不做实心红块）；.lite 帧换 g3；按下 g1／.lite 按下 g3
      t(has(k, b => /--pbg:var\(--g1\);--psh:var\(--g2\);--ts:none;color:var\(--red\)/.test(b) && !/rgba\(150,72,58/.test(b)) && has(k, b => /position:relative/.test(b)), k + ' 红玻璃');
      t(has('.lite.lite' + k, b => /--pbg:var\(--g3\);[^}]*color:var\(--red\)/.test(b) && !/#7C4338/.test(b)), k + ' 红玻璃 .lite 帧');
      t(has(k + ':active', b => /--pbg:var\(--g1\);[^}]*color:var\(--red\)/.test(b) && !/rgba\(112,46,36/.test(b)), k + ' 红玻璃按下深一层');
      t(has('.lite.lite' + k + ':active', b => /--pbg:var\(--g3\);[^}]*color:var\(--red\)/.test(b) && !/#5E2F27/.test(b)), k + ' 红玻璃按下 .lite 帧');
      t(has(k, b => /transition:transform 440ms/.test(b), true), k + ' 危险钮压回弹（no-preference 内）');
      t(has(k + '::before', b => /translateX\(300%\)/.test(b), true), k + ' 危险钮扫光层');
    }
    for (const s of d.O || []) {
      const k = m + s;
      // 问1044：禁用＝中性玻璃 g3、无阴影、深灰字；非 .lite 帧末尾 opacity:1 盖过页内 .off 的降透明度；不再是实心灰
      t(has(k, b => /--pbg:var\(--g3\);--psh:none;--ts:none;color:var\(--cel-ink\)/.test(b) && /opacity:1;$/.test(b.trim()) && !/rgba\(160,168,164/.test(b)), k + ' 灰玻璃（不降透明度）');
      t(has('.lite.lite' + k, b => /--pbg:var\(--g3\);--psh:none/.test(b) && !/#9AA39C/.test(b)), k + ' 灰玻璃 .lite 帧');
      t(has(k + ':active', b => /--pbg:var\(--g3\);--psh:none/.test(b) && !/rgba\(160,168,164/.test(b)), k + ' 禁用按下仍是灰玻璃');
      t(has(k + ':active', b => /transform:none/.test(b), true), k + ' 禁用不压回弹（no-preference 内）');
    }
  }
  // 段里没有 reduce 之外的动画漏网：所有 transition/transform 规则都在 no-preference 里
  t(!R_.some(r => /transition|animation/.test(r.body) && !r.media), '段内 transition / animation 全在 prefers-reduced-motion:no-preference 内');
  t(/\.lite\{--fx:none;\}/.test(app), '.lite 关位移的 --fx 变量在');
  // detail 四个根 + 确认弹层根都挂 v12，register 撤回申请带 dgr
  const dw = wxOf('pages/detail/index.wxml');
  t(allMarks(dw).filter(x => x === 'v12').length >= 5, 'detail 四个版面根与确认弹层根都挂 v12');
  t(/class="v12 actconfirm-mask \{\{lite \? 'lite' : ''\}\}"/.test(dw), 'detail 确认弹层根挂 v12 且带 lite');
  t(/class="go ghost dgr"[^>]*bindtap="cancelJoin"/.test(wxOf('pages/register/index.wxml')), 'register 撤回申请带 dgr');
  for (const [c, s] of COPY) t(rootMark(wxOf(c)) && rootMark(wxOf(c)) === rootMark(wxOf(s)), c + ' 根标记与 ' + s + ' 相同（拷贝页吃同一份材质）');
  // 例外与冻结
  t(!/\.v7\.v7 \.(dock )?\.?save\.off/.test(app.slice(A, Z)), 'add 坞 .save.off 不进灰玻璃（规格 14 号 .50）');
  t(/\.save\.off\{ opacity:\.55; \}/.test(wxOf('pages/add/index.wxss')), 'add 页 .save.off 仍 opacity:.55');
  const seg = app.slice(A, Z);
  t(!/\.(wxtask|millstock|cu-|stock)/.test(seg.replace(/\.v33\.v33 /g, '')) && !/pg-spot|\.hero|\.sjhero/.test(seg), '段内没有 stock / 闻喜库 / 客户现货选择器');
  return o;
}

console.log('d1410 按钮材质与动效全站扩展');
const wxOfReal = f => rd('miniprogram/' + f);
const app0 = rd('miniprogram/app.wxss');
const r0 = checks(app0, wxOfReal);
for (const [c, m] of r0) if (!c || process.env.D1410_V) ok(c, m);
ok(r0.every(x => x[0]), '全部点名项通过（共 ' + r0.length + ' 项）');
ok(cp.spawnSync('python3', ['lab/v2btnx.py', '--check'], { cwd: R }).status === 0, 'v2btnx.py --check：段与生成器一致');
console.log('变异（每个必须红）');
const muts = [
  ['删整段', a => a.replace(/\/\* ==V2 按钮扩展 begin[\s\S]*?end== \*\//, '')],
  ['opsfix merge 危险钮去掉', a => a.split('.vb4.vb4 .btn.danger').join('.vb4.vb4 .zz')],
  ['detail 确认弹层危险钮去掉', a => a.split('.v12.v12 .actconfirm-btn.danger').join('.v12.v12 .zz')],
  ['灰玻璃改回降透明度', a => a.split('opacity:1;}').join('opacity:.45;}')],
  ['红玻璃 .lite 帧删', a => a.split('--pbg:var(--g3);--psh:var(--g2);--ts:none;color:var(--red);').join('--pbg:var(--g1);--psh:var(--g2);--ts:none;color:var(--red);')],
  ['按下深一层删', a => a.split('--pbg:var(--g3);--psh:var(--g2);--ts:none;color:var(--cel-ink);').join('--pbg:var(--g1);--psh:var(--g2);--ts:none;color:var(--cel-ink);')],
  ['红玻璃改回实心红', a => a.split('.v21.v21 .pbtn.rej{--pbg:var(--g1);').join('.v21.v21 .pbtn.rej{--pbg:rgba(150,72,58,.99);')],
  ['主钮底改回青瓷', a => a.split('--pbg:var(--g1);--psh:var(--g2);--ts:none;color:var(--cel-ink);').join('--pbg:linear-gradient(158deg,rgba(92,170,172,.34),rgba(66,146,150,.17));--psh:var(--g2);--ts:none;color:var(--cel-ink);')],
  ['动效脱出 no-preference', a => a.replace(/(\/\* ==V2 按钮扩展 begin[\s\S]*?)@media \(prefers-reduced-motion:no-preference\)\{/, '$1@media all{')],
  ['扫光层删', a => a.split('translateX(300%) skewX(-18deg);transition:transform 900ms').join('zz')],
  ['压回弹删', a => a.split('transition:transform 440ms').join('transition:transform 100ms')],
  ['add 坞 .save.off 误入灰玻璃', a => a.replace('.vb3.vb3 .btn.off,', '.v7.v7 .save.off,.vb3.vb3 .btn.off,')],
];
for (const [n, f] of muts) ok(checks(f(app0), wxOfReal).some(x => !x[0]), '变异红：' + n);
const wmuts = [
  ['approve 根标记去掉', f => f === 'pages/approve/index.wxml' ? wxOfReal(f).replace('vb1 ', '') : wxOfReal(f)],
  ['detail 弹层根标记去掉', f => f === 'pages/detail/index.wxml' ? wxOfReal(f).replace('class="v12 actconfirm-mask', 'class="actconfirm-mask') : wxOfReal(f)],
  ['opsfix transfer 根标记去掉', f => f === 'pages/opsfix/transfer.wxml' ? wxOfReal(f).replace('vb6 ', '') : wxOfReal(f)],
  ['register 撤回申请去掉 dgr', f => f === 'pages/register/index.wxml' ? wxOfReal(f).replace(' dgr"', '"') : wxOfReal(f)],
];
for (const [n, f] of wmuts) ok(checks(app0, f).some(x => !x[0]), '变异红：' + n);
console.log(bad ? '❌ d1410 有 ' + bad + ' 处失败' : '✅ d1410 全过');
process.exit(bad ? 1 : 0);
