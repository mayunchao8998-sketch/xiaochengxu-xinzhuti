// 第五道闸门「框和字的距离」（2026-08-31 用户提出：「框和字的距离你没有检查」）
//
//   python3 render_geo.py   # 先把 wxml/wxss 转成 out/*.html
//   node    gapcheck.js     # 再量框字距
//
// 量两件：
//   ① 框内留白 —— 有底色有圆角的卡里，第一/最后一个字到框边。上下 ≥16、左右 ≥24（rpx）
//   ② 框外呼吸 —— 裸文字（自己没底色）与紧挨着的框之间，垂直间距 ≥16rpx
//
// 第一版报 170 处、九成是假的，收敛了三刀（都写在下面的注释里）：
//   · 只有一条 border-bottom 的行是分隔线不是框
//   · 段控/药丸自身 4~8rpx 的紧凑内距是设计规范
//   · 卡片 padding 为 0、靠子元素自己撑留白是常见写法，要把子元素的 padding 算进来
// 收敛后 39 处，基本都是真的。**分类器类的结论必须先人眼过一遍再收敛**，
// 否则报一屏假阳性，看久了就没人当回事——这条在 wenxiku-audit 里写过，我又踩了一次。
// 两件事：
//   ① 框内留白：有底色/边框的块，里面第一/最后一个文字到框边的距离。上下 ≥16、左右 ≥24（rpx）
//   ② 框外呼吸：裸文字（自己没底色）与紧挨着的框之间的垂直间距 ≥16rpx
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const files = fs.readdirSync('out').filter(f => f.endsWith('.html'));
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
  const pg = await b.newPage({ viewport: { width: 750, height: 1334 } });
  const all = {};
  for (const f of files) {
    await pg.goto('file://'+process.cwd()+'/out/' + f);
    const r = await pg.evaluate(() => {
      const IN_V = 16, IN_H = 24, OUT_V = 16;
      const sel = el => (el.dataset.wx || el.tagName.toLowerCase()) +
        (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '');
      const vis = el => {
        const c = getComputedStyle(el);
        if (c.display === 'none' || c.visibility === 'hidden') return false;
        const r = el.getBoundingClientRect();
        return r.width > 1 && r.height > 1;
      };
      // 什么算「框」：有底色（或渐变）**且**有圆角的块。
      // 收敛的理由（第一版 170 处、九成是假的）：
      //   · 只有一条 border-bottom 的行是**分隔线**，不是框——.field 全被误报
      //   · body / page 根有页面渐变底，也不是框
      //   · 段控（.seg/.fseg）自身 4~8rpx 的紧凑内距是设计规范，不是贴边
      // 分类器类的结论必须先人眼过一遍再收敛，否则报一屏没人看。
      const isBox = el => {
        if (el === document.body || el === document.documentElement) return false;
        const c = getComputedStyle(el);
        const bg = c.backgroundColor, bi = c.backgroundImage;
        const hasBg = (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') || (bi && bi !== 'none');
        if (!hasBg) return false;
        const r = Math.max(...['TopLeft','TopRight','BottomLeft','BottomRight']
          .map(k => parseFloat(c['border' + k + 'Radius']) || 0));
        if (r < 8) return false;                       // 没圆角的多半是底纹/分隔，不是框
        const box = el.getBoundingClientRect();
        if (box.width > 740) return false;             // 整屏宽的是页面底，不是框
        const pad = ['Top','Right','Bottom','Left'].map(k => parseFloat(c['padding' + k]) || 0);
        if (Math.max(...pad) <= 8) return false;   // 4~8rpx 内距是段控/药丸的规范，不是卡
        return true;
      };
      const hasText = el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      const bad = [];
      const els = [...document.querySelectorAll('*')].filter(vis);

      // ① 框内留白
      for (const el of els) {
        if (!isBox(el)) continue;
        const c = getComputedStyle(el);
        if (c.position === 'absolute' || c.position === 'fixed') continue;
        const box = el.getBoundingClientRect();
        if (box.height < 20) continue;
        const kids = [...el.querySelectorAll('*')].filter(k => vis(k) && hasText(k) &&
          getComputedStyle(k).position !== 'absolute');
        if (!kids.length) continue;
        // 量的是「框边到字」的距离，不是「框边到子元素盒子」的距离。
        // 卡片自己 padding 为 0、靠子元素撑开留白是常见写法，
        // 不把子元素自身的 padding 算进来，那一整类都会被误报。
        const rs = kids.map(k => {
          const r = k.getBoundingClientRect(), c = getComputedStyle(k);
          return { top: r.top + (parseFloat(c.paddingTop) || 0),
                   bottom: r.bottom - (parseFloat(c.paddingBottom) || 0),
                   left: r.left + (parseFloat(c.paddingLeft) || 0),
                   right: r.right - (parseFloat(c.paddingRight) || 0) };
        });
        const top = Math.min(...rs.map(x => x.top)) - box.top;
        const bot = box.bottom - Math.max(...rs.map(x => x.bottom));
        const lef = Math.min(...rs.map(x => x.left)) - box.left;
        const rig = box.right - Math.max(...rs.map(x => x.right));
        const p = [];
        // 负数是子元素溢出了框，那归横向溢出那道闸门管，这里只看「贴边」
        if (top >= 0 && top < IN_V) p.push('上' + top.toFixed(0));
        if (bot >= 0 && bot < IN_V) p.push('下' + bot.toFixed(0));
        if (lef >= 0 && lef < IN_H) p.push('左' + lef.toFixed(0));
        if (rig >= 0 && rig < IN_H) p.push('右' + rig.toFixed(0));
        if (p.length) bad.push({ t: '框内贴边', s: sel(el), d: p.join(' ') });
      }

      // ② 框外呼吸：裸文字紧挨着框
      for (const el of els) {
        if (isBox(el) || !hasText(el)) continue;
        const c = getComputedStyle(el);
        if (c.position === 'absolute' || c.position === 'fixed') continue;
        const me = el.getBoundingClientRect();
        for (const sib of [el.previousElementSibling, el.nextElementSibling]) {
          if (!sib || !vis(sib) || !isBox(sib)) continue;
          const sc = getComputedStyle(sib);
          if (sc.position === 'absolute' || sc.position === 'fixed') continue;
          const sr = sib.getBoundingClientRect();
          const gap = sr.top >= me.bottom ? sr.top - me.bottom
                    : me.top >= sr.bottom ? me.top - sr.bottom : null;
          if (gap !== null && gap < OUT_V)
            bad.push({ t: '字贴着框', s: sel(el), d: '与 ' + sel(sib) + ' 只隔 ' + gap.toFixed(0) });
        }
      }
      const seen = {}, out = [];
      for (const x of bad) { const k = x.t + x.s + x.d; if (!seen[k]) { seen[k] = 1; out.push(x); } }
      return out;
    });
    if (r.length) all[f.replace('.html', '')] = r;
  }
  await b.close();
  let n = 0;
  for (const [k, v] of Object.entries(all)) {
    console.log('== ' + k + '  ' + v.length + ' 处');
    v.slice(0, 6).forEach(x => { console.log('   ' + x.t + '  ' + x.s.slice(0, 40).padEnd(40) + x.d); });
    n += v.length;
  }
  console.log('---- 共 ' + n + ' 处 ----');
})();
