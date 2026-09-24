// 第四道闸门「渲染几何」的量尺。配 render_geo.py 用：
//   python3 render_geo.py   # wxml/wxss -> out/*.html
//   node    render_geo.js   # 渲染 + 量 + 截图 -> geo.json / shot/
// 量三样：横向溢出（总宽必须 =750）、同级块左右边界、卡内首末行留白。
// 只在容器里跑（要 playwright + chromium），设备上没有这两样。
const { chromium } = require('playwright') ;
const fs = require('fs');
(async () => {
  const files = fs.readdirSync('out').filter(f=>f.endsWith('.html'));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
  const pg = await b.newPage({ viewport: { width: 750, height: 1334 }, deviceScaleFactor: 2 });
  const all = {};
  for (const f of files) {
    await pg.goto('file://' + process.cwd() + '/out/' + f);
    await pg.waitForTimeout(60);
    const r = await pg.evaluate(() => {
      const out = { overflow: [], align: [], pad: [], orphan: [], floaty: [], sw: document.documentElement.scrollWidth };
      const sel = el => {
        let s = el.dataset.wx || el.tagName.toLowerCase();
        if (el.className && typeof el.className === 'string') s += '.' + el.className.trim().split(/\s+/).join('.');
        return s;
      };
      const scrollable = el => {
        for (let p = el; p && p !== document.body; p = p.parentElement) {
          const o = getComputedStyle(p);
          if (/auto|scroll|hidden/.test(o.overflowX)) return true;
        }
        return false;
      };
      // ── 孤字：一段话折成两行，第二行只剩一两个字（§13.35，2026-09-05 用户抓到）──
      // 用 Range 量每一段文字的行盒：末行字数 <= 2 且不止一行，就是孤字。
      // 只量真的有文字的叶子元素，容器不量（容器的 Range 会把子元素一起圈进来）。
      const cjk = t => (t.match(/[\u4e00-\u9fa5]/g) || []).length;
      for (const el of document.querySelectorAll('*')) {
        const cs0 = getComputedStyle(el);
        if (cs0.display === 'none' || cs0.visibility === 'hidden') continue;
        // 叶子：没有元素子节点，只有文字
        if (el.children.length) continue;
        const txt = (el.textContent || '').trim();
        if (txt.length < 6) continue;
        if (/nowrap|pre/.test(cs0.whiteSpace)) continue;
        if (cs0.textOverflow === 'ellipsis' && cs0.overflow === 'hidden') continue;
        let rects;
        try {
          const rg = document.createRange(); rg.selectNodeContents(el);
          rects = [...rg.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5);
        } catch (e) { continue; }
        if (rects.length < 2) continue;
        // 行盒按 top 归并（同一行可能拆成多个 rect）
        const lines = [];
        for (const r of rects) {
          const hit = lines.find(l => Math.abs(l.top - r.top) < 2);
          if (hit) { hit.w += r.width; hit.left = Math.min(hit.left, r.left); hit.right = Math.max(hit.right, r.right); }
          else lines.push({ top: r.top, w: r.width, left: r.left, right: r.right });
        }
        if (lines.length < 2) continue;
        const last = lines[lines.length - 1], full = Math.max(...lines.map(l => l.w));
        const fs = parseFloat(cs0.fontSize) || 14;
        const chars = last.w / fs;                 // 中文一个字≈一个 font-size
        // 两个判据：
        //   ① 真孤字——末行 <=2 个字，怎么都不行
        //   ② 只有两行、末行不到整行的四分之一——用户的原话是「两行字数量保持一样」，
        //      三行以上的段落末行天然会短，那是正常的，不报
        const tooShort = chars <= 2.2;
        const lopsided = lines.length === 2 && last.w < full * 0.25;
        if ((tooShort || lopsided) && full > fs * 6) {
          out.orphan.push({ s: sel(el), 末行约: +chars.toFixed(1) + '字',
                            占比: Math.round(last.w / full * 100) + '%',
                            行数: lines.length, 文: txt.slice(0, 26) });
        }
      }

      // ── 悬浮元素：一堆通栏块中间夹着一个又窄又居中的块（§13.6，2026-09-05 用户抓到）──
      // 特征三条同时成立：① 兄弟里至少两个是通栏的 ② 它明显比通栏窄 ③ 它左右居中。
      // 这种块横向不对齐任何东西，眼睛找不到它属于上面还是下面 —— 用户原话「悬浮的感觉很差」。
      for (const box of document.querySelectorAll('*')) {
        const cb = getComputedStyle(box);
        if (cb.display !== 'block' && cb.display !== 'flow-root') continue;
        const kids = [...box.children].filter(k => {
          const c = getComputedStyle(k);
          return c.display !== 'none' && c.position !== 'absolute' && c.position !== 'fixed'
                 && c.display !== 'inline' && c.display !== 'inline-block' && c.float === 'none';
        });
        if (kids.length < 3) continue;
        const br = box.getBoundingClientRect();
        const inner = br.width - parseFloat(cb.paddingLeft) - parseFloat(cb.paddingRight);
        if (inner < 200) continue;
        const L = br.left + parseFloat(cb.paddingLeft), R = br.right - parseFloat(cb.paddingRight);
        const info = kids.map(k => { const r = k.getBoundingClientRect(); return { k, r, full: r.width >= inner * 0.95 }; })
                         .filter(x => x.r.width > 0 && x.r.height > 0);
        const fulls = info.filter(x => x.full).length;
        if (fulls < 2) continue;
        for (const x of info) {
          if (x.full) continue;
          const ratio = x.r.width / inner;
          if (ratio < 0.28 || ratio > 0.88) continue;          // 太小的是图标/标签，太大的算通栏
          const gl = x.r.left - L, gr = R - x.r.right;
          if (Math.abs(gl - gr) > 4) continue;                 // 不居中的不算（靠边的有归属）
          out.floaty.push({ s: sel(x.k), 宽占比: Math.round(ratio*100) + '%',
                            兄弟通栏数: fulls, 父: sel(box) });
        }
      }

      const els = [...document.querySelectorAll('*')];
      for (const el of els) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.position === 'fixed') continue;
        // style 由数据给、这里给不出真值的元素（render_geo.py 打的记号），不量。
        // 连它里面的字一起跳过——爹站错了地方，儿子跟着站错，报出来还是同一件事。
        let _un = false;
        for (let q = el; q && q !== document.body; q = q.parentElement)
          if (q.dataset && q.dataset.unresolved) { _un = true; break; }
        if (_un) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if ((r.right > 750.5 || r.left < -0.5) && !scrollable(el))
          out.overflow.push({ s: sel(el), l: +r.left.toFixed(1), r: +r.right.toFixed(1) });
        // 卡内留白对称
        const pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
        if (pt > 0 && pb > 0 && Math.abs(pt - pb) > 0.5 && el.children.length >= 2)
          out.pad.push({ s: sel(el), pt, pb });
        // 同级块边界
        const cs2 = cs;
        if (cs2.display !== 'block' && cs2.display !== 'flow-root') continue;
        const kids = [...el.children].filter(k => {
          const c = getComputedStyle(k);
          if (c.display === 'none' || c.position === 'absolute' || c.position === 'fixed') return false;
          if (c.display === 'inline' || c.display === 'inline-block') return false;
          if (c.float !== 'none') return false;
          if (c.width !== 'auto' && !/%$/.test(c.width)) { }
          return true;
        });
        if (kids.length < 2) continue;
        const rs = kids.map(k => k.getBoundingClientRect()).filter(x => x.width > 0);
        if (rs.length < 2) continue;
        const L = rs.map(x => x.left), R = rs.map(x => x.right);
        const dl = Math.max(...L) - Math.min(...L), dr = Math.max(...R) - Math.min(...R);
        if (dl > 0.5 || dr > 0.5) {
          const bad = kids.filter((k, i) => {
            const x = k.getBoundingClientRect();
            return Math.abs(x.left - Math.min(...L)) > 0.5 || Math.abs(x.right - Math.max(...R)) > 0.5;
          }).map(sel);
          out.align.push({ p: sel(el), dl: +dl.toFixed(1), dr: +dr.toFixed(1), bad: [...new Set(bad)].slice(0,4) });
        }
      }
      return out;
    });
    all[f.replace('.html','')] = r;
    await pg.screenshot({ path: 'shot/' + f.replace('.html','.png'), fullPage: true });
  }
  fs.writeFileSync('geo.json', JSON.stringify(all, null, 1));
  await b.close();
  for (const [k, v] of Object.entries(all)) {
    console.log(`${k.padEnd(14)} 宽${v.sw}  溢出${v.overflow.length}  错边${v.align.length}  留白不对称${v.pad.length}  孤字${(v.orphan||[]).length}  悬浮${(v.floaty||[]).length}`);
  }
})();
