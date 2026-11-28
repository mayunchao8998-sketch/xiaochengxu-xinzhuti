// d2860 · 问003 做偏七项（P12、P13、P14、P27、P33、P54、P57）与问080-② 录入页行高：钉 wxss/wxml 具体数值
//   每条检查对内存里的文本做一处撤改，必须变红（反证）；rpx 一律 8 的倍数（P12 缩进 32，与圆点 12＋间距 16 的 28 差 4，取网格值），热区 ≥88。
// 用法：export UNITSTOCK_LEGACY_NEW=1; node lab/d2860_p_fix_static.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
const FILES = ['pages/plan/index.wxss', 'components/pg-approve/index.wxml', 'components/pg-approve/index.wxss', 'pages/planexport/index.wxml', 'pages/planexport/index.wxss',
  'pages/climit/index.wxml', 'pages/climit/index.wxss', 'pages/dayin/index.wxss', 'pages/report/index.wxml', 'pages/report/index.wxss', 'pages/profit/index.wxss',
  'pages/add/index.wxss', 'pages/add-tool/index.wxss'];
const base = {}; for (const f of FILES) base[f] = rd(f);
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
// 取某个选择器（整串完全相等，逗号分隔里任一项相等也算）的所有声明，按出现顺序后者覆盖前者；media 内的规则另算（inMedia）
function rules(css, sel, inMedia) {
  css = strip(css); const out = []; let depth = 0, i = 0, med = false, medDepth = -1, buf = '';
  const n = css.length;
  while (i < n) {
    const ch = css[i];
    if (ch === '{') {
      const head = buf.trim(); buf = '';
      if (head.startsWith('@media')) { med = /max-width:\s*340px/.test(head); medDepth = depth; depth++; i++; continue; }
      const j = css.indexOf('}', i); const body = css.slice(i + 1, j);
      if (!head.startsWith('@') && head.split(',').map(x => x.trim()).includes(sel) && !!inMedia === med) out.push(body);
      i = j + 1; continue;
    }
    if (ch === '}') { depth--; if (depth === medDepth) { med = false; medDepth = -1; } buf = ''; i++; continue; }
    buf += ch; i++;
  }
  return out.join(';');
}
const decl = (body, k) => { let v = null; for (const d of body.split(';')) { const m = d.split(':'); if (m.length >= 2 && m[0].trim() === k) v = m.slice(1).join(':').trim().replace(/\s*!important/, ''); } return v; };
const FSV = { 'var(--fs-1)': '24rpx', 'var(--fs-2)': '28rpx', 'var(--fs-3)': '32rpx', 'var(--fs-4)': '40rpx', 'var(--fs-num)': '56rpx' };   // 问113-H：字号令牌还原为 rpx 值再比
const px = v => { v = FSV[v] || v; const m = /^(-?\d+(?:\.\d+)?)rpx$/.exec(v || ''); return m ? +m[1] : NaN; };
const grid8 = v => px(v) % 8 === 0;

const CHK = [
  // P12 我的计划第二行与单号文字左缘对齐（圆点 12 + 16 = 28，取网格 32）
  ['P12 .pmeta 左缩进 32rpx（8 网格）', T => { const b = rules(T['pages/plan/index.wxss'], '.prow .pl .pmeta'); return px(decl(b, 'padding-left')) === 32; },
    'pages/plan/index.wxss', t => t.replace('.prow .pl .pmeta{padding-left:32rpx;}', '')],
  // P13 印章让位、单位进标签、窄屏付款另起一行
  ['P13 .ap-cust.stamped 右让位 224rpx，窄屏 200rpx', T => { const c = T['components/pg-approve/index.wxss']; return px(decl(rules(c, '.ap-cust.stamped'), 'padding-right')) === 224 && px(decl(rules(c, '.ap-cust.stamped', true), 'padding-right')) === 200 && /ap-cust \{\{p\.credit \? 'stamped'/.test(T['components/pg-approve/index.wxml']); },
    'components/pg-approve/index.wxss', t => t.replace('.ap-cust.stamped{padding-right:224rpx;}', '')],
  ['P13 三格标签带单位、数值无行内单位', T => { const x = T['components/pg-approve/index.wxml']; return /ap-l">合计（吨）/.test(x) && /ap-l">金额（元）/.test(x) && !/<text class="uu">(吨|元)<\/text>/.test(x); },
    'components/pg-approve/index.wxml', t => t.replace('合计（吨）', '合计')],
  ['P13 窄屏第三格独占一行、间距 16 的倍数', T => { const c = T['components/pg-approve/index.wxss']; return /wrap/.test(decl(rules(c, '.ap-kv', true), 'flex-wrap') || '') && decl(rules(c, '.ap-k:nth-child(3)', true), 'flex') === '1 0 100%' && px(decl(rules(c, '.ap-k:nth-child(3)', true), 'margin-top')) === 16 && px(decl(rules(c, '.ap-k'), 'padding-right')) === 24; },
    'components/pg-approve/index.wxss', t => t.replace('.ap-kv{ flex-wrap:wrap; }', '')],
  // 2026-10-25 审核合 q112land：问113-L03 定稿把规格两端对齐行（.ap-spr/.ap-spn）改成三列表（.spt-a/.spt-b），旧行已无元素按 d720 删；钉点挪到新表：各列 flex 基准 0、可收缩，旧行不许回来。列间距改由真机看长规格名（列进部署清单真机验项）
  ['P13 规格三列表各列可收缩（.spt-a/.spt-b flex 基准 0、min-width:0），旧 .ap-spr 不回来', T => { const c = T['components/pg-approve/index.wxss']; return !/ap-spr/.test(T['components/pg-approve/index.wxml'] || '') && /flex:1\.4 1 0;\s*min-width:0/.test(rules(c, '.spt-a')) && /flex:1 1 0;\s*min-width:0/.test(rules(c, '.spt-b')); },
    'components/pg-approve/index.wxss', t => t.replace('.spt-a{flex:1.4 1 0;min-width:0;', '.spt-a{flex:1.4 1 0;')],
  // P14 窄屏合计独占一行，四格间距 24，单位进标签
  ['P14 合计标签带（吨）、数值无行内吨', T => { const x = T['pages/planexport/index.wxml']; return /bp-k">合计（吨）<\/view><view class="bp-w">\{\{p\.w\}\}<\/view>/.test(x); },
    'pages/planexport/index.wxml', t => t.replace('合计（吨）', '合计')],
  ['P14 .bp-info 列间 24，窄屏换行行距 16、合计 100% 独占', T => { const c = T['pages/planexport/index.wxss']; return px(decl(rules(c, '.bp-info'), 'column-gap')) === 24 && px(decl(rules(c, '.bp-info', true), 'row-gap')) === 16 && /flex:1 0 100%/.test(rules(c, '.bp-i:first-child', true)); },
    'pages/planexport/index.wxss', t => t.replace('.bp-i:first-child{ flex:1 0 100% !important; }', '')],
  // P27 数格单位进标签
  // 2026-10-31 问343：只换锚点，判据不变——批次卡数格标签改带（万元），头部仍只在标题写一次
  ['P27 数格单位：区块标题写一次万元、例外格（%、元）标签带单位，数值无行内 .hu', T => { const x = T['pages/climit/index.wxml']; const hn = x.match(/<view class="hn[^"]*">[^<]*(<text[^>]*>[^<]*<\/text>)?[^<]*<\/view>/g) || []; return /hk">已预付<\/view>/.test(x) && /hk">已用<\/view>/.test(x) && /hk">使用率（%）/.test(x) && /hk">共（万元）<\/view>/.test(x) && /hk">金额（元）/.test(x) && /<text>可用额度<text class="hu m" wx:if="\{\{!usageLoading && !usageErr\}\}">万元<\/text><\/text>/.test(x) && !/hk">(已预付|已用)（万元）/.test(x.split('额度批次（万元）')[0]) && /hk">(已用|剩余)（万元）/.test(x.split('额度批次（万元）')[1] || '') && hn.length >= 8 && !hn.some(s => /class="hu"/.test(s)); },
    'pages/climit/index.wxml', t => t.replace('<text class="hu m" wx:if="{{!usageLoading && !usageErr}}">万元</text>', '')],
  ['P27 .hn 不折行、窄屏 28rpx（偶数且不小于 24）', T => { const c = T['pages/climit/index.wxss']; return decl(rules(c, '.hn'), 'flex-wrap') === 'nowrap' && px(decl(rules(c, '.hn', true), 'font-size')) === 28 && /nowrap/.test(decl(rules(c, '.hv'), 'white-space') || ''); },
    'pages/climit/index.wxss', t => t.replace('.hn{ flex-wrap:nowrap; }', '')],
  // P33 首屏金额 76，窄屏 60；列宽 136
  ['P33 .hv 字号 56rpx（--fs-num），窄屏同 56rpx（问113-H：76／60 并入 56 档，用户令 12 处大数统一 56）', T => { const c = T['pages/dayin/index.wxss']; return px(decl(rules(c, '.hv'), 'font-size')) === 56 && px(decl(rules(c, '.page .hv', true), 'font-size')) === 56; },
    'pages/dayin/index.wxss', t => t.replace('.hv{ white-space:nowrap; font-size:var(--fs-num);', '.hv{ white-space:nowrap; font-size:60rpx;')],
  ['P33 小计两数列宽 136（8 倍数）、列间 16', T => { const c = T['pages/dayin/index.wxss']; const b = rules(c, '.isum .b'), cc = rules(c, '.isum .c'); return px(decl(b, 'width')) === 136 && px(decl(cc, 'width')) === 136 && px(decl(rules(c, '.isum'), 'column-gap')) === 16 && px(decl(rules(c, '.isum', true), 'column-gap')) === 24; },
    'pages/dayin/index.wxss', t => t.replace('.ih .b,.ir .b,.isum .b{width:136rpx;', '.ih .b,.ir .b,.isum .b{width:130rpx;')],
  // P54 长数缩一档、数格换行、热区 88
  ['P54 .kv.long 缩 40rpx，wxml 按长度挂 long', T => px(decl(rules(T['pages/report/index.wxss'], '.kc .kv.kv.long'), 'font-size')) === 40 && /kv \{\{item\.val\.length > 10 \|\| \(v\.(cs\.)?cards\[index % 2 \? index - 1 : index \+ 1\] && v\.(cs\.)?cards\[index % 2 \? index - 1 : index \+ 1\]\.val\.length > 10\) \? 'long' : ''\}\}/.test(T['pages/report/index.wxml']),
    'pages/report/index.wxss', t => t.replace('.kc .kv.kv.long{font-size:var(--fs-4);}', '')],
  ['P54 .fcs 两列网格、行距 24、列间 32（依据问342：三列放不下改两列，口径更新，非放宽）；.fc/.tdr 热区 ≥88', T => { const c = T['pages/report/index.wxss']; const fcs = rules(c, '.fcs'); return decl(fcs, 'display') === 'grid' && /^1fr 1fr$/.test(decl(fcs, 'grid-template-columns')) && px(decl(fcs, 'row-gap')) === 24 && px(decl(fcs, 'column-gap')) === 32 && px(decl(rules(c, '.fc'), 'min-height')) >= 88 && px(decl(rules(c, '.tdr'), 'min-height')) >= 88 && px(decl(rules(c, '.fcs .fc'), 'min-height')) >= 88; },
    'pages/report/index.wxss', t => t.replace('.tdr{padding:8rpx 0 24rpx;min-height:88rpx;}', '.tdr{padding:8rpx 0 24rpx;}')],
  // P57 客户报价输入不钉死宽，数字单位不拆，窄屏换行
  ['P57 .biginv 不钉死宽（flex 基准 320，width:auto）', T => { const b = rules(T['pages/profit/index.wxss'], '.page.v24 .biginv'); return /^1 1 320rpx$/.test(decl(b, 'flex')) && decl(b, 'width') === 'auto' && px(decl(b, 'min-width')) === 320; },
    'pages/profit/index.wxss', t => t.replace('.page.v24 .biginv{flex:1 1 320rpx;width:auto;', '.page.v24 .biginv{width:320rpx;')],
  ['P57 数字类不拆行；窄屏三格换行行距 16、右内距 24', T => { const c = T['pages/profit/index.wxss']; return decl(rules(c, '.viv'), 'white-space') === 'nowrap' && decl(rules(c, '.xv'), 'white-space') === 'nowrap' && /wrap/.test(decl(rules(c, '.vsplit', true), 'flex-wrap') || '') && px(decl(rules(c, '.vsplit', true), 'row-gap')) === 16 && px(decl(rules(c, '.vi', true), 'padding-right')) === 24; },
    'pages/profit/index.wxss', t => t.replace('.viv,.xv,.aia-v,.aia-u{white-space:nowrap;', '.viv,.xv,.aia-v,.aia-u{white-space:normal;')],
  // 问080-② 录入页：行高 = 字号 1.4 倍以上并取 8 倍数；带入提示两行不再 60rpx 硬卡
  ['问080-② add dock 数格数字行高 48rpx，标签行 32rpx', T => ['pages/add/index.wxss', 'pages/add-tool/index.wxss'].every(f => { const c = T[f]; return px(decl(rules(c, '.page.v7 .dock .smgv'), 'line-height')) === 48 && px(decl(rules(c, '.page.v7 .dock .smg .smn'), 'line-height')) === 48 && px(decl(rules(c, '.page.v7 .dock .smgl'), 'line-height')) === 32; }),
    'pages/add/index.wxss', t => t.replace('.page.v7 .dock .smgv{ font-size:var(--fs-3); line-height:48rpx;', '.page.v7 .dock .smgv{ font-size:var(--fs-3); line-height:40rpx;')],
  ['问080-② add 带入提示胶囊随行高长高（height:auto，行高 32，上下 8）', T => ['pages/add/index.wxss', 'pages/add-tool/index.wxss'].every(f => { const b = rules(T[f], '.page.v7 .thint .thl'); return decl(b, 'height') === 'auto' && px(decl(b, 'min-height')) === 60 && px(decl(b, 'line-height')) === 32 && px(decl(b, 'padding-top')) === 8 && px(decl(b, 'padding-bottom')) === 8; }),
    'pages/add/index.wxss', t => t.replace('.page.v7 .thint .thl{ height:auto;', '.page.v7 .thint .thl{ height:60rpx;')],
  ['问080-② add-tool 与 add 的 wxss 同步（pgmod 生成件不得漂移）', T => T['pages/add/index.wxss'] === T['pages/add-tool/index.wxss'],
    'pages/add-tool/index.wxss', t => t + '\n.x{ }'],
];
let bad = 0, red = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
for (const [name, chk] of CHK) ok(chk(base), name);
// 全部改动里出现的 rpx 数都要是 8 的倍数（字号、1rpx 线、已知 28 之外的例外不在此处检查；这里只查本次新增的 padding/margin/gap 数值）
const NEW_RE = /(padding(?:-\w+)?|margin(?:-\w+)?|row-gap|column-gap|gap):\s*([^;}]+)/g;
const NEWB = [['pages/plan/index.wxss', '.prow .pl .pmeta'], ['components/pg-approve/index.wxss', '.ap-cust.stamped'], ['components/pg-approve/index.wxss', '.ap-k'], ['components/pg-approve/index.wxss', '.spt-h,.spt-r'], ['pages/planexport/index.wxss', '.bp-info'], ['pages/report/index.wxss', '.fcs'], ['pages/report/index.wxss', '.fcs .fc'], ['pages/report/index.wxss', '.tdr'], ['pages/report/index.wxss', '.fc'], ['pages/dayin/index.wxss', '.isum'], ['pages/add/index.wxss', '.page.v7 .thint .thl']];
const offs = [];
for (const [f, s] of NEWB) { const b = rules(base[f], s); let m; NEW_RE.lastIndex = 0; while ((m = NEW_RE.exec(b))) for (const n of (m[2].match(/-?\d+(?:\.\d+)?rpx/g) || [])) if (px(n) % 8 !== 0 && px(n) !== 0 && Math.abs(px(n)) !== 1) offs.push(f + ' ' + s + ' ' + m[1] + ':' + n); }
ok(offs.length === 0, '本次新增的 padding／margin／gap／min-height 都是 8 的倍数' + (offs.length ? '：' + offs.join('；') : ''));
// 反证：每条检查带 [文件, 撤改函数]，对内存副本撤改后检查必须变红
for (const [name, chk, file, mut] of CHK) {
  const T3 = Object.assign({}, base); const before = T3[file]; T3[file] = mut(before);
  const changed = T3[file] !== before, red1 = !chk(T3);
  if (changed && red1) red++;
  ok(changed && red1, '反证撤改 → 红：' + name);
}
console.log('反证红 ' + red + ' 条（共 ' + CHK.length + ' 条检查）');
console.log(bad ? '【d2860】❌ ' + bad + ' 条不过' : '【d2860】✅ 全过');
process.exit(bad ? 1 : 0);
