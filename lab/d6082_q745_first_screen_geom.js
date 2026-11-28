// -*- coding: utf-8 -*-
// d6082 · 问745 空白首屏几何断言（真 wxml／wxss 展开＋无头 Chrome 量真实矩形，单位 rpx）。只加严，不删探针。
// 覆盖：全部岗位（boss／admin／sales／keeper／purchase／guest）× 375（高 812、667）和 320（高 568）× 常规与最长一组芯片。
// 一、问766：吉祥物旁的气泡已整体删除——每个岗位×视口量尺必须量不到气泡节点（.welcome .bub 为空），x735_bub.js 文件不存在；反证：往页面里塞一个气泡节点，量尺必须量到、断言必须变红。
// 二、320 与 375 同一套排版：标题、入口砖、「试着问问」（带星标）、芯片左边线都在 32rpx，右边都不出 718；入口砖三块等宽；标题单行；纵向节奏 320 与 375 逐项相等。
// 每条断言带撤修反证（把样式或让位函数改坏，断言必须变红）。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d6082_q745_first_screen_geom.js
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const G = require('./q745_geom.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const EPS = 0.6, L = 32, RMAX = 718;
const rect = r => r && ({ left: r.l, right: r.r, top: r.t, bottom: r.b, width: r.w !== undefined ? r.w : r.r - r.l, height: r.h !== undefined ? r.h : r.b - r.t });
// 对一份量尺结果做全部「布局」判据，返回失败说明数组
function layoutFails(m, tag, hasTiles) {
  const f = [];
  if (!m.title || Math.abs(m.title.l - L) > EPS) f.push(tag + ' 标题左边线 ' + (m.title && m.title.l) + ' ≠ 32');
  if (!m.title || m.title.r > RMAX + EPS) f.push(tag + ' 标题右边 ' + (m.title && m.title.r) + ' 超 718');
  if (!m.titleBox || m.titleBox.h > 73) f.push(tag + ' 标题折行，高 ' + (m.titleBox && m.titleBox.h));
  if (!m.starVis || !m.star || !(m.star.w > 0)) f.push(tag + ' 「试着问问」星标不在');
  if (!m.chh || Math.abs(m.chh.l - L) > EPS) f.push(tag + ' 「试着问问」左边线 ' + (m.chh && m.chh.l) + ' ≠ 32');
  if (m.star && Math.abs(m.star.l - L) > EPS) f.push(tag + ' 星标左边线 ' + m.star.l + ' ≠ 32');
  if (m.bar) m.chips.forEach((c, i) => { if (c.b + 16 > m.bar.t + 1e-6) f.push(tag + ' 芯片' + i + ' 底边 ' + Math.round(c.b * 10) / 10 + ' 离输入条顶 ' + Math.round(m.bar.t * 10) / 10 + ' 不足 16rpx（被输入条压住或太近）'); });
  if (m.bar && m.win && m.win.b + 16 > m.bar.t + 1e-6) f.push(tag + ' 轮播窗口底边 ' + Math.round(m.win.b * 10) / 10 + ' 离输入条顶 ' + Math.round(m.bar.t * 10) / 10 + ' 不足 16rpx');
  m.chips.forEach((c, i) => { if (Math.abs(c.l - L) > EPS) f.push(tag + ' 芯片' + i + ' 左边线 ' + c.l + ' ≠ 32'); if (c.r > RMAX + EPS) f.push(tag + ' 芯片' + i + ' 右边 ' + c.r + ' 超 718'); });
  if (hasTiles) {
    if (m.tiles.length !== 3) f.push(tag + ' 入口砖不是三块');
    else {
      const w = m.tiles.map(t => t.w); if (Math.max.apply(0, w) - Math.min.apply(0, w) > EPS) f.push(tag + ' 入口砖不等宽 ' + w.join('/'));
      if (Math.abs(m.tiles[0].l - L) > EPS) f.push(tag + ' 入口砖左边线 ' + m.tiles[0].l + ' ≠ 32');
      if (m.tiles[2].r > RMAX + EPS) f.push(tag + ' 入口砖右边 ' + m.tiles[2].r + ' 超 718');
      if (m.tiles.some(t => t.r > 750 || t.l < 0)) f.push(tag + ' 入口砖出屏');
    }
  }
  return f;
}
const rhythm = m => m.tiles.length ? [m.tiles[0].t - m.title.b, m.chh.t - m.tiles[0].b, m.chips[0].t - m.chh.b].map(x => Math.round(x * 10) / 10) : [m.chh.t - m.title.b, m.chips[0].t - m.chh.b].map(x => Math.round(x * 10) / 10);
(async () => {
  const cases = [];
  const VIEWS = G.VIEWS;
  for (const r of G.ROLES) for (const v of VIEWS) for (const long of ['boss', 'admin', 'sales'].includes(r) ? [false, true] : [false]) cases.push({ role: r, w: v.w, h: v.h, long, key: [r, v.w + 'x' + v.h, long ? '长芯片' : '常规芯片'].join('|') });
  const R = await G.measure(cases);
  for (const c of cases) {
    const m = R[c.key]; ok(m.tiles.length === 0, '问942：入口砖整体删除，量尺量不到 .went：' + c.key);
    const fl = layoutFails(m, c.key, false); fl.forEach(x => ok(false, x)); ok(!fl.length, '布局 ' + c.key);
    ok(m.bub === null && m.bubTxt === null, '没有气泡节点（.welcome .bub 量不到）：' + c.key);
  }
  // 纵向节奏：同岗位 375（812）与 320（568）逐项相等
  for (const r of G.ROLES) { const a = rhythm(R[cases.find(c => c.role === r && c.w === 375 && c.h === 812).key]), b = rhythm(R[cases.find(c => c.role === r && c.w === 320).key]); ok(JSON.stringify(a) === JSON.stringify(b), '纵向节奏 375 与 320 同一套：' + r + ' ' + a + ' / ' + b); }
  // 静态：气泡专用文件不存在，页面不再有气泡接线
  const IDXJS0 = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8'), IDXML0 = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8');
  ok(!fs.existsSync(path.join(__dirname, '../miniprogram/pages/aiask/x735_bub.js')), 'x735_bub.js 已删除');
  ok(!/x735_bub|bubLoad|bubSync|bubStop|bubTap|bubFocus|bubBlur/.test(IDXJS0) && !/bubText|bubQ|bubOk|bubTap|bubFocus|bubBlur/.test(IDXML0), '页面 js／wxml 没有气泡接线');
  // ── 撤修反证 ──
  const kk = (role, w, h) => cases.find(c => c.role === role && c.w === w && c.h === h && !c.long);
  const mutRender = async (mutate, role, w, h) => { const c = Object.assign({}, kk(role, w, h), { key: 'mut' }); const o = await G.measure([c], mutate); return o.mut; };
  // 1 气泡反证：往首屏塞一个气泡节点（真 wxml 展开后的 horb 里加 .bub），量尺必须量到它，「没有气泡」断言必须变红
  for (const [role, w, h] of [['sales', 375, 812], ['boss', 320, 568], ['guest', 375, 812]]) {
    const mBub = await mutRender(hh => { const k = hh.indexOf('class="hero'); if (k < 0) throw new Error('锚点没找到'); const t = hh.lastIndexOf('<', k); return hh.slice(0, t) + '<div class="bub"><span class="but">气泡</span></div>' + hh.slice(t); }, role, w, h);
    ok(mBub.bub !== null && !(mBub.bub === null && mBub.bubTxt === null), '反证：塞回气泡节点，量尺量得到（' + role + ' ' + w + '）');
  }
  // 2 星标：撤掉 .chs
  const mStar = await mutRender(h => h + ('<style>.welcome .chs{display:none !important}</style>'), 'guest', 320, 568);
  ok(layoutFails(mStar, 'x', false).some(x => /星标/.test(x)), '反证：去掉星标，断言变红');
  // 3 「试着问问」左边距缩 16
  const mChh = await mutRender(h => h + ('<style>.welcome .chh{position:relative;left:-16px}</style>'), 'boss', 320, 568);
  ok(layoutFails(mChh, 'x', true).some(x => /试着问问.*左边线|星标左边线/.test(x)), '反证：「试着问问」左边距缩到 16，断言变红');
  // 4 入口砖反证：塞回一块入口砖，量尺必须量到（否则「没有入口砖」断言是空的）
  const mTile = await mutRender(h => { const k = h.indexOf('class="chh'); if (k < 0) throw new Error('锚点没找到'); const t = h.lastIndexOf('<', k); return h.slice(0, t) + '<div class="went"><span>入口</span></div>' + h.slice(t); }, 'boss', 320, 568);
  ok(mTile.tiles.length === 1, '反证：塞回入口砖，量尺量得到');
  // 5 标题折行
  const mTit = await mutRender(h => h + ('<style>.welcome .hline{font-size:80px !important;line-height:100px !important}</style>'), 'boss', 320, 568);
  ok(layoutFails(mTit, 'x', true).some(x => /折行|超 718/.test(x)), '反证：标题字号放大折行，断言变红');
  // 6 芯片左边线
  const mChip = await mutRender(h => h + ('<style>.welcome .chips{position:relative;left:24px}</style>'), 'boss', 320, 568);
  ok(layoutFails(mChip, 'x', true).some(x => /芯片/.test(x)), '反证：芯片左边线偏 24，断言变红');
  // 标题一行、芯片个数：全部实测（x745_fit.nextFs／chipsFit 纯函数＋页面 fitWelcome 接线），不估算
  const FIT = require('../miniprogram/pages/aiask/x745_fit.js');
  ok(FIT.nextFs(56, 144, 72) === 52 && FIT.nextFs(56, 72, 72) === 56 && FIT.nextFs(24, 144, 72) === 24, 'nextFs：两行缩 4rpx、一行不动、到 24rpx 下限停');
  ok(FIT.chipsFit([{ bottom: 100, height: 40 }, { bottom: 200, height: 40 }, { bottom: 300, height: 40 }], 230, 16) === 2 && FIT.chipsFit([{ bottom: 100, height: 40 }], 50, 16) === 1, 'chipsFit：底边加 16 不过输入条顶才算放得下，至少留 1 个');
  const IDXJS = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8'), IDXML = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8');
  ok(/FIT\.fitWelcome\(this/.test(IDXJS) && !/FIT\.helloFs/.test(IDXJS) && !/helloFs\s*\(/.test(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/x745_fit.js'), 'utf8')) && /class="gt hline" style="\{\{helloFs/.test(IDXML) && /tkRows \|\| 3/.test(IDXML) && !/chm/.test(IDXML.slice(IDXML.indexOf('class="welcome"'), IDXML.indexOf('class="sgent"'))), '页面接实测：fitWelcome 接上、估算函数已删、轮播窗口行数按放不下的行数出、没有「换一组」（问942）');
  // 实测结果表：标题字号（rpx）与首屏芯片个数
  const fitRows = {}; cases.forEach(c => { const m = R[c.key]; fitRows[c.role + '|' + c.w + 'x' + c.h + '|' + (c.long ? '长' : '常')] = '字号 ' + m.fitFs + 'rpx／芯片 ' + m.fitN + '/' + m.chipsAll; });
  console.log('实测标题字号与首屏芯片数：'); Object.keys(fitRows).forEach(k => console.log('  ' + k + ' → ' + fitRows[k]));
  ok(['boss', 'admin', 'sales', 'keeper', 'purchase'].every(r => { const m = R[[r, '375x812', '常规芯片'].join('|')]; return m.fitN === m.chipsAll; }), '375×812 常规芯片全部留着（4 个仍是 4 个）');
  ok(['375x812', '375x667', '320x568'].every(v => ['boss', 'admin', 'sales', 'keeper', 'purchase'].every(r => { const m = R[[r, v, '常规芯片'].join('|')]; return m.fitRows >= 1 && m.fitRows <= 3 && m.win.b + 16 <= m.bar.t + 1e-6; })), '轮播窗口 1～3 行，底边离输入条顶不足 16rpx 就少一行（实测放得下）');
  ok(layoutFails((await G.measure([Object.assign({}, kk('sales', 320, 568), { key: 'mut', fit: false })], h => h + '<style>.welcome .chips.tk{height:900px !important}</style>')).mut, 'x', false).some(x => /输入条/.test(x)), '反证：轮播窗口撑高压到输入条，断言变红');
  ok(layoutFails(await (async () => { const c = Object.assign({}, kk('boss', 375, 812), { key: 'mut' }); return (await G.measure([c], h => h + '<style>.welcome .hline{font-size:56px !important}</style>')).mut; })(), 'x', true).some(x => /折行/.test(x)), '反证：撤掉标题缩字号（固定 56rpx），断言变红');
  // ── 答完三格：320 与 375 都是一行三格、列对齐、数字同字号（320 不低于 12px＝32rpx 以上按宽折算）、数字不出格 ──
  const doneFails = (d, w) => { const f = [];
    if (!d) return ['没有找到答完数格']; const T = d.cells.map(c => c.t), W = d.cells.map(c => c.w);
    if (Math.max.apply(0, T) - Math.min.apply(0, T) > EPS) f.push('三格不在同一行 top=' + T.join('/'));
    if (Math.max.apply(0, W) - Math.min.apply(0, W) > EPS) f.push('三格不等宽 ' + W.join('/'));
    if (d.cells[0].l < L - EPS || d.cells[2].r > RMAX + EPS) f.push('三格出页边 32～718');
    if (new Set(d.gv.map(x => Math.round(x * 10))).size !== 1) f.push('三格数字字号不一致 ' + d.gv.join('/'));
    const floorRpx = 12 * 750 / w; if (d.gv[0] < floorRpx - 0.05) f.push('数字字号 ' + d.gv[0] + 'rpx 低于 12px(' + Math.round(floorRpx * 10) / 10 + 'rpx)');
    if (w === 320) {
      d.gkf.forEach((x, i) => { if (x < floorRpx - 0.05) f.push('第' + (i + 1) + '格标签字号 ' + x + 'rpx 低于 12px(' + Math.round(floorRpx * 10) / 10 + 'rpx)'); });
      d.cells.forEach((c, i) => { const dl = Math.abs(d.gk[i].l - d.gvr[i].l); if (dl > 1) f.push('第' + (i + 1) + '格标签与数字左边相差 ' + Math.round(dl * 10) / 10 + 'px，超过 1px'); });
    }
    d.cells.forEach((c, i) => { if (d.gvr[i].l < c.l - EPS || d.gvr[i].r > c.r + EPS) f.push('第' + (i + 1) + '格数字出格'); });
    return f; };
  const LONGV = ['12,345.678', '12,345.678', '12,345.678'];
  const dspec = [{ key: '375 常规数', w: 375 }, { key: '320 常规数', w: 320 }, { key: '320 长数', w: 320, vals: LONGV, small: true }, { key: '375 长数', w: 375, vals: LONGV, small: true }];
  const DR = await G.measureDone(dspec);
  dspec.forEach(c => { const f = doneFails(DR[c.key], c.w); f.forEach(x => ok(false, '答完数格 ' + c.key + '：' + x)); ok(!f.length, '答完数格 ' + c.key); });
  const dm = async (mut, spec) => (await G.measureDone([Object.assign({}, spec, { key: 'mut' })], mut)).mut;
  ok(doneFails(await dm(h => h + '<style>.page.v8.narrow .nlw .grid.fin{flex-wrap:wrap !important}.page.v8.narrow .nlw .grid.fin .gc{flex:0 0 50% !important;max-width:50% !important}</style>', dspec[1]), 320).some(x => /同一行/.test(x)), '反证：320 三格拆成两格一行，断言变红');
  ok(doneFails(await dm(h => h + '<style>.nlw .grid.fin .gc:nth-child(2) > .gv{font-size:48rpx !important}</style>'.replace(/rpx/g, 'px'), dspec[1]), 320).some(x => /字号不一致/.test(x)), '反证：中间格字号单独放大，断言变红');
  ok(doneFails(await dm(h => h + '<style>.nlw .grid.fin .gc > .gv{font-size:20px !important}</style>', dspec[1]), 320).some(x => /低于 12px/.test(x)), '反证：数字缩到 12px 以下，断言变红');
  ok(doneFails(await dm(h => h + '<style>.page.v8.narrow .nlw .grid.fin .gc > .gk{font-size:24px !important}</style>'.replace(/24px/, '10px'), dspec[1]), 320).some(x => /标签字号/.test(x)), '反证：标签缩回 10px（原 24rpx），断言变红');
  ok(doneFails(await dm(h => h + '<style>.page.v8.narrow .nlw .grid.fin .gc:nth-child(2){align-items:center !important;text-align:center !important}.page.v8.narrow .nlw .grid.fin .gc:nth-child(3){align-items:flex-end !important;text-align:right !important}.page.v8.narrow .nlw .grid.fin .gc:nth-child(2) > .gk,.page.v8.narrow .nlw .grid.fin .gc:nth-child(3) > .gk{text-align:inherit !important}</style>', dspec[1]), 320).some(x => /左边相差/.test(x)), '反证：撤回中右格居中／居右，标签与数字左边错位，断言变红');
  console.log(fail ? '❌ d6082 失败 ' + fail + ' 项（通过 ' + pass + '）' : '✅ d6082 全部通过（共 ' + pass + ' 条）');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('❌ d6082 异常', e && e.stack || e); process.exit(2); });
