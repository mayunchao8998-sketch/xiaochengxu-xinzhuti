// -*- coding: utf-8 -*-
// 问829／问832 渲染量尺：问AI 页空态／对话态，375 与 320，量顶栏（返回、光球、分段）、历史钮、新对话钮与系统胶囊的矩形，重叠即红；出整页图与四角放大图。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/q829_render.js [出图目录]
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { pageHtml } = require('./e5b_expand'); const { ask, ME, AI } = require('./_q316fix');
const { launch } = require('./cdp_lib');
const OUT = process.argv[2] || '';
const OUT55 = process.argv[4] || '';   // 问855 顶态／上滚态整页图输出目录
const OUT43 = process.argv[3] || '';   // 问843／844 思考态整页图输出目录
// 问843 前量得的页签胶囊左缘（rpx＝px，750 画布）：375 宽 208、320 窄屏 120；删光球后必须原样不动（问411 不跳）
const SEG_L = { 375: 208, 320: 120 };
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
// 真机胶囊：宽 87、高 32，右距 7；状态栏 47（刘海）／20（SE），胶囊顶 sb+4
const DEV = { 375: { sb: 47, top: 51 }, 320: { sb: 20, top: 24 } };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const { execFileSync } = require('child_process');
// 两张 PNG 在若干矩形内的最大通道色差（用 PIL）
const maxDiff = (fa, fb, rects) => Number(execFileSync('python3', ['-c', 'import sys,json\nfrom PIL import Image,ImageChops\na=Image.open(sys.argv[1]).convert("RGB");b=Image.open(sys.argv[2]).convert("RGB")\nm=0\nfor x0,y0,x1,y1 in json.loads(sys.argv[3]):\n  d=ImageChops.difference(a.crop((x0,y0,x1,y1)),b.crop((x0,y0,x1,y1)));e=d.getextrema();m=max([m]+[hi for lo,hi in e])\nprint(m)', fa, fb, JSON.stringify(rects)]).toString().trim());
const ix = (a, b) => a && b && a.l < b.r - 0.01 && b.l < a.r - 0.01 && a.t < b.b - 0.01 && b.t < a.b - 0.01;
const MEASURE = `(() => { const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const q = s => document.querySelector(s); const bar = Array.from(document.querySelectorAll('.bar')).filter(e => e.getBoundingClientRect().height > 0).pop();
  const inp = bar && bar.querySelector('.inp');
  return { vw: innerWidth, nav: R(q('.nav')), nbi: R(q('.nbi')), nbk: R(q('.nbk')), orb: R(q('.norb')), segs: R(q('.segs')), hdbs: Array.from(document.querySelectorAll('.chathd .hdb')).map(R), hd: R(q('.chathd')),
    bar: R(bar), inp: R(inp), plus: R(bar && bar.querySelector('.plusb')), mic: R(bar && bar.querySelector('.mic')), send: R(bar && bar.querySelector('.sendb')), fsx: R(bar && bar.querySelector('.fsx')), multi: !!(bar && bar.classList.contains('multi')),
    undef: /undefined|NaN/.test(document.body.innerText),
    norb: !!q('.norb'), edge: (e => e ? { z: +getComputedStyle(e).zIndex, pe: getComputedStyle(e).pointerEvents, r: R(e) } : null)(q('.edge')), navz: q('.nav') ? +getComputedStyle(q('.nav')).zIndex : null }; })()`;
(async () => {
  const b = await launch(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qr-'));
  try {
    for (const w of [375, 320]) for (const st of ['空态', '对话态', '有字', '多行', '思考态']) {
      const k = 750 / w, d = DEV[w], sb = d.sb * k, cap = { l: (w - 7 - 87) * k, r: (w - 7) * k, t: d.top * k, b: (d.top + 32) * k };
      const nav = 32 * k + (d.top - d.sb) * 2 * k + sb;
      const msgs = st === '空态' ? [] : st === '思考态' ? [ME] : [ME, AI];
      const input = st === '有字' ? '你好' : st === '多行' ? '帮我把山西翔恒商贸这周的提货计划按先进先出核一遍，\n再看看库存够不够' : '';
      const data = Object.assign(ask(false, msgs, { role: 'sales', narrow: w < 340, capR: Math.round((87 + 7 + 8) * k), sbH: sb, navH: nav, fx: { voice: true, full: true }, input, barMulti: st === '多行', hello: '王经理，今天想先看什么' }), st === '思考态' ? { thinking: true, live: false } : {});
      const h = px(pageHtml('pages/aiask/index', data, false, { tpl: true, tplSh: true })) + '<style>.capq{position:fixed;left:' + cap.l + 'px;top:' + cap.t + 'px;width:' + (cap.r - cap.l) + 'px;height:' + (cap.b - cap.t) + 'px;border:2px solid #d33;border-radius:32px;z-index:99;pointer-events:none}</style><div class="capq"></div>';
      const f = path.join(dir, w + st + '.html'); fs.writeFileSync(f, h);
      const pg = await b.page(750, Math.round((w === 375 ? 812 : 568) * k)); await pg.load(f, 700);
      const m = await pg.eval(MEASURE); const tag = w + ' ' + st + '：';
      ok(!m.undef, tag + '页面文字里没有 undefined／NaN');
      ok(!m.norb, tag + '没有返回键右边的装饰光球（.norb）');
      ok(m.segs && Math.abs(m.segs.l - SEG_L[w]) < 0.6, tag + '页签胶囊左缘 ' + (m.segs && m.segs.l) + ' 与删球前 ' + SEG_L[w] + ' 一致（问411 不跳）');
      if (st === '思考态') {
        ok(!!m.edge && m.edge.z > m.navz && m.edge.pe === 'none', tag + '四边流光在顶栏之上（z ' + (m.edge && m.edge.z) + ' > ' + m.navz + '）且 pointer-events:none');
        ok(m.edge && m.edge.r.t <= 0.5 && m.edge.r.l <= 0.5 && m.edge.r.r >= 749, tag + '四边流光铺满整屏、顶边在 0');
        if (OUT43) { fs.mkdirSync(OUT43, { recursive: true }); await pg.shot(path.join(OUT43, `问843-${w}-思考态-整页.png`)); }
      }
      const parts = { 返回钮: m.nbk, 光球: m.orb, 分段: m.segs, 历史钮: m.hdbs[0], 新对话钮: m.hdbs[1] };
      Object.keys(parts).forEach(n => ok(!ix(parts[n], cap), tag + n + ' 与系统胶囊重叠 ' + JSON.stringify(parts[n])));
      if (m.hdbs.length) { ok(!ix(m.hdbs[0], m.nbk) && !ix(m.hdbs[1], m.nbk), tag + '历史钮／新对话钮与返回钮重叠'); ok(m.hdbs[0].t >= m.nav.b - 0.5, tag + '历史钮在顶栏之下 ' + m.hdbs[0].t + ' vs ' + m.nav.b); }
      if (st !== '多行' && st !== '思考态' && m.bar) { ok(m.bar.h <= 96.5, tag + '输入条单行高 ≤96：' + m.bar.h); const cy = x => x && (x.t + x.b) / 2; [m.plus, m.mic, m.send].forEach((x, i) => x && ok(Math.abs(cy(x) - cy(m.bar)) < 1.5, tag + '钮 ' + i + ' 与条同中线')); ok(!m.fsx, tag + '无展开角'); ok(!m.multi, tag + '不是 multi'); }
      if (st === '多行' && m.bar) ok(m.bar.h > 96 && m.bar.h <= 96 + 192, tag + '真换行才长高 ' + m.bar.h);
      if (OUT) {
        fs.mkdirSync(OUT, { recursive: true }); await pg.shot(path.join(OUT, `问829-${w}-${st}-整页.png`));
        const full = { l: 0, t: 0, r: 750, b: nav + 60 };
      }
      if (st === '有字') {
        // 渲染器限制（问833 交回补记）：这套无头渲染里 textarea 是原生控件，不画 value 文字，「有字」态截图里输入条是空的；
        // 所以另用 view 替身：把 textarea 换成同类名的 div，文字照原样放进去，量文字是否落在单行内（不被上下截、不被左右截），并出一帧替身图。
        const sub = await pg.eval(`(() => { const bar = Array.from(document.querySelectorAll('.bar')).filter(e => e.getBoundingClientRect().height > 0).pop(); const ta = bar && bar.querySelector('textarea, .inp'); if (!ta) return null;
          const dv = document.createElement('div'); dv.className = ta.className; dv.textContent = ${JSON.stringify(input)}; ta.parentNode.replaceChild(dv, ta);
          const rg = document.createRange(); rg.selectNodeContents(dv); const t = rg.getBoundingClientRect(), r = dv.getBoundingClientRect(), bb = bar.getBoundingClientRect();
          return { box: { t: r.top, b: r.bottom, l: r.left, r: r.right, h: r.height }, txt: { t: t.top, b: t.bottom, l: t.left, r: t.right }, scroll: dv.scrollHeight, client: dv.clientHeight, bar: { t: bb.top, b: bb.bottom, h: bb.height }, cs: getComputedStyle(dv).fontSize + '/' + getComputedStyle(dv).lineHeight }; })()`);
        ok(!!sub, tag + '有字态找得到输入框可替身');
        if (sub) {
          ok(sub.txt.t >= sub.box.t - 0.5 && sub.txt.b <= sub.box.b + 0.5, tag + '替身：文字上下不被截 ' + JSON.stringify({ txt: sub.txt, box: sub.box }));
          ok(sub.txt.l >= sub.box.l - 0.5 && sub.txt.r <= sub.box.r + 0.5, tag + '替身：文字左右不被截');
          ok(sub.scroll <= sub.client + 0.5, tag + '替身：单行内不溢出（scrollHeight ' + sub.scroll + ' ≤ clientHeight ' + sub.client + '）');
          ok(sub.bar.h <= 96.5, tag + '替身：文字放进去条仍单行 ≤96：' + sub.bar.h);
          const mid = (sub.txt.t + sub.txt.b) / 2, bm = (sub.bar.t + sub.bar.b) / 2; ok(Math.abs(mid - bm) < 4, tag + '替身：文字中线与条中线差 ' + Math.abs(mid - bm).toFixed(1) + ' <4（问789）');
          if (OUT) await pg.shot(path.join(OUT, `问829-${w}-有字-view替身.png`));
        }
      }
      await pg.close();
    }
    // 问855：顶栏底垫——页面在顶时整层透明（顶栏下缘无横线），内容滚进顶栏下才显出；顶态／上滚态各出整页图（成品不画红框，另出带系统胶囊红框的「诊断」图）
    for (const w of [375, 320]) for (const st of ['顶态', '上滚态']) {
      const k = 750 / w, d = DEV[w], sb = d.sb * k, cap = { l: (w - 7 - 87) * k, r: (w - 7) * k, t: d.top * k, b: (d.top + 32) * k };
      const nav = 32 * k + (d.top - d.sb) * 2 * k + sb;
      const data = Object.assign(ask(false, [ME, AI, ME, AI, ME, AI, ME, AI], { role: 'sales', narrow: w < 340, capR: Math.round((87 + 7 + 8) * k), sbH: sb, navH: nav, footPad: 176 * 1, fx: { voice: true, full: true }, input: '', barMulti: false, hello: '王经理，今天想先看什么' }), st === '上滚态' ? { navSc: true } : {});
      const base = px(pageHtml('pages/aiask/index', data, false, { tpl: true, tplSh: true }));
      const capCss = '<style>.capq{position:fixed;left:' + cap.l + 'px;top:' + cap.t + 'px;width:' + (cap.r - cap.l) + 'px;height:' + (cap.b - cap.t) + 'px;border:2px solid #d33;border-radius:32px;z-index:99;pointer-events:none}</style><div class="capq"></div>';
      for (const diag of [false, true]) {
        const f = path.join(dir, `855-${w}${st}${diag ? 'd' : ''}.html`); fs.writeFileSync(f, (diag ? base + capCss : base) + '<style>.bgin{animation:none!important}</style>');   // 量尺里一开始就停掉光斑漂移（软渲染下四片底垫的大模糊层动画会把页面主线程卡死）
        const bq = await launch();   // 问855：每帧单起一个 Chrome（多片大模糊底垫的页面连续开关后，同一个 Chrome 会偶发卡死）
        const pg = await bq.page(750, Math.round((w === 375 ? 812 : 568) * k)); await pg.load(f, 700);
        const tag = `${w} ${st}${diag ? '(诊断)' : ''}：`;
        if (st === '上滚态') {
          // 问855（二次）：先扫一遍滚动位置，量「可点元素跨在渐隐区边上」的位置数（信息），再选最靠近 260 的无跨边位置当渲染帧
          const sweep = await pg.eval(`(() => { const nav = document.querySelector('.nav').getBoundingClientRect(); const line = nav.top + 0.88 * nav.height; const padTop = document.querySelector('.fpw').getBoundingClientRect().top; const max = document.documentElement.scrollHeight - innerHeight; const bad = []; const taps = Array.from(document.querySelectorAll('[data-tap]')).filter(e => !e.classList.contains('page') && !e.closest('.nav, .foot, .dockq, .toend, .fpw') && e.getBoundingClientRect().height < 400);
            const gl = e => { const ls = Array.from(e.querySelectorAll('*')).filter(x => !x.children.length && x.getBoundingClientRect().height > 0); const rs = (ls.length ? ls : [e]).map(x => x.getBoundingClientRect()); return { top: Math.min(...rs.map(r => r.top)), bottom: Math.max(...rs.map(r => r.bottom)), height: Math.max(...rs.map(r => r.bottom)) - Math.min(...rs.map(r => r.top)) }; };
            const base = taps.map(e => { const r = gl(e); return { t: r.top + scrollY, b: r.bottom + scrollY, h: r.height }; }).filter(r => r.h > 0);
            for (let y = 0; y <= max; y += 4) { const hit = base.filter(r => ((r.t - y) < nav.bottom - 0.5 && (r.b - y) > line + 0.5) || ((r.t - y) < padTop - 0.5 && (r.b - y) > padTop + 0.5)); if (hit.length) bad.push(y); }
            let pick = 260; if (bad.indexOf(260) >= 0 || 260 > max) { for (let d = 4; d <= 200; d += 4) { if (bad.indexOf(260 + d) < 0 && 260 + d <= max) { pick = 260 + d; break; } if (bad.indexOf(260 - d) < 0 && 260 - d > 100) { pick = 260 - d; break; } } }
            return { max, n: Math.floor(max / 4) + 1, bad: bad.length, pick, taps: base.length }; })()`);
          console.log(tag + '滚动位置扫描：共 ' + sweep.n + ' 个位置，其中可点元素跨在渐隐区（全不透线 88% 到顶栏下缘）或底垫上沿上的有 ' + sweep.bad + ' 个（连续滚动时元素必经此区，渐隐保证它是淡出而不是硬切）；渲染帧取 ' + sweep.pick + '，可点元素 ' + sweep.taps + ' 个');
          ok(sweep.taps > 0, tag + '页面里有可点元素可量');
          await pg.eval('window.scrollTo(0, ' + sweep.pick + ')');
        }
        const m = await pg.eval(`(() => { const n = document.querySelector('.nav'); const pw = document.querySelector('.npw'); return { cls: n.className, op: getComputedStyle(pw).opacity, h: n.getBoundingClientRect().height, sy: scrollY }; })()`);
        if (st === '顶态') ok(!/\bnsc\b/.test(m.cls) && +m.op === 0, tag + '页面在顶，顶栏底垫整层透明（opacity ' + m.op + '），顶栏下缘无横线');
        else ok(/\bnsc\b/.test(m.cls) && +m.op === 1 && m.sy > 100, tag + '内容滚进顶栏下，底垫显出（opacity ' + m.op + '，已滚 ' + m.sy + '）');
        if (!diag) { const mm = await pg.eval(MEASURE); ok(!mm.undef, tag + '没有 undefined／NaN'); ok(Math.abs(mm.nav.h - nav) < 0.6, tag + '底垫只在顶栏范围内，顶栏高不变 ' + mm.nav.h);
          const full88 = mm.nav.t + 0.88 * mm.nav.h; ok(mm.nbi.b <= full88 + 0.5, tag + '返回箭头下缘 ' + mm.nbi.b.toFixed(1) + ' 在底垫全不透区（≤' + full88.toFixed(1) + '）内（问832 防压不变）');
          // 胶囊（页签）本体在底垫全不透区里的部分：上缘必须在全不透线以上（胶囊下探出顶栏是原有布局，不在底垫管辖）
          ok(mm.segs.t + 0.5 <= full88, tag + '页签胶囊上缘 ' + mm.segs.t.toFixed(1) + ' 在底垫全不透区（≤' + full88.toFixed(1) + '）内');
          if (st === '上滚态') {
            console.log(tag + '顶栏 ' + JSON.stringify(mm.nav) + ' 胶囊 ' + JSON.stringify(mm.segs));
            // ② 渲染帧里，从全不透线到顶栏下缘的渐隐区内没有半截可点元素（要么整个在全不透线以上＝被盖住，要么整个在顶栏下缘以下＝完整可见）
            const half = await pg.eval(`(() => { const nav = document.querySelector('.nav').getBoundingClientRect(); const line = nav.top + 0.88 * nav.height; const padTop = document.querySelector('.fpw').getBoundingClientRect().top; return Array.from(document.querySelectorAll('[data-tap]')).filter(e => !e.classList.contains('page') && !e.closest('.nav, .foot, .dockq, .toend, .fpw') && e.getBoundingClientRect().height < 400).map(e => { const ls = Array.from(e.querySelectorAll('*')).filter(x => !x.children.length && x.getBoundingClientRect().height > 0); const rs = (ls.length ? ls : [e]).map(x => x.getBoundingClientRect()); const t = Math.min(...rs.map(r => r.top)), b = Math.max(...rs.map(r => r.bottom)); return { c: e.className, t, b, h: b - t }; }).filter(r => r.h > 0 && ((r.t < nav.bottom - 0.5 && r.b > line + 0.5) || (r.t < padTop - 0.5 && r.b > padTop + 0.5))); })()`);
            ok(half.length === 0, tag + '渐隐区（顶栏全不透线到下缘）和底垫上沿处都没有半截可点元素' + (half.length ? '：' + JSON.stringify(half) : ''));
          }
          {
            // ① 底垫与页底同层：隐掉内容后，有底垫与无底垫两张图在顶栏高度内逐像素一致（左右边缘列，不含按钮）
            const hide = '.page > :not(.bglow):not(.nav):not(.foot):not(.fpw):not(.dockq){visibility:hidden!important}';
            const sh = async (css, name) => { await pg.eval(`(() => { let e = document.getElementById('qx'); if (!e) { e = document.createElement('style'); e.id = 'qx'; document.head.appendChild(e); } e.textContent = ${JSON.stringify(css)}; })()`); await pg.eval('new Promise(r => setTimeout(r, 120))'); const f = path.join(dir, name); await pg.shot(f); return f; };
            const Hh = Math.round((w === 375 ? 812 : 568) * k);
            const fA = await sh('', `a-${w}.png`), fB1 = await sh(hide + '.npw,.fpw{display:none!important}', `b1-${w}.png`), fB2 = await sh(hide, `b2-${w}.png`);
            const navRects = [[0, 0, 12, Math.ceil(mm.nav.h)], [750 - 12, 0, 750, Math.ceil(mm.nav.h)]];
            const dTop = maxDiff(fB1, fB2, navRects); ok(dTop <= 3, tag + '顶栏底垫与页底同层：有无底垫两图在顶栏高度内左右边缘列最大色差 ' + dTop + '（≤3，无色带边）');
            const footB = Math.ceil(mm.bar ? Math.max(mm.bar.b, 0) : 0);
            const barRects = [[0, Hh - Math.round(64 * 1), 12, Hh], [750 - 12, Hh - 64, 750, Hh]];
            const dBot = maxDiff(fB1, fB2, barRects); ok(dBot <= 3, tag + '底垫与页底同层：输入条以下底垫与页底最大色差 ' + dBot + '（≤3）');
            // ③ 输入条以下零重叠：整图(有内容)与隐掉内容图，在输入条下缘到视口底的整条区域逐像素一致＝内容一点没露出来（「内容由AI生成」行两张都有，不算内容）
            const fo = await pg.eval(`(() => { const e = document.querySelector('.foot'); const r = e && e.getBoundingClientRect(); return r ? { t: r.top, b: r.bottom } : null; })()`);
            ok(!!fo, tag + '找到输入条');
            if (fo) { const rect = [[0, Math.ceil(fo.t) + 2, 750, Hh]];
              const fC = await sh(hide, `c-${w}.png`);
              const dUnder = maxDiff(fA, fC, rect); ok(dUnder <= 3, tag + '输入条上沿到视口底：内容零重叠（含输入条圆角外、「内容由AI生成」行），有无内容两图最大色差 ' + dUnder + '（≤3）');
              // 反证：去掉底垫的现场图（带内容）与无内容图在该区必须有差，否则本量尺量不出旧问题
              const fN = await sh('.fpw{display:none!important}', `n-${w}.png`); const dNo = maxDiff(fN, fC, rect); ok(dNo > 3, tag + '反证：去掉底垫则内容露在输入条处（色差 ' + dNo + '，量尺有效；旧问题）'); }
            await pg.eval("(() => { const e = document.getElementById('qx'); if (e) e.textContent = ''; })()"); await pg.eval('new Promise(r => setTimeout(r, 120))');   // 出图前还原现场（不再多截一张图，Chrome 在重页面上截图次数多了会偶发卡死）
          } }
        if (OUT55 && !diag) { fs.mkdirSync(OUT55, { recursive: true }); await pg.shot(path.join(OUT55, `问855-${w}-${st}-整页.png`)); }   // 成品图不画系统胶囊红框尺（诊断帧只用于量，不出图）
        await pg.close(); await bq.close();
      }
    }
  } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(fail ? `❌ q829_render ${fail} 项不对` : `✓ q829_render ${pass} 项全过`); process.exit(fail ? 1 : 0);
})();
