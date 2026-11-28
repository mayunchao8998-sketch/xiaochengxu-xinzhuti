'use strict';
// 问745 空白首屏实测适配（不估算，全部拿真实矩形判）：
// ① 标题一行：标题盒高度超过一行半就把字号每次减 4rpx（56→最小 24rpx＝12px）再量，直到一行放下；
// ② 建议芯片：只留「底边离输入条顶 ≥16rpx」整个放得下的前几个（至少 1 个），其余走「换一组」；375×812 放得下就仍是 4 个。
const FULL = 56, MIN = 24, STEP = 4, LINE = 72, GAP_RPX = 16, PAGE = 4;
// 纯函数：标题盒高 boxH（px）、一行高 lineH（px）；超过 1.5 行且还没到最小就给下一档字号，否则返回原字号
function nextFs(fs, boxH, lineH) {
  if (!(boxH > lineH * 1.5) || fs <= MIN) return fs;
  return Math.max(MIN, fs - STEP);
}
// 纯函数：芯片矩形数组（自上而下）、输入条顶 barTop、间距 gapPx → 完整放得下的个数（至少 1）
function chipsFit(rects, barTop, gapPx) {
  const rs = (rects || []).filter(r => r && r.height > 0);
  if (!rs.length || !(barTop > 0)) return rs.length;
  let n = 0;
  for (const r of rs) { if (r.bottom + gapPx <= barTop) n++; else break; }
  return Math.max(1, n);
}
function winW() { try { return (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth || 375; } catch (e) { return 375; } }
// 页面上跑一遍：先标题再芯片，量完 fitOk:true 才亮出；任何一步出错都直接亮出（不挡首屏）。token 防过期。
function fitWelcome(p, done) {
  const tk = p._fitTk = (p._fitTk || 0) + 1, w = winW();
  const fin = () => { if (p._fitTk !== tk) return; p.setData({ fitOk: true }, () => { if (done) done(); }); };
  const step = (tries) => {
    if (p._fitTk !== tk) return;
    let q; try { q = wx.createSelectorQuery().in(p); } catch (e) { return fin(); }
    q.select('.welcome .hline').boundingClientRect().selectAll('.welcome .chip').boundingClientRect().select('.bar').boundingClientRect().select('.welcome .chips').boundingClientRect().exec(r => {
      try {
        if (p._fitTk !== tk) return;
        const t = r && r[0], chips = (r && r[1]) || [], bar = r && r[2], d = p.data;
        if (t && !d.recap && tries < 12) {
          const cur = d.helloFs || FULL, nx = nextFs(cur, t.height, LINE * w / 750);
          if (nx !== cur) return p.setData({ helloFs: nx }, () => step(tries + 1));
        }
        // 问942：待问问题多于 3 条时是轮播条（窗口 3 行、其余被裁掉），只量窗口放不放得下；放不下一次少一行，最少 1 行，条目不删
        if ((d.chips || []).length > 3) {
          const win = r && r[3], rows = d.tkRows || 3;
          if (win && bar && bar.top > 0 && win.bottom + GAP_RPX * w / 750 > bar.top && rows > 1 && tries < 24) return p.setData({ tkRows: rows - 1 }, () => step(tries + 1));
          return fin();
        }
        const n = chipsFit(chips, bar && bar.top, GAP_RPX * w / 750);
        if (n < (d.chips || []).length && tries < 24) return p.setData({ chips: d.chips.slice(0, n) }, () => step(tries + 1));   // 少了芯片会冒出「换一组」，再量一遍确认
        fin();
      } catch (e) { fin(); }
    });
  };
  step(0);
}
module.exports = { nextFs, chipsFit, fitWelcome, FULL, MIN, STEP, LINE, GAP_RPX, PAGE };
