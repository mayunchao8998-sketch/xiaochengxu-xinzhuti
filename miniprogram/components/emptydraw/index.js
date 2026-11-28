// ③ 空状态图（2026-09-06 canvas→SVG，U-03）。
// 2026-09-19：去掉描线动画。原来每 50ms 重拼一整串 SVG 当 background-image 做 stroke-dashoffset 描线，
//   一秒 20 次 setData + 20 次重新解码贴图 —— 开发者工具看不出，真机上就是严重闪屏（用户第一眼就看见）。
//   空态图的作用是「告诉用户这里是空的」，不是表演，不值得为它每秒推 20 次数据。
//   改成一次性输出画完的图（下面 FINISHED 常量），入场淡入交给 wxss 的纯 CSS opacity 动画（跑在合成层、不经 setData）。
// 为什么不改成「一次性 SVG + CSS stroke-dashoffset transition」保留描线：小程序里做不到——
//   SVG 塞在 data-URI 的 background-image 里，CSS 够不到它内部的 stroke；wxml 又不支持内联 <svg> DOM
//   （当初从 canvas 改 background-image 就是因为 wxml 没有内联 SVG）。所以「描线」和「不闪」二选一，选不闪。
const STROKES = [
  'M14,74 H116',                          // 地面
  'M26,74 V58 H56 V74',                   // 下层左垛
  'M60,74 V58 H90 V74',                   // 下层右垛
  'M34,58 V43 H64 V58',                   // 中层左
  'M68,58 V43 H90 V58',                   // 中层右
  'M44,43 V29 H74 V43',                   // 上层
  'M52,29 L59,21 H89 L82,29'              // 顶面斜切
];
function parse(d) {
  const t = d.match(/[MHVL][^MHVL]*/g) || [];
  const pts = []; let x = 0, y = 0;
  for (const seg of t) {
    const c = seg[0], n = (seg.slice(1).match(/-?\d+(\.\d+)?/g) || []).map(Number);
    if (c === 'M') { x = n[0]; y = n[1]; pts.push([x, y]); }
    else if (c === 'H') { for (const v of n) { x = v; pts.push([x, y]); } }
    else if (c === 'V') { for (const v of n) { y = v; pts.push([x, y]); } }
    else if (c === 'L') { for (let i = 0; i < n.length; i += 2) { x = n[i]; y = n[i + 1]; pts.push([x, y]); } }
  }
  return pts;
}
function plen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
const SEGS = STROKES.map(function (d) { return { d: d, L: plen(parse(d)) }; });
const TOTAL = SEGS.reduce(function (s, x) { return s + x.L; }, 0);
// 与 stock ringSvg / U-01 一模一样的编码：() ' 手补，# 交给 encodeURIComponent（别预写 %23）
function svgEnc(svg) { return encodeURIComponent(svg).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/'/g, '%27'); }
function styleOf(done) {
  let acc = 0; const paths = [];
  for (const s of SEGS) {
    const drawn = Math.max(0, Math.min(s.L, done - acc));
    const off = (s.L - drawn).toFixed(2);
    paths.push("<path d='" + s.d + "' fill='none' stroke='#A29A8F' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round' stroke-dasharray='" + s.L.toFixed(2) + "' stroke-dashoffset='" + off + "'/>");
    acc += s.L;
  }
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 130 92'>" + paths.join('') + "</svg>";
  return 'background-image:url(data:image/svg+xml,' + svgEnc(svg) + ')';
}
// 画完的图，常量，算一次。stroke-dashoffset 全为 0 = 整个箱子都描好了。
const FINISHED = styleOf(TOTAL);
Component({
  properties: {
    show: { type: Boolean, value: false },
    text: { type: String, value: '这个月还没有记录' },
    v2: { type: Boolean, value: false },       // 显式接入新版；看板不传，原样不变
    done: { type: Boolean, value: false },     // N13：审批页「待办」空态的顶部完成态（圆环＋对勾）；别处不传，原样不变
    lite: { type: Boolean, value: false },
    legacy: { type: Boolean, value: false }   // 2026-09-23 1.13 返修：闻喜库页冻结，传它就出改版前的样子
  },
  // 常量，不再逐帧 setData；wx:if="{{show}}" 控制显隐，入场淡入由 wxss 处理
  data: { edStyle: FINISHED, v2Lite: false },
  lifetimes: { attached() { this.syncV2Lite(); } },
  observers: { v2() { this.syncV2Lite(); } },
  methods: {
    syncV2Lite() {
      if (!this.properties.v2) { if (this.data.v2Lite) this.setData({ v2Lite: false }); return; }
      try {
        this.setData({ v2Lite: require('../../utils/lite.js').lite() });
      } catch (e) { this.setData({ v2Lite: false }); }
    }
  }
});
