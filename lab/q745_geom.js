// -*- coding: utf-8 -*-
// 问745 空白首屏几何量尺：真 wxml／wxss 展开（lab/e5b_expand）＋无头 Chrome 量每个元素的真实矩形。
// 排版口径同 render_q735：rpx 一律按 750 排版（1rpx＝1px），320 窄屏＝同一排版等比缩到 640 宽（真机 rpx 随屏宽缩放），所以量到的数就是 rpx。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { pageHtml } = require('./e5b_expand'); const { ask } = require('./_q316fix');
const { launch } = require('./cdp_lib');
const ENTS = require('../miniprogram/pages/aiask/x735_ents.js');
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
// 各岗位：建议问题取服务端真表（cloudfunctions/ai/style.js SUGGEST＋知识类胶囊）；问766：吉祥物旁的气泡已整体删除，量尺里不再灌气泡数据
const STY = require('../cloudfunctions/ai/style.js');
const SG = {}; ['boss', 'admin', 'sales', 'keeper', 'purchase', 'guest'].forEach(r => { SG[r] = STY.suggestFor({ role: r }).map(x => x.label); });
const SG_LONG = ['三级螺纹 25 还剩几吨再按客户拆开看', '我这周能提哪些货分规格列出来', '本月毛利比上月多了还是少了分规格看', '各规格还能撑几天再按钢厂分开列', '今天挂牌价比昨天涨了还是跌了', '额度还剩多少按单位分开看', '最近入库有哪些批次分钢厂列出来'];   // 极端长芯片（最长一组压测）
const longest = a => a.slice().sort((x, y) => y.length - x.length)[0];
const HELLO_LONG = '这么晚还在忙，欧阳经理辛苦了';
const ROLES = ['boss', 'admin', 'sales', 'keeper', 'purchase', 'guest'];
// 视口：375 宽取 812（刘海屏）和 667（小屏）高，320 宽取 568 高（rpx 高＝pt 高×750／宽）
const VIEWS = [{ w: 375, h: 812 }, { w: 375, h: 667 }, { w: 320, h: 568 }];
function build(role, w, long, _unused, opt) {
  opt = opt || {};
  const sg = long ? SG_LONG : (SG[role] || []);
  const ents = [];   // 问942：三入口整体删除
  const data = Object.assign(ask(false, [], { role, hello: HELLO_LONG, helloFs: opt.fs || 56, small: false, chipPool: sg.map((t, i) => ({ key: 'c' + i, label: t, ask: t })), chips: sg.slice(0, opt.n || sg.length).map((t, i) => ({ key: 'c' + i, label: t, ask: t })), tkRows: opt.rows || 3, tkList: (sg.length > 3 ? sg.concat(sg.slice(0, 3)) : sg).map((t, i) => ({ tkk: 't' + i, key: 'c' + i, label: t, ask: t })), tkI: 0, wEnts: ents, fx: {}, narrow: w === 320, capR: Math.round(95 * 750 / w), sbH: 88, navH: 168, vH: 168, chipPool: sg.map((t, i) => ({ key: 'p' + i, label: t, ask: t })), dk: false }), {});
  const html = px(pageHtml('pages/aiask/index', data, false, { tpl: true, tplSh: true }));
  // 展开器按 `>` 切断 wx:if 属性，「换一组」恒显；页面真实条件是 chipPool.length > chips.length，这里照真条件补：芯片没被减就不显示
  return (opt.n && opt.n < sg.length) ? html : html + '<style>.welcome .chm{display:none !important}</style>';
}
const MEASURE = `(() => { const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const all = s => Array.from(document.querySelectorAll(s)); const one = s => document.querySelector(s);
  const tr = e => { if (!e) return null; const rg = document.createRange(); rg.selectNodeContents(e); const rs = Array.from(rg.getClientRects()); const r = rg.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, lines: new Set(rs.map(x => Math.round(x.top))).size }; };
  const bar = all('.bar').filter(e => e.getBoundingClientRect().height > 0).pop();
  return { vw: innerWidth, vh: innerHeight, title: tr(one('.welcome .hline')), titleBox: R(one('.welcome .hline')), tiles: all('.went').map(R), star: R(one('.welcome .chs')), starVis: !!one('.welcome .chs') && getComputedStyle(one('.welcome .chs')).display !== 'none', cht: tr(one('.welcome .cht')), chh: R(one('.welcome .chh')),
    win: R(one('.welcome .chips')), chips: all('.welcome .chip').map(R).filter(r => { const w = R(one('.welcome .chips')); return r.t < w.b - 1; }), chipLbl: all('.welcome .chip .cl').map(e => e.textContent.trim()), chtTxt: one('.welcome .cht') ? one('.welcome .cht').textContent.trim() : null, chipN: all('.welcome .chip').length, chipTxt: all('.welcome .chip .cl').map(tr), bub: R(one('.welcome .bub')), bubTxt: tr(one('.welcome .but')), hero: R(one('.welcome .hero')), bar: R(bar), hello: R(one('.welcome .hello')) }; })()`;
// 量一组：返回 { 'role@宽x高': 几何 }
async function measure(cases, mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q745g-')); const out = {};
  try {
    for (let i = 0; i < cases.length; i += 6) {   // 每 6 页换一个浏览器，避免长跑后卡死
      const b = await launch();
      try {
        for (const c of cases.slice(i, i + 6)) {
          // 照页面的实测流程：先标题字号（每次减 4rpx 到一行放下），再数芯片（底边离输入条顶 ≥16rpx 才算放得下），改完重新排版再量，直到稳定
          const FIT = require('../miniprogram/pages/aiask/x745_fit.js'); const nAll = (c.long ? SG_LONG : (SG[c.role] || [])).length;
          let fsz = 56, n = nAll, rows = 3, pg = null, fitLog = [];
          for (let k = 0; k < 16; k++) {
            let h = build(c.role, c.w, c.long, null, { fs: fsz, n, rows }); if (mutate) h = mutate(h, c);
            const f = path.join(dir, c.role + c.w + 'x' + c.h + (c.long ? 'L' : '') + '-' + i + '-' + k + '.html'); fs.writeFileSync(f, h);
            if (pg) await pg.close(); pg = await b.page(750, Math.round(c.h * 750 / c.w)); await pg.load(f, 700);
            if (c.fit === false) break;
            const m = await pg.eval(`(() => { const t = document.querySelector('.welcome .hline'); const bar = Array.from(document.querySelectorAll('.bar')).filter(e => e.getBoundingClientRect().height > 0).pop(); return { th: t ? t.getBoundingClientRect().height : 0, bt: bar ? bar.getBoundingClientRect().top : 0, wb: document.querySelector('.welcome .chips') ? document.querySelector('.welcome .chips').getBoundingClientRect().bottom : 0, ch: Array.from(document.querySelectorAll('.welcome .chip')).map(e => { const r = e.getBoundingClientRect(); return { bottom: r.bottom, height: r.height }; }) }; })()`);
            const nf = FIT.nextFs(fsz, m.th, FIT.LINE), tkMode = nAll > 3, nn = tkMode ? n : Math.min(n, FIT.chipsFit(m.ch, m.bt, FIT.GAP_RPX));
            fitLog.push({ fs: fsz, n, rows });
            if (nf !== fsz) { fsz = nf; continue; }   // 先标题：字号还要缩就先缩，缩完再数芯片（芯片只减不增，和页面一致）
            if (tkMode) { if (m.wb + FIT.GAP_RPX > m.bt && rows > 1) { rows--; continue; } break; }   // 问942：轮播条窗口放不下就少一行，条目不删（与页面 fitWelcome 同）
            if (nn === n) break;
            n = nn;
          }
          out[c.key] = await pg.eval(MEASURE); out[c.key].fitFs = fsz; out[c.key].fitN = n; out[c.key].fitRows = rows; out[c.key].chipsAll = nAll; if (c.shot) await pg.shot(c.shot); await pg.close();
        }
      } finally { await b.close(); }
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return out;
}
const casesAll = (long) => { const cs = []; for (const r of ROLES) for (const v of VIEWS) cs.push({ role: r, w: v.w, h: v.h, long: !!long, key: r + '@' + v.w + 'x' + v.h + (long ? 'L' : '') }); return cs; };
// 矩形相交时的最小间距（负数＝重叠）：水平、垂直两个方向的空隙取较大者
const gap = (a, b) => (a && b) ? Math.max(b.l - a.r, a.l - b.r, b.t - a.b, a.t - b.b) : Infinity;

// 答完三格（在库／待出／可用）：真 wxml 展开后量三格矩形。w＝375 或 320；vals 为三格数字；small＝是否给三格都打小字标记（长数）
function buildDone(w, vals, small) {
  const aiText = require('../miniprogram/pages/aiask/aiText.js');
  const G = (vals || ['86.400', '28.000', '58.400']).map((v, i) => ({ k: ['在库', '待出', '可用'][i], u: '吨', v, s: !!small }));
  const pr = aiText.parse('三级螺纹 25 现在这样：');
  const msgs = [{ id: 'm1', who: 'me', text: '三级螺纹 25 还剩几吨' }, { id: 'm2', who: 'ai', kind: 'answer', nl: true, text: '三级螺纹 25 现在这样：', blocks: pr.blocks, z: { c: pr.blocks.slice(0, 1).map(b => aiText.fsMark(b)), p: [], s: pr.blocks.slice(1) }, options: [], cands: [], lim: '', sf: { chk: true }, long: false, tbl: [], files: [], pick: null, cfm: null, links: [], fups: [], rmd: [], used: '库存', usedL: ['库存'], usedR: [], readAt: '09:41', origin: null, grid: G.map(x => Object.assign({ src: [], kl: x.k + '（' + x.u + '）' }, x)), done: true, foot: false, usedOpen: false }];
  const data = Object.assign(ask(false, msgs, { role: 'sales', narrow: w === 320, capR: Math.round(95 * 750 / w), sbH: 88, navH: 168, vH: 168, actsId: 'm2', fx: {}, dk: false }), {});
  return px(pageHtml('pages/aiask/index', data, false, { tpl: true, tplSh: true }));
}
const DONE_MEASURE = `(() => { const g = document.querySelector('.grid.fin'); if (!g) return null; const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const cs = Array.from(g.children); return { grid: R(g), cells: cs.map(R), gv: cs.map(c => parseFloat(getComputedStyle(c.querySelector('.gv')).fontSize)), gkf: cs.map(c => parseFloat(getComputedStyle(c.querySelector('.gk')).fontSize)), gk: cs.map(c => R(c.querySelector('.gk'))), gvr: cs.map(c => R(c.querySelector('.gv'))), vw: innerWidth }; })()`;
async function measureDone(specs, mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'q745d-')); const out = {}; const b = await launch();
  try {
    for (const c of specs) {
      let h = buildDone(c.w, c.vals, c.small); if (mutate) h = mutate(h, c);
      const f = path.join(dir, c.key.replace(/[^a-z0-9]/gi, '_') + '.html'); fs.writeFileSync(f, h);
      const pg = await b.page(750, 1500); await pg.load(f, 700); out[c.key] = await pg.eval(DONE_MEASURE); await pg.close();
    }
  } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return out;
}
module.exports = { buildDone, measureDone,  build, measure, casesAll, gap, ROLES, VIEWS, SG, longest };
