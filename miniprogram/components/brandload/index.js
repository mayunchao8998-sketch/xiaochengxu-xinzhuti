// 品牌 loading：山晋国贸四个字的骨架线 + 一道走过去的光。
//
// 为什么用 canvas 不用 SVG：**小程序的 wxml 不支持内联 <svg>**，
// SVG 只能当图片用（background-image / <image src="data:...">），
// 而图片是没法做 stroke-dashoffset 的 —— 描线这件事在小程序里只有 canvas 这一条路。
// 这是 2026-09-05 定 loading 时才摸清楚的，记在 skill §7 里。
//
// 字是按笔顺手画的骨架线，不是字体。字体是「填充」，描不出来；
// 要描就必须把每个字拆成一根根中心线。山 3 笔、晋 9 笔、国 9 笔、贸 14 笔，共 35 笔。
// 每个字画在自己的 100×100 格里，下面统一平移拼成一行。

const GLYPH = [
  ['M50,22 V76', 'M22,34 V78 H78', 'M78,34 V78'],                                   // 山
  ['M22,14 H78', 'M36,16 V34', 'M64,16 V34', 'M30,34 H70',
   'M32,46 H68', 'M32,46 V86', 'M68,46 V86', 'M32,86 H68', 'M32,66 H68'],           // 晋
  ['M18,16 H82', 'M18,16 V86', 'M82,16 V86', 'M18,86 H82',
   'M36,34 H64', 'M50,34 V64', 'M38,50 H62', 'M32,64 H68', 'M56,58 L64,66'],        // 国
  ['M30,12 L18,44', 'M13,25 H30', 'M54,14 H72', 'M72,14 V30', 'M54,14 V44',
   'M32,52 H68', 'M32,52 V76', 'M68,52 V76', 'M32,76 H68', 'M32,64 H68',
   'M40,76 L28,92', 'M60,76 L72,92']                                                // 贸
];

// 只认 M/H/V/L 四种指令（这些字全是直线，用不着贝塞尔），解析成折线点串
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
function plen(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}

Component({
  properties: {
    show: { type: Boolean, value: false },
    tip:  { type: String,  value: '' }
  },
  // drawn：canvas 真画上了没有。没画上就把纯文本那一份留着 ——
  // **载入层自己不许变成白屏**（它盖在所有内容上面，它空了整页就空了）。
  data: { drawn: false },
  lifetimes: {
    attached() { this._strokes = null; },
    detached() { this.stop(); }
  },
  // 走查 C36：页面切到后台就停，回来且还在载入时再起
  pageLifetimes: {
    hide() { this.stop(); },
    show() { if (this.data.show) wx.nextTick(() => this.start()); }
  },
  observers: {
    'show': function (v) { if (v) wx.nextTick(() => this.start()); else this.stop(); }
  },
  methods: {
    build() {
      if (this._strokes) return this._strokes;
      const out = []; let total = 0;
      GLYPH.forEach((g, gi) => {
        const ox = gi * 112;
        g.forEach(d => {
          const pts = parse(d).map(p => [p[0] + ox, p[1]]);
          const L = plen(pts);
          out.push({ pts, L, from: total });
          total += L;
        });
      });
      this._strokes = { list: out, total };
      return this._strokes;
    },

    start() {
      this.stop();
      // 代次守卫（2026-09-09 第 5 条「上传成功提醒卡死」）：start 是异步起画的，show 在 exec 回调回来之前就翻回 false
      // 的话（上传成功→重取列表几百毫秒就完），stop() 时 _raf 还是空、拦不住，随后回调照样起一个永远停不下来的
      // RAF 循环在已卸掉的画布上跑——页面从此一卡一卡。每次 start 记一个代号，回调和每一帧都核对。
      this._gen = (this._gen || 0) + 1;
      const gen = this._gen;
      const q = this.createSelectorQuery();
      q.select('#blcv').fields({ node: true, size: true }).exec(res => {
        if (gen !== this._gen || !this.data.show) return;
        const r = res && res[0];
        // 取不到节点（部分安卓机上会这样）：**什么都不画，但文本兜底要留着**，别让这一层空着
        if (!r || !r.node) { this.setData({ drawn: false }); return; }
        const canvas = r.node, ctx = canvas.getContext('2d');
        const dpr = (wx.getSystemInfoSync().pixelRatio) || 2;
        const W = r.width, H = r.height;
        canvas.width = W * dpr; canvas.height = H * dpr;
        ctx.scale(dpr, dpr);

        this.setData({ drawn: true });   // 画得上，就把纯文本那一份收起来
        const S = this.build();
        // 四个字画在 4×100 + 3×12 的格子里，等比缩到画布上，纵向居中
        const artW = 3 * 112 + 100, artH = 100;
        const k = Math.min(W / (artW + 16), H / (artH + 8));
        const offX = (W - artW * k) / 2, offY = (H - artH * k) / 2;

        const BAND = S.total * 0.20;      // 光带长度：占全长两成，短了看不出走、长了就成整体变亮
        const DUR = 2600;                 // 走一趟 2.6 秒
        const T0 = Date.now();
        this._canvas = canvas;

        const seg = (pts, a, b) => {      // 画这一笔上 [a,b] 这段（a,b 是本笔内的弧长）
          if (b <= a) return;
          let acc = 0; ctx.beginPath(); let started = false;
          for (let i = 1; i < pts.length; i++) {
            const p0 = pts[i - 1], p1 = pts[i];
            const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy);
            const s = Math.max(a, acc), e = Math.min(b, acc + L);
            if (e > s) {
              const t0 = (s - acc) / L, t1 = (e - acc) / L;
              const x0 = p0[0] + dx * t0, y0 = p0[1] + dy * t0;
              const x1 = p0[0] + dx * t1, y1 = p0[1] + dy * t1;
              if (!started) { ctx.moveTo(offX + x0 * k, offY + y0 * k); started = true; }
              else ctx.moveTo(offX + x0 * k, offY + y0 * k);
              ctx.lineTo(offX + x1 * k, offY + y1 * k);
            }
            acc += L;
            if (acc > b) break;
          }
          if (started) ctx.stroke();
        };

        const frame = () => {
          const t = ((Date.now() - T0) % DUR) / DUR;
          const head = t * (S.total + BAND);      // 光带头部走过的弧长
          ctx.clearRect(0, 0, W, H);
          ctx.lineWidth = 2.4 * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

          // 底稿：一直在，不闪不消失
          ctx.strokeStyle = 'rgba(162,154,143,.30)';   // 走查 C37：线稿统一 #A29A8F
          for (const st of S.list) seg(st.pts, 0, st.L);

          // 光带：只有它在动
          ctx.strokeStyle = '#766F65';   // 走查 C37：走光用 --gray
          const a = head - BAND, b = head;
          for (const st of S.list) {
            const s = Math.max(a, st.from), e = Math.min(b, st.from + st.L);
            if (e > s) seg(st.pts, s - st.from, e - st.from);
          }
          // 纸边
          ctx.strokeStyle = 'rgba(162,154,143,.45)'; ctx.lineWidth = 1.2 * k;
          ctx.beginPath(); ctx.moveTo(offX, offY + 100 * k + 6); ctx.lineTo(offX + artW * k, offY + 100 * k + 6); ctx.stroke();

          if (gen !== this._gen || !this.data.show) { this._raf = null; return; }
          this._raf = canvas.requestAnimationFrame(frame);
        };
        frame();
      });
    },

    stop() {
      this._gen = (this._gen || 0) + 1;   // 让在途的 start 回调和下一帧作废
      // requestAnimationFrame 是画布自己的，取消也得找它
      if (this._raf && this._canvas && this._canvas.cancelAnimationFrame) {
        try { this._canvas.cancelAnimationFrame(this._raf); } catch (e) {}
      }
      this._raf = null;
    }
  }
});
