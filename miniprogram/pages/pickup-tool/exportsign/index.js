// ⑪ 导出成功：单据描出来 + 盖章。用法：
//   <exportsign id="es" />
//   this.selectComponent('#es').play({ text: '提货申请单已导出',
//     cells: [{ k: '车数', v: 3, u: '车' }, { k: '吨数', v: '84.359', u: '吨' }] })
//   两个及以上的数一律走 cells（数格：标签上、数字下，同 18 批次明细）；只有一个数、或只传字符串，仍是单行文字。
// play() 自带收场，页面不用管什么时候关。
//
// 时序：轮廓 .95s 描完 → 内容三行各 .4s 依次描 → 1.25s 时章砸下来（纸跟着震一下）
//      → 1.42s 一道光掠过纸面、文字浮起 → 2.4s 整张往上抬着淡出。
// 全程约 2.7 秒。比通用对勾长，但这一步一天最多做几次，值得。

const OUTLINE = 'M12,6 H74 L100,32 V140 H12 Z';      // 单据轮廓（右上角折角）
const FOLD    = 'M74,6 V32 H100';                     // 折角
const LINES   = ['M28,56 H84', 'M28,74 H84', 'M28,92 H60'];

function parse(d) {
  const t = d.match(/[MHVLZ][^MHVLZ]*/g) || [];
  const pts = []; let x = 0, y = 0, sx = 0, sy = 0;
  for (const seg of t) {
    const c = seg[0], n = (seg.slice(1).match(/-?\d+(\.\d+)?/g) || []).map(Number);
    if (c === 'M') { x = n[0]; y = n[1]; sx = x; sy = y; pts.push([x, y]); }
    else if (c === 'H') { for (const v of n) { x = v; pts.push([x, y]); } }
    else if (c === 'V') { for (const v of n) { y = v; pts.push([x, y]); } }
    else if (c === 'L') { for (let i = 0; i < n.length; i += 2) { x = n[i]; y = n[i + 1]; pts.push([x, y]); } }
    else if (c === 'Z') { x = sx; y = sy; pts.push([x, y]); }
  }
  return pts;
}
function seglen(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return L;
}

Component({
  properties: { text: { type: String, value: '' }, receipt: { type: Boolean, value: false }, lite: { type: Boolean, value: false } },
  data: { show: false, stamped: false, out: false, cells: [] },
  lifetimes: { detached() { this.stop(); } },
  // 走查 C36：页面切到后台时停掉描线的逐帧绘制（收场计时照旧，done 回调不受影响）
  pageLifetimes: {
    hide() {
      if (this._raf && this._canvas && this._canvas.cancelAnimationFrame) {
        try { this._canvas.cancelAnimationFrame(this._raf); } catch (e) {}
      }
      this._raf = null;
    }
  },
  methods: {
    noop() {},   // 走查 V3：动画期间拦住滑动
    play(text, done) {
      if (typeof text === 'string') this.setData({ text: text, cells: [] });
      else if (text && typeof text === 'object') {
        // 缺值补「—」，不让 undefined / null 进格子
        const cells = (Array.isArray(text.cells) ? text.cells : []).map(c => {
          const v = c && c.v;
          return { k: (c && c.k) || '', v: (v === undefined || v === null || v === '') ? '—' : String(v), u: (c && c.u) || '' };
        });
        this.setData({ text: text.text || '', cells: cells });
      }
      this.setData({ show: true, stamped: false, out: false });
      wx.nextTick(() => { if (!this.properties.receipt) this.draw(); });
      if (this._t1) clearTimeout(this._t1);
      if (this._t2) clearTimeout(this._t2);
      if (this._t3) clearTimeout(this._t3);
      this._t1 = setTimeout(() => this.setData({ stamped: true }), 1250);
      // 先挂 out 让它自己抬着淡出去，.3s 后才真的拆掉节点 —— 直接 show:false 是「啪」地没了
      this._t2 = setTimeout(() => this.setData({ out: true }), 2400);
      this._t3 = setTimeout(() => {
        this.stop();
        this.setData({ show: false, stamped: false, out: false, cells: [] });
        if (typeof done === 'function') done();
      }, 2700);
    },

    draw() {
      const q = this.createSelectorQuery();
      q.select('#escv').fields({ node: true, size: true }).exec(res => {
        const r = res && res[0];
        if (!r || !r.node) return;
        const canvas = r.node, ctx = canvas.getContext('2d');
        const dpr = (wx.getSystemInfoSync().pixelRatio) || 2;
        const W = r.width, H = r.height;
        canvas.width = W * dpr; canvas.height = H * dpr;
        ctx.scale(dpr, dpr);
        this._canvas = canvas;

        // 轮廓 + 折角一组（先），三行内容一组（后，各自错开）
        const A = [OUTLINE, FOLD].map(d => { const p = parse(d); return { p, L: seglen(p) }; });
        const B = LINES.map(d => { const p = parse(d); return { p, L: seglen(p) }; });
        const k = Math.min(W / 112, H / 148);
        const offX = (W - 112 * k) / 2, offY = (H - 148 * k) / 2;
        const T0 = Date.now();
        const ease = t => 1 - Math.pow(1 - t, 3);

        const drawTo = (pts, upto) => {
          if (upto <= 0) return;
          let acc = 0;
          ctx.beginPath();
          ctx.moveTo(offX + pts[0][0] * k, offY + pts[0][1] * k);
          for (let i = 1; i < pts.length; i++) {
            const p0 = pts[i - 1], p1 = pts[i];
            const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy);
            if (acc + L <= upto) ctx.lineTo(offX + p1[0] * k, offY + p1[1] * k);
            else {
              const t = Math.max(0, (upto - acc) / L);
              ctx.lineTo(offX + (p0[0] + dx * t) * k, offY + (p0[1] + dy * t) * k);
              break;
            }
            acc += L;
          }
          ctx.stroke();
        };

        const frame = () => {
          const ms = Date.now() - T0;
          ctx.clearRect(0, 0, W, H);
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';

          // 轮廓：0 → 950ms
          ctx.strokeStyle = '#A29A8F'; ctx.lineWidth = 2.4 * k;   // 走查 C37
          const ta = Math.min(1, ms / 950), totalA = A.reduce((s, x) => s + x.L, 0);
          let doneA = totalA * ease(ta), accA = 0;
          for (const st of A) { if (doneA <= accA) break; drawTo(st.p, Math.min(st.L, doneA - accA)); accA += st.L; }

          // 内容三行：各自 400ms，起点错开 120ms
          ctx.strokeStyle = '#A29A8F'; ctx.lineWidth = 2 * k;
          B.forEach((st, i) => {
            const t = Math.min(1, Math.max(0, (ms - (620 + i * 120)) / 400));
            if (t > 0) drawTo(st.p, st.L * ease(t));
          });

          if (ms < 1150) this._raf = canvas.requestAnimationFrame(frame);
          else this._raf = null;
        };
        frame();
      });
    },

    stop() {
      if (this._raf && this._canvas && this._canvas.cancelAnimationFrame) {
        try { this._canvas.cancelAnimationFrame(this._raf); } catch (e) {}
      }
      this._raf = null;
      if (this._t1) { clearTimeout(this._t1); this._t1 = null; }
      if (this._t2) { clearTimeout(this._t2); this._t2 = null; }
      if (this._t3) { clearTimeout(this._t3); this._t3 = null; }
    }
  }
});
