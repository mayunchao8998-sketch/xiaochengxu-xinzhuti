// 问（周报表格列对不齐）全站同类：多列表格的表头行与数据行必须用同一套列类、每列固定宽、数字列不换行，
// 总宽超出时整表在 scroll-view 里横滑；状态行单行省略号、同行字号统一；价格表 .dpc（冻结区）一字不动。
// 静态检查，不渲染。覆盖：aiprio、aistats（成本日表／按功能）、monthtrial（试结表／差异清单）、opsfix/usage、
// aitrade 详情／列表／设置的状态行、inventory 的数据截至条、app.wxss 价格表。
// 反证：把任一列改回 min-width:max-content、把行改回 flex-wrap:wrap、去掉数字列 nowrap、让表头行与数据行列类不一致，
// 都必须变红（在内存里改，不碰盘上文件）。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };

// ---------- 极简 wxss 解析：展开 @media，按文件顺序给出 {items, decls} ----------
function parseCss(src) {
  src = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(src))) {
    const sel = m[1].trim(); if (sel[0] === '@') continue;
    const decls = {};
    m[2].split(';').forEach(d => { const i = d.indexOf(':'); if (i > 0) decls[d.slice(0, i).trim()] = d.slice(i + 1).trim().replace(/\s*!important/, ''); });
    rules.push({ items: sel.split(',').map(s => s.trim()).filter(Boolean), decls });
  }
  return rules;
}
const classesOf = s => (s.match(/\.([\w-]+)/g) || []).map(x => x.slice(1));
// 命中：选择器末段含 cls，且祖先段里的类都在 allowed 内（lite、页面根等变体不算）
function match(rules, cls, allowed) {
  const out = [];
  rules.forEach(r => r.items.forEach(it => {
    const parts = it.replace(/[>+~]/g, ' ').split(/\s+/).filter(Boolean);
    const last = parts[parts.length - 1].replace(/::?[\w-]+/g, '');
    if (!classesOf(last).includes(cls)) return;
    if (/::/.test(parts[parts.length - 1])) return;
    const anc = parts.slice(0, -1).join(' ');
    if (classesOf(anc).every(c => allowed.has(c)) && !/\[/.test(it)) out.push(r);
  }));
  return out;
}
const eff = (rs, prop) => { let v; rs.forEach(r => { if (r.decls[prop] !== undefined) v = r.decls[prop]; }); return v; };

// ---------- 极简 wxml 解析 ----------
function parseWxml(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '');
  const re = /<(\/?)([\w-]+)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g; let m;
  const root = { tag: '#root', cls: [], attrs: '', kids: [], parent: null }; let cur = root;
  while ((m = re.exec(src))) {
    const close = m[1] === '/', tag = m[2], attrs = m[3], self = m[4] === '/';
    if (tag === 'block') continue;
    if (close) { if (cur.parent) cur = cur.parent; continue; }
    const cm = attrs.match(/class="([^"]*)"/);
    const node = { tag, attrs, cls: cm ? cm[1].replace(/\{\{[^}]*\}\}/g, ' ').split(/\s+/).filter(Boolean) : [], kids: [], parent: cur };
    cur.kids.push(node);
    if (!self) cur = node;
  }
  return root;
}
function walk(n, f) { n.kids.forEach(k => { f(k); walk(k, f); }); }

// ---------- 单页检查 ----------
function check(cfg, wxmlSrc, wxssSrc) {
  const err = [];
  const rules = parseCss(wxssSrc);
  const tree = parseWxml(wxmlSrc);
  const boxes = []; walk(tree, n => { if (n.cls.includes('tbi')) boxes.push(n); });
  if (boxes.length < cfg.minBoxes) err.push(cfg.name + '：整表容器 .tbi 只有 ' + boxes.length + ' 个，应 ≥' + cfg.minBoxes);
  boxes.forEach((box, bi) => {
    const tag = cfg.name + ' 表' + bi + '[' + box.cls.join('.') + ']';
    const allowed = new Set(['tbi', 'tbw', 'nmg', 'th', 'tr', 'lrow', 'lhead', 'costcard', 'card', 'list', 'g3'].concat(box.cls));
    const rows = box.kids.filter(k => k.cls.some(c => cfg.rowCls.includes(c)));
    if (!rows.length) { err.push(tag + '：没找到行'); return; }
    // 1 表头行与数据行列类一致
    const sigs = rows.map(r => r.kids.filter(c => !/wx:else/.test(c.attrs)).map(c => {
      const col = c.cls.filter(x => cfg.colCls.includes(x));
      return col.length === 1 ? (cfg.alias[col[0]] || col[0]) : '?' + c.cls.join('.');
    }).join(' '));
    sigs.forEach(s => { if (s !== sigs[0]) err.push(tag + '：行列类不一致 「' + s + '」≠「' + sigs[0] + '」'); });
    if (/\?/.test(sigs[0])) err.push(tag + '：有单元格没挂列类 ' + sigs[0]);
    // 2 每列固定宽
    const used = new Set(); rows.forEach(r => r.kids.forEach(c => c.cls.forEach(x => { if (cfg.colCls.includes(x)) used.add(x); })));
    let sum = 0; const seen = {};
    used.forEach(col => {
      const rs = match(rules, col, allowed);
      const fx = eff(rs, 'flex'), w = eff(rs, 'width'), mw = eff(rs, 'min-width');
      const fm = /^0 0 (\d+)rpx$/.exec(fx || ''), wm = /^(\d+)rpx$/.exec(w || '');
      if (!fm) err.push(tag + ' 列.' + col + '：flex 不是 0 0 Nrpx（' + fx + '）');
      if (!wm) err.push(tag + ' 列.' + col + '：没有固定 width（' + w + '）');
      if (fm && wm && fm[1] !== wm[1]) err.push(tag + ' 列.' + col + '：flex 与 width 不一致');
      if (wm && (+wm[1]) % 8) err.push(tag + ' 列.' + col + '：宽 ' + wm[1] + ' 不是 8 的倍数');
      if (mw !== '0') err.push(tag + ' 列.' + col + '：min-width 不是 0（' + mw + '）');
      rs.forEach(r => { if (/max-content/.test(r.decls['min-width'] || '') && rs.indexOf(r) >= 0 && r === rs[rs.length - 1]) err.push(tag + ' 列.' + col + '：末条规则仍是 min-width:max-content'); });
      if (!cfg.alias[col] && cfg.numCls.includes(col)) {
        const innerOk = cfg.inner && cfg.inner.some(ic => eff(match(rules, ic, allowed), 'white-space') === 'nowrap');
        if (eff(rs, 'white-space') !== 'nowrap' && !innerOk) err.push(tag + ' 数字列.' + col + '：没有 white-space:nowrap');
        const right = eff(rs, 'text-align') === 'right' || eff(rs, 'align-items') === 'flex-end' || eff(rs, 'justify-content') === 'flex-end';
        if (!right) err.push(tag + ' 数字列.' + col + '：没有右对齐');
        const tab = eff(rs, 'font-variant-numeric') === 'tabular-nums' || (cfg.inner && cfg.inner.some(ic => eff(match(rules, ic, allowed), 'font-variant-numeric') === 'tabular-nums')) || (cfg.tabRow && cfg.tabRow.some(rc => eff(match(rules, rc, allowed), 'font-variant-numeric') === 'tabular-nums'));
        if (!tab) err.push(tag + ' 数字列.' + col + '：没有 tabular-nums');
      }
      if (wm) { const cn = cfg.alias[col] || col; if (seen[cn] !== undefined && seen[cn] !== +wm[1]) err.push(tag + ' 列.' + col + '：与别名列 ' + cn + ' 宽度不一致'); if (seen[cn] === undefined) sum += +wm[1]; seen[cn] = +wm[1]; }
    });
    // 3 行不许换行排
    cfg.rowCls.forEach(rc => { const v = eff(match(rules, rc, allowed), 'flex-wrap'); if (v === 'wrap' || v === 'wrap-reverse') err.push(tag + ' 行.' + rc + '：flex-wrap:' + v); });
    // 4 整表宽 ≥ 各列宽之和；超过 622rpx（屏宽扣页边与卡内边距）必须在横滑 scroll-view 里
    const bw = eff(match(rules, box.cls.filter(c => c !== 'tbi')[0] || 'tbi', allowed.add('tbi')), 'width');
    const bm = /^(\d+)rpx$/.exec(bw || '');
    if (!bm) err.push(tag + '：容器没有固定宽');
    else {
      if (+bm[1] < sum) err.push(tag + '：容器宽 ' + bm[1] + ' < 列宽之和 ' + sum);
      const inSv = box.parent && box.parent.tag === 'scroll-view' && /\bscroll-x\b/.test(box.parent.attrs);
      if (+bm[1] > 606 && !inSv) err.push(tag + '：宽 ' + bm[1] + ' 超屏但不在横滑 scroll-view 里');
    }
  });
  return err;
}

const PAGES = [
  { name: 'aiprio', wxml: 'pages/aiprio/index.wxml', wxss: 'pages/aiprio/index.wxss', rowCls: ['nmg'], colCls: ['cs', 'cl', 'ci', 'cp', 'cu', 'cb', 'cd', 'cy'], numCls: ['cp', 'cu', 'cd'], alias: {}, inner: ['nmv'], minBoxes: 5 },
  { name: 'aistats', wxml: 'pages/aistats/index.wxml', wxss: 'pages/aistats/index.wxss', rowCls: ['lrow'], colCls: ['lk', 'ln', 'lo', 'lsub'], numCls: ['ln', 'lo'], alias: { lsub: 'lo' }, tabRow: ['ln'], minBoxes: 3 },
  { name: 'monthtrial/index', wxml: 'pages/monthtrial/index.wxml', wxss: 'pages/monthtrial/index.wxss', rowCls: ['th', 'tr'], colCls: ['c0', 'c1'], numCls: ['c1'], alias: {}, minBoxes: 1 },
  { name: 'monthtrial/diff', wxml: 'pages/monthtrial/diff.wxml', wxss: 'pages/monthtrial/diff.wxss', rowCls: ['th', 'tr'], colCls: ['d0', 'd1', 'd2'], numCls: ['d1', 'd2'], alias: {}, tabRow: ['tr'], minBoxes: 1 },
  { name: 'opsfix/usage', wxml: 'pages/opsfix/usage.wxml', wxss: 'pages/opsfix/usage.wxss', rowCls: ['tr'], colCls: ['c1', 'cn'], numCls: ['cn'], alias: {}, tabRow: ['tr'], minBoxes: 4 },
];
const src = {};
PAGES.forEach(p => { src[p.name] = { wxml: rd(p.wxml), wxss: rd(p.wxss) }; });

// ---------- 正向：每张表都过 ----------
PAGES.forEach(p => {
  const e = check(p, src[p.name].wxml, src[p.name].wxss);
  ok(e.length === 0, p.name + ' 表格列对齐\n  ' + e.join('\n  '));
});

// ---------- 价格表 .dpc（app.wxss，冻结区，stock 看板首屏／客户现货首屏共用）：一字不动 ----------
{
  const app = rd('app.wxss');
  const PIN = [
    '.dpc1{ flex:1.25; font-weight:500; }',
    '.dpc2, .dpc3, .dpc4, .dpc5{ flex:1; text-align:right; }',
    '.dp-row .dpc2, .dp-row .dpc3{ color:var(--ink2); }',
    '.dp-row .dpc4, .dp-row .dpc5{ font-weight:600; color:var(--numink); }',
    '.dp-chg{ display:block; font-size:24rpx; font-weight:500; line-height:1.2; }'
  ];
  PIN.forEach(l => ok(app.includes(l), 'app.wxss 价格表（冻结区）被动过：' + l));
}

// ---------- 状态行 ----------
function statusRow(name, wxss, noteSel, textSel, btnSel, sizeBar) {
  const rules = parseCss(wxss); const all = new Set(['note', 'bad', 'stale', 'stbar', 'rf', 'stbtn', 'stt']);
  const tx = eff(match(rules, textSel, all), 'text-overflow'), nw = eff(match(rules, textSel, all), 'white-space'), mw = eff(match(rules, textSel, all), 'min-width');
  ok(tx === 'ellipsis', name + '：文字没有 text-overflow:ellipsis');
  ok(nw === 'nowrap', name + '：文字没有 white-space:nowrap');
  ok(mw === '0', name + '：文字没有 min-width:0（会把刷新钮挤出去）');
  if (btnSel) {
    const bs = eff(match(rules, btnSel, all), 'font-size'), ts = eff(match(rules, textSel, all), 'font-size') || eff(match(rules, noteSel, all), 'font-size');
    ok(bs && bs === ts, name + '：同一行字号不统一（钮 ' + bs + '，字 ' + ts + '）');
    ok(eff(match(rules, btnSel, all), 'flex') === 'none' || eff(match(rules, btnSel, all), 'flex-shrink') === '0' || /^0 0/.test(eff(match(rules, btnSel, all), 'flex') || '') , name + '：刷新钮会被挤压');
  }
}
{
  const dw = rd('pages/aitrade/detail.wxss'), lw = rd('pages/aitrade/list.wxss'), sw = rd('pages/aitrade/settings.wxss'), iw = rd('pages/inventory/index.wxss');
  statusRow('inventory 数据截至条', iw, 'stbar', 'stt', 'stbtn');
  [['detail', dw], ['list', lw], ['settings', sw]].forEach(([n, w]) => {
    ok(/\.note\s*>\s*text:first-child\{[^}]*text-overflow:ellipsis[^}]*\}/.test(w) && /\.note\s*>\s*text:first-child\{[^}]*min-width:0/.test(w), 'aitrade/' + n + '：.note 首个 text 没有省略号／min-width:0');
    ok(/\.note\{[^}]*white-space:nowrap/.test(w), 'aitrade/' + n + '：.note 没有 nowrap');
  });
  ok(/\.rf\{[^}]*font-size:var\(--fs-2\)/.test(dw) && /\.rf\{[^}]*font-size:var\(--fs-2\)/.test(lw), 'aitrade 刷新钮字号应与行内文字同为 28rpx');
  ok(!/\.note\{[^}]*overflow:hidden/.test(dw + lw + sw), '.note 不许 overflow:hidden（会切掉刷新钮的 88rpx 热区伪元素）');
  ok(/<text>加载失败，重试<\/text>/.test(rd('pages/aitrade/list.wxml')), 'aitrade/list 失败条文字应包在 <text> 里才能省略号');
  ok(/height:76rpx/.test(dw), 'detail .note 高度 76rpx 不变（单行，不再折行所以固定高度安全）');
  ok(/\.note\{[^}]*min-height:88rpx/.test(lw) && /\.note \.rf,\.more\{[^}]*height:88rpx/.test(lw), 'list .note 按问1044 定稿：行高 min-height 88rpx、刷新钮胶囊高 88rpx');
}

// ---------- 反证：在内存里改坏，必须变红 ----------
function mustRed(label, p, mutWxml, mutWxss) {
  const e = check(p, mutWxml(src[p.name].wxml), mutWxss(src[p.name].wxss));
  ok(e.length > 0, '反证未变红：' + label);
}
const id = x => x;
const P = n => PAGES.find(p => p.name === n);
mustRed('aiprio 规格列改回 min-width:max-content', P('aiprio'), id, w => w + '\n.tbi .nmc.cs{ min-width:max-content; }');
mustRed('aiprio 数字列去掉固定宽', P('aiprio'), id, w => w.replace('.tbi .nmc.cd{ flex:0 0 184rpx; width:184rpx;', '.tbi .nmc.cd{ flex:1;'));
mustRed('aiprio 行改回 flex-wrap:wrap', P('aiprio'), id, w => w + '\n.nmg{ flex-wrap:wrap; }');
mustRed('aiprio 数字列去右对齐', P('aiprio'), id, w => w.replace(/(\.tbi \.nmc\.cp\{[^}]*?) align-items:flex-end;/, '$1'));
mustRed('aiprio 数据行少一列（与表头不一致）', P('aiprio'), x => x.replace('<view class="nmc cy"><text class="nmv">{{item.basis}}</text></view>', ''), id);
mustRed('aiprio 表头列类与数据不同', P('aiprio'), x => x.replace('<view class="nmc cu"><text class="nmk">建议 吨</text></view>', '<view class="nmc cp"><text class="nmk">建议 吨</text></view>'), id);
mustRed('aiprio 容器宽小于列宽之和', P('aiprio'), id, w => w.replace('.tbi.ta{ width:896rpx; }', '.tbi.ta{ width:600rpx; }'));
mustRed('aiprio 去掉 scroll-view', P('aiprio'), x => x.replace(/<scroll-view class="tbw"[^>]*>/g, '<view>').replace(/<\/scroll-view>/g, '</view>'), id);
mustRed('aistats 首列改回可伸缩', P('aistats'), id, w => w + '\n.tbi .lk{ flex:1 1 160rpx; width:auto; }');
mustRed('aistats 行改回 wrap', P('aistats'), id, w => w + '\n.tbi .lrow{ flex-wrap:wrap; }');
mustRed('aistats 子数格列没有固定宽', P('aistats'), id, w => w.replace('.tbi .lrow .lsub{ flex:0 0 400rpx; width:400rpx;', '.tbi .lrow .lsub{ flex:0 0 auto;'));
mustRed('aistats 数字列去 nowrap', P('aistats'), id, w => w.replace(/(\.ln\{[^}]*?)white-space:nowrap;/g, '$1').replace(/(\.tbi \.ln\{[^}]*?)white-space:nowrap;/g, '$1'));
mustRed('monthtrial/index 数字列改回 flex:1', P('monthtrial/index'), id, w => w.replace('.c1{flex:0 0 208rpx;width:208rpx;', '.c1{flex:1;'));
mustRed('monthtrial/diff 金额列改回 break-all', P('monthtrial/diff'), id, w => w + '\n.d2{ flex:1.2; min-width:0; word-break:break-all; }');
mustRed('monthtrial/diff 表头少一列', P('monthtrial/diff'), x => x.replace('<text class="d1">入账期间</text>', ''), id);
mustRed('opsfix/usage 行改回 wrap', P('opsfix/usage'), id, w => w + '\n.tr{ flex-wrap:wrap; }');
mustRed('opsfix/usage 数字列改回 width:auto', P('opsfix/usage'), id, w => w + '\n.cn{ width:auto; flex:none; min-width:128rpx; }');
mustRed('opsfix/usage 数字列去 nowrap', P('opsfix/usage'), id, w => w.replace('padding-left:16rpx;box-sizing:border-box;white-space:nowrap;font-variant-numeric', 'padding-left:16rpx;box-sizing:border-box;font-variant-numeric'));

console.log(fail ? '失败 ' + fail + ' 项，通过 ' + pass : 'd3771 通过 ' + pass + ' 项');
process.exit(fail ? 1 : 0);
