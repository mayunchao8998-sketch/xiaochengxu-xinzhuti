// 2026-10-31 问162-02（问205-15/16，预览 162-02a/02b）：报告核数展示件。
// 只展示 qReportCheck 回包（程序核数，数字、状态、出处都是服务端给的），本件不算数、不猜数、不调模型。
// 宿主：问AI 页文件消息之后的一条 AI 消息（kind: 'rcheck'）。
const CHIP = { 库存: '库存', 周报: '周报', 额度: '额度' };
Component({
  properties: {
    d: { type: Object, value: null },
    lite: { type: Boolean, value: false }
  },
  data: { head: [], rows: [], judg: [], wrap: false, open: false, sh: null, shOn: false },
  observers: {
    d: function (d) {
      if (!d || !d.ready) { this.setData({ head: [], rows: [], judg: [] }); return; }
      const c = d.counts || {};
      const head = [{ k: '抽出（个）', v: String(c.n || 0), t: '' }, { k: '对上（个）', v: String(c.ok || 0), t: '' },
        { k: '有差（个）', v: String(c.diff || 0), t: c.diff ? 'warn' : '' }, { k: '写反（处）', v: String(c.rev || 0), t: c.rev ? 'bad' : '' }];
      if (c.none) head.splice(3, 0, { k: '取不到（个）', v: String(c.none), t: 'warn' });
      if (c.noauth) head.splice(3, 0, { k: '无权核（个）', v: String(c.noauth), t: '' });
      const rows = (d.rows || []).map(function (r, i) {
        const na = r.state === 'noauth', none = r.state === 'none';
        return { i: i, id: r.id, label: r.label, said: r.said, sys: na ? '无权核' : (none ? '—' : r.sys), diff: na ? '—' : (none ? '未取到' : r.diff), st: r.state,
          neg: r.state === 'diff' && /^−/.test(r.diff), pos: r.state === 'diff' && /^\+/.test(r.diff), chip: CHIP[r.tag] || r.tag || (na ? '无权核' : '') };
      });
      const judg = (d.judg || []).map(function (j, i) {
        return { i: i, id: j.id, state: j.state, title: j.title, said: j.said, sys: j.sys, cells: (j.cells || []).map(function (q) { return { k: q.k, v: q.v, neg: /^−/.test(q.v) }; }), tags: (j.tags || []).concat(j.at ? ['报告第 ' + j.at + ' 行'] : []) };
      });
      this.setData({ head: head, rows: rows, judg: judg, wrap: head.length > 4 });
    }
  },
  methods: {
    toggle() { this.setData({ open: !this.data.open }); },
    // 点一行：出处半屏（来源、期间、口径、快照版本、系统算的、取数时间）
    openSrc(e) {
      const i = Number(e.currentTarget.dataset.i), kind = String(e.currentTarget.dataset.kind || 'row');
      const d = this.data.d || this.properties.d || {}, p = d.prov || null;
      const r = kind === 'judg' ? this.data.judg[i] : this.data.rows[i];
      if (!r || r.st === 'noauth' || r.state === 'noauth') return;
      const cell = kind === 'judg' ? { k: '系统算的', v: r.sys || '—' } : { k: '系统算的（' + (r.unit || '') + '）', v: r.sys };
      this.setData({ shOn: true, sh: { title: r.label || r.title, item: r.label || r.title || '—', src: p ? p.source : '读不到', period: p ? p.start.slice(5) + ' 至 ' + p.end.slice(5) : '—', formula: p ? 'FIFO　口径 ' + p.policy : '—', rev: p ? p.rev : '—', sys: kind === 'judg' ? (r.sys || '—') : (r.sys || '—'), asOf: p ? String(p.asOf).slice(5) : '—', cellK: cell.k, canGo: !!p } });
    },
    closeSrc() { this.setData({ shOn: false }); },
    goWeekly() { const p = (this.properties.d || {}).prov; require('../../../../utils/go.js').go('navigateTo', (p && p.page) || '/pages/report/index', { what: '周报' }); }
  }
});
