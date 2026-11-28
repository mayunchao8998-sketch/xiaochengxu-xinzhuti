// d2510 · 问062/063 站：青瓷与胶囊落地自检（静态读 wxss，不开浏览器）
// 2026-11-01 续合并3 裁定：库存排序 .scap 已改挂共享 .segt/.segi（问329 灰轨道＋白玻璃选中），不再是青瓷 SEC 选择器；该项移到 d4012（第 11 处站点＋segt 容器断言）钉，spec 里去掉 .scap。
// 查：①落地范围内每个选择器按种类（主胶囊 PRI／次胶囊 SEC／只换色 A）带着标准配方；
//     ②青瓷 rgba 不透明度 ≤ .45；青瓷底上不出现白字；
//     ③主次胶囊都有 ::after 亮边（.lite 下由 --af:none 关掉）；
//     ④落地块里没有 !important；aitrade/detail 顶块 .headc 维持深色；
//     ⑤app.wxss 主胶囊默认底为青瓷且 .lite 降级也是青瓷、深青字。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
const spec = JSON.parse(fs.readFileSync(path.join(__dirname, 'd2510_celadon_spec.json'), 'utf8'));
let FAIL = 0; const ok = (c, m) => { if (!c) { FAIL++; console.log('  ❌ ' + m); } return c; };
const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, m => ' '.repeat(m.length));
function rules(t) { const s = strip(t), out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(s))) out.push({ sel: m[1].split(',').map(x => x.trim()), body: m[2] }); return out; }
const CYK = 'rgba(92,170,172,.34)', WHK = 'rgba(252,252,250,.92)', WHITE = /^(#fff(fff)?|#fdfbf7|#fefcf8|var\(--ondark\)|rgba\(255,255,255,[^)]*\))$/i;
const decl = (body, k) => { const r = [...body.matchAll(new RegExp('(?:^|;)\\s*' + k + '\\s*:\\s*([^;]+)', 'g'))]; return r.length ? r[r.length - 1][1].trim() : ''; };
// 2026-10-18 集成合并问001 K 批：K 定稿把青瓷配方收成 app.wxss token。主胶囊 PRI 只认 var(--kbp)（其 --kgp 须原样含标准 CYK .34），只换色 A 另认选中档 var(--kbs)；
// 字色另认 var(--kink)（须等于 #1f5a5c）。token 定义本身在下面逐条钉死，任何一处改松都红；判据不放宽。
const APP0 = fs.readFileSync(path.join(ROOT, 'app.wxss'), 'utf8').replace(/\s/g, '');
const tokv = k => { const m = APP0.match(new RegExp('--' + k + ':([^;{}]+)')); return m ? m[1] : ''; };
ok(tokv('kgp').startsWith('linear-gradient(158deg,' + CYK + '0%,rgba(66,146,150,.17)52%'), 'app.wxss --kgp 应为标准青瓷配方');
ok(/^var\(--ksn\),var\(--khp\),var\(--krh\),var\(--kgp\)$/.test(tokv('kbp')), 'app.wxss --kbp 应叠在 --kgp 青瓷上');
ok(/^var\(--ksn\),var\(--khp\),var\(--krh\),var\(--kgs\)$/.test(tokv('kbs')), 'app.wxss --kbs 应叠在 --kgs 青瓷上');
ok(/^linear-gradient\(158deg,rgba\(92,170,172,\.(\d+)\)0%,rgba\(66,146,150,\.\d+\)52%/.test(tokv('kgs')) && [...tokv('kgs').matchAll(/rgba\((?:92,170,172|66,146,150),([.\d]+)\)/g)].every(m => parseFloat(m[1]) <= 0.45), 'app.wxss --kgs 应为青瓷且不透明度 ≤ .45');
ok(/^#1f5a5c$/i.test(tokv('kink')), 'app.wxss --kink 应为 #1f5a5c');
const KTOK = kind => kind === 'A' ? /(?:^|;)background:var\(--kb[ps]\)(?:;|$)/ : /(?:^|;)background:var\(--kbp\)(?:;|$)/;
ok(/^#1f5a5c$/i.test(tokv('cel-11')), 'app.wxss --cel-11 应为 #1f5a5c（问113-F1：字色改引 var(--cel-11)，值不变）');
// 问1028／问1061-02 起青底字统一深灰：var(--cel-ink)，其令牌值在下面钉死为 #4A4F4E，令牌一动即红
ok(/^#4A4F4E$/i.test(tokv('cel-ink')), 'app.wxss --cel-ink 应为 #4A4F4E（青底字统一深灰，问1061-02）');
// 问1305-146：问1028 定「青底字一律深灰 #4A4F4E」，青瓷底字色认 #4A4F4E；仍不认任何别的色（#1f5a5c 旧值保留兼容未改处）
const INK = c => String(c).toLowerCase() === '#4a4f4e' || c === '#1f5a5c' || c === 'var(--kink)' || c === 'var(--cel-11)' || c === 'var(--cel-ink)';
// 问1044 起部分按钮改中性液态玻璃胶囊：背景 var(--g1)（须同时带 sh-glass 阴影层，不许裸色块），不再带青瓷／白玻璃配方，也不再要 ::after 亮边
const NEU = b => /(?:^|;)background:var\(--g1\)(?:;|$)/.test(b) && b.includes('var(--sh-glass)');
// 退役判定的前提（问1081-38-16）：该类名在整个 miniprogram 源码（wxml／wxss／js／wxs／json）里一处都没有，才许放过；返回仍出现的文件清单
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const SRC = walk(ROOT).filter(x => /\.(wxml|wxss|js|wxs|json)$/.test(x)).map(x => [x, fs.readFileSync(x, 'utf8')]);
const srcHits = cls => SRC.filter(([, t]) => new RegExp('(^|[^\\w-])' + cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\w-])').test(t)).map(([x]) => path.relative(ROOT, x));
ok(srcHits('bbtn').length === 0, '源码里确实没有 .bbtn（库存半屏 .bbtn 整组已删，退役放过的前提）');
ok(srcHits('stbtn').length > 0, '自检：srcHits 能找到仍在用的类名（防扫描器失灵而全放过）');
let n = 0;
for (const [f, items] of Object.entries(spec)) {
  const t = fs.readFileSync(path.join(ROOT, f), 'utf8'), R = rules(t);
  for (const [s, kind] of items) {
    n++;
    const hit = R.filter(r => r.sel.includes(s)), af = R.filter(r => r.sel.includes(s + '::after') || r.sel.includes(s + '::before'));
    // 问968 起库存半屏的 .bbtn 整组已随页面删除：选择器在该页 wxss／wxml 里都找不到才算已退役；仍在源码里却无规则则照旧红
    if (hit.length === 0) { const cls = s.replace(/^\./, '').split('.')[0]; const left = srcHits(cls); if (ok(left.length === 0, `${f} ${s} 没有规则却仍在源码里出现（${left.slice(0, 3).join('、')}）：不算退役`)) { console.log('  退役 ' + f + ' ' + s + '（全 miniprogram 源码 wxml／wxss／js 已无 ' + cls + '）'); } continue; }
    const want = kind === 'SEC' ? WHK : CYK;
    const good = hit.filter(r => { const b = r.body.replace(/\s/g, ''); return b.includes(want) || (kind !== 'SEC' && KTOK(kind).test(b)) || NEU(b); });
    if (!ok(good.length > 0, `${f} ${s}（${kind}）没有标准${kind === 'SEC' ? '白玻璃' : '青瓷'}底`)) continue;
    const g = good[good.length - 1], neu = NEU(g.body.replace(/\s/g, ''));
    const col = decl(g.body, 'color');
    if (kind === 'PRI' || kind === 'A') ok(INK(col), `${f} ${s} 青瓷底字色应为 #1f5a5c，实为 ${col || '未设'}`);
    if (kind === 'SEC') ok(!col || col === '#3E5A4A' || col === '#6B6F73' || !WHITE.test(col), `${f} ${s} 白玻璃底字色异常 ${col}`);
    // 问1081-38-16：NEU 也要查亮边——要么保留标准亮边（::before／::after 带 display:var(--af,block)），要么显式 display:none 关掉；不许因为是中性玻璃就整条跳过
    if (neu) ok(af.some(r => /display:var\(--af,block\)/.test(r.body) || /(?:^|;)\s*display:none/.test(r.body)), `${f} ${s}（NEU）::before／::after 亮边既没保留也没显式关掉`);
    if (kind !== 'A' && !neu) ok(af.some(r => (/aiask|unitstock|wxtask|stock\/|customer/.test(f) ? /inset 8rpx 0 8rpx -6rpx/ : /box-shadow:var\(--ke[pc]\)/).test(r.body) && r.body.includes('display:var(--af,block)')), `${f} ${s} 缺 ::after 亮边`);
    // 热区 ::after（top:-NNrpx 外扩）不得被亮边占用：有热区的选择器，亮边必须走 ::before，且主规则不得 overflow:hidden 裁掉热区
    const hz = R.filter(r => r.sel.includes(s + '::after') && /(?:^|;)\s*top:-\d+rpx/.test(r.body));
    if (hz.length) {
      ok(!R.some(r => r.sel.includes(s + '::after') && /box-shadow:var\(--ke[pc]\)/.test(r.body)), `${f} ${s} 有热区 ::after，亮边不得占用 ::after`);
      ok(!/overflow:\s*hidden/.test(g.body), `${f} ${s} 有热区 ::after，落地块不得 overflow:hidden`);
    }
    ok(!/!important/.test(g.body), `${f} ${s} 落地块带了 !important`);
  }
  // 青瓷底不得配白字、不透明度 ≤ .45
  for (const r of R) {
    const bg = r.body;
    if (/var\(--kb[psf]\)/.test(bg)) { const c = decl(bg, 'color'); ok(!c || !WHITE.test(c), `${f} ${r.sel[0]} 青瓷 token 底配白字 ${c}`); }
    if (!/rgba\((92,170,172|66,146,150),/.test(bg)) continue;
    for (const m of bg.matchAll(/rgba\((?:92,170,172|66,146,150),([.\d]+)\)/g)) ok(parseFloat(m[1]) <= 0.45, `${f} ${r.sel[0]} 青瓷不透明度 ${m[1]} > .45`);
    const c = decl(bg, 'color'); ok(!c || !WHITE.test(c), `${f} ${r.sel[0]} 青瓷底配白字 ${c}`);
  }
}
// 换钉（J10 定稿，提交 24f7ac21）：aiask .wkh「待核」是琥珀状态胶囊，不再是白玻璃次胶囊 SEC，从 spec 摘出，改为单独钉死琥珀配方：
//   须为琥珀玻璃底（250,236,196）、字 #7A5A12、仍有 ::after 亮边、.lite 降级为实心琥珀 #F6E7BC 且 --af 不由它开、不得青瓷或白字、无 !important
{ const R = rules(fs.readFileSync(path.join(ROOT, 'pages/aiask/index.wxss'), 'utf8'));
  const main = R.filter(r => r.sel.includes('.wkh')), af = R.filter(r => r.sel.includes('.wkh::after')), lt = R.filter(r => r.sel.includes('.page.v8.lite .wkh'));
  ok(main.length > 0 && main.some(r => r.body.includes('rgba(250,236,196,') && decl(r.body, 'color') === '#7A5A12' && !/!important/.test(r.body) && !/rgba\((92,170,172|66,146,150),/.test(r.body)), 'aiask .wkh 待核应为琥珀玻璃胶囊（J10 定稿）');
  ok(af.some(r => /inset 8rpx 0 8rpx -6rpx/.test(r.body) && r.body.includes('display:var(--af,block)')), 'aiask .wkh 缺 ::after 亮边');
  ok(lt.some(r => /background:#F6E7BC/.test(r.body.replace(/\s/g, ''))), 'aiask .wkh .lite 降级应为琥珀 #F6E7BC'); }
// 换钉（问164 去卡片化／问168 选项 pick-list，10-29 用户令）：aiask .rt 重答、.chip 跟问行、.excap 导出行、.q .bt2 已由胶囊改为无底扁平文字行/行内链接，
//   不再属白玻璃次胶囊 SEC，从 spec 摘出，改为钉死「扁平」：主规则不得带背景、圆角、边框、阴影，.q .bt2 规则与节点均不得回来
{ const R = rules(fs.readFileSync(path.join(ROOT, 'pages/aiask/index.wxss'), 'utf8')), W = fs.readFileSync(path.join(ROOT, 'pages/aiask/index.wxml'), 'utf8');
  const flatBody = b => !/(?:^|;)\s*border-radius\s*:/.test(';' + b) && !/(?:^|;)\s*background(?:-image)?\s*:\s*(?!none|transparent)/.test(';' + b) && !/backdrop-filter/.test(b);
  const body = s => (R.filter(r => r.sel.includes(s))[0] || { body: 'border-radius:1px' }).body;
  ok(['.rt', '.chip', '.excap'].every(s => flatBody(body(s))), 'aiask .rt／.chip／.excap 应为无底扁平行（问164／168）');
  ok(!R.some(r => r.sel.some(x => /\.q \.bt2/.test(x)) && !/^\s*$/.test(r.body)), 'aiask .q .bt2 规则已随去卡片化移除，不得回来');
  ok(!/class="bt2"/.test(W), 'aiask wxml 不得再有卡内按钮 .bt2');
  ok(!flatBody('border-radius:999rpx;background:#fff') && !flatBody('background:rgba(1,2,3,.3)'), '反证：带圆角或背景的规则 → 扁平检查会失败'); }
// aitrade/detail 顶块不动
const dt = rules(fs.readFileSync(path.join(ROOT, 'pages/aitrade/detail.wxss'), 'utf8'));
const hc = dt.filter(r => r.sel.includes('.headc'));
ok(hc.length > 0 && hc.every(r => !/rgba\((92,170,172|66,146,150),/.test(r.body)), 'aitrade/detail .headc 顶块应维持深色，不得换青瓷');
// app.wxss 公共-1
const app = fs.readFileSync(path.join(ROOT, 'app.wxss'), 'utf8'), AR = rules(app);
const lite = AR.filter(r => r.sel.includes('.lite') && r.body.includes('--pbg:'));
ok(lite.length > 0 && lite.every(r => r.body.replace(/\s/g, '').includes(CYK)), 'app.wxss .lite 的 --pbg 应为青瓷');
ok(lite.every(r => /--af:none/.test(r.body)), 'app.wxss .lite 应关掉亮边 --af:none');
const pubs = AR.filter(r => r.sel.includes('.v1.v1 .dbtn.in') && /--pbg:/.test(r.body));
ok(pubs.some(r => (r.body.includes(CYK) || /--pbg:var\(--g1\)/.test(r.body)) && INK(decl(r.body, 'color'))), 'app.wxss 主胶囊 --pbg 应为青瓷或中性玻璃 var(--g1)，且字 #4A4F4E／#1f5a5c');
const ext = AR.filter(r => r.sel.includes('.vb3.vb3 .btn') && /--pbg:/.test(r.body) && (r.body.includes(CYK) || /--pbg:var\(--g1\)/.test(r.body)));
ok(ext.length > 0 && INK(decl(ext[0].body, 'color')), 'app.wxss 按钮扩展块主按钮 --pbg 应为青瓷且字 #1f5a5c');
// 问267-6 定稿：aistats 分段 .seg 改走全局 segt／segi（灰轨道＋白玻璃选中），页内 .seg 只剩间距，不再带白玻璃底（原 SEC 钉死改指定稿值）
{
  const segW = fs.readFileSync(path.join(ROOT, 'pages/aistats/index.wxml'), 'utf8'), segS = fs.readFileSync(path.join(ROOT, 'pages/aistats/index.wxss'), 'utf8');
  const segOk = (w, c) => /class="seg segt"/.test(w) && /class="s segi /.test(w) && rules(c).filter(r => r.sel.includes('.seg')).every(r => !/background|box-shadow/.test(r.body));
  ok(segOk(segW, segS), 'pages/aistats 分段走 segt／segi，页内 .seg 不带底和阴影');
  ok(!segOk(segW.replace(/segt/g, 'x'), segS) && !segOk(segW, segS + '\n.seg{ background:rgba(252,252,250,.92); }'), '撤修反证：去掉 segt 或页内 .seg 加回白玻璃底，则判据转红');
}
// 2026-11-02 问469：G03 卡动作行 .shcap 整行删除，spec 摘出 .shcap .cap；改钉「不存在」（更严）：wxml 无 shcap、wxss 无 .shcap .cap 规则；反证＝把它加回则判据转红
{
  const W = fs.readFileSync(path.join(ROOT, 'pages/aiask/index.wxml'), 'utf8'), S = strip(fs.readFileSync(path.join(ROOT, 'pages/aiask/index.wxss'), 'utf8'));
  const gone = (w, c) => !/class="[^"]*\bshcap\b/.test(w) && !/\.shcap\s+\.cap\b/.test(c);
  ok(gone(W, S), 'aiask 旧 .shcap .cap 胶囊行不得回来（问469 已删）');
  ok(!gone(W + '<view class="shcap"></view>', S) && !gone(W, S + '\n.shcap .cap{ color:red; }'), '撤修反证：把 .shcap 行或 .shcap .cap 规则加回，则判据转红');
}
console.log(FAIL ? `d2510 FAIL ${FAIL} 项（共查 ${n} 个选择器）` : `d2510 全绿：${n} 个选择器均带标准青瓷／胶囊配方`);
process.exit(FAIL ? 1 : 0);
// 10-29 审核换钉：问168 定稿把旧选项胶囊 .cand 换成 pick-list「无底无线的行」，spec 摘出 .cand；改为钉死：.cand 不得回到 aiask，pick-list 行不得带底、边框、阴影。
{
  const W = fs.readFileSync(path.join(ROOT, 'pages/aiask/index.wxml'), 'utf8'), S = strip(fs.readFileSync(path.join(ROOT, 'pages/aiask/index.wxss'), 'utf8'));
  ok(!/class="[^"]*\bcand\b(?!2)/.test(W) && !/(^|[^\w-])\.cand(?![\w-])/.test(S), 'aiask 旧 .cand 胶囊不得回来（问168 换 pick-list）');
  const P = strip(fs.readFileSync(path.join(ROOT, 'pages/aiask/components/pick-list/index.wxss'), 'utf8'));
  ok(!/background|border|box-shadow/.test(P), 'pick-list 行须无底无线（问168 定稿）');
  ok(/\.sendb\{[^}]*background:var\(--kbp\)/.test(S.replace(/\s/g, '')), 'aiask .sendb 须为 K 系列标准青瓷主档 var(--kbp)');
  if (FAIL) { console.log(`d2510 FAIL ${FAIL} 项（含换钉追加）`); process.exitCode = 1; }
}
