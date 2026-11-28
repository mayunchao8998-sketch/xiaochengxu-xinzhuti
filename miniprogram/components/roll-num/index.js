// 2026-10-05 V2 丙 05 数字翻滚（盘点表 05；用户 10-05 定「做」）：数格里的金额、吨数、件数改由本组件显示。
// 值变了：变化的位逐位翻滚，右边位先动、错 70ms，没变的位不动；760ms cubic-bezier(.2,.8,.2,1)，只动 transform。
// 直接换数的情形：首次显示；新旧任一边没有数字（读不到的「—」）；.lite；同屏正在翻的位数会超过 12。
// 减弱动态效果：过渡只写在 @media (prefers-reduced-motion:no-preference) 里，其余情形同样直接落到末值。
let inflight = 0;
function plan(o, n) {
  if (o === n || !/\d/.test(o) || !/\d/.test(n)) return null;
  const cells = []; let cnt = 0, maxk = 0;
  for (let i = 0; i < n.length; i++) {
    const c = n[i], k = n.length - i, oc = o[o.length - k] || '';
    if (!/\d/.test(c)) { cells.push({ d: 0, c }); continue; }
    const t = +c, f = /\d/.test(oc) ? +oc : 0;
    if (t !== f) { cnt++; if (k > maxk) maxk = k; }
    cells.push({ d: 1, t, f, ch: t !== f, k });
  }
  return cnt ? { cells, cnt, maxk } : null;
}
Component({
  properties: { v: { type: null, value: '' } },
  data: { s: '', cells: null },
  observers: { v(x) { this._to(x == null ? '' : String(x)); } },
  lifetimes: { detached() { this._stop(); } },
  methods: {
    _stop() { clearTimeout(this._t1); clearTimeout(this._t2); if (this._n) { inflight -= this._n; this._n = 0; } },
    _to(nv) {
      const ov = this._last; this._last = nv; this._stop();
      const p = ov == null || this.data.lite ? null : plan(ov, nv);
      if (!p || inflight + p.cnt > 12) { this.setData({ s: nv, cells: null }); return; }
      inflight += p.cnt; this._n = p.cnt;
      this.setData({ s: nv, cells: p.cells.map((c) => (c.d ? Object.assign({ y: c.f, go: false }, c) : c)) });
      this._t1 = setTimeout(() => {
        this.setData({ cells: p.cells.map((c) => (c.d ? Object.assign({ y: c.t, go: c.ch }, c) : c)) });
        this._t2 = setTimeout(() => { this._stop(); this.setData({ cells: null }); }, 760 + p.maxk * 70 + 80);
      }, 34);
    }
  }
});
