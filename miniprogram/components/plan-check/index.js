// 2026-10-31 问162-01（问205-13/14，预览 162-01a/01b）：计划偏离检查展示件。
// 只展示 qPlanCheck 回包（程序判定，数字、标签、状态都是服务端给的），本件不算数、不猜数、不调模型。
// 宿主：计划详情「审批要看的」（mode=card，领导视角）、提货计划提交前半屏（mode=sheet，业务经理视角）。
const LBL = { ok: '符合', dev: '偏离', block: '拦下', tbd: '未判', noauth: '无权核', rec: '已记入' };
Component({
  properties: {
    d: { type: Object, value: null },      // qPlanCheck 回包；null＝还没取到，不出
    mode: { type: String, value: 'card' },  // card：审批；sheet：提交前
    lite: { type: Boolean, value: false },
    // 问162-35/36：底栏三态（宿主选接）。''＝不出；pending＝待审（驳回／批准）；approved＝已批准（只记不拦）；rejected＝已驳回。事件 reject／approve 抛给宿主
    bar: { type: String, value: '' },
    busy: { type: Boolean, value: false }
  },
  data: { head: [], rows: [], flat: [], allOk: false },
  observers: {
    'd, mode': function (d, mode) {
      if (!d || !Array.isArray(d.items)) { this.setData({ head: [], rows: [], flat: [], allOk: false }); return; }
      const c = d.counts || {}, sheet = mode === 'sheet';
      const w = (c.tbd || 0) + (c.noauth || 0);
      const head = sheet
        ? [{ k: '拦下（项）', v: String(c.block || 0), t: c.block ? 'bad' : '' }, { k: '提示（项）', v: String((c.dev || 0) - (c.block || 0)), t: (c.dev - c.block) > 0 ? 'warn' : '' }, { k: '符合（项）', v: String(c.ok || 0), t: '' }]
        : [{ k: '检查（项）', v: String(c.total || 0), t: '' }, { k: '符合（项）', v: String(c.ok || 0), t: '' },
          { k: (c.rec ? '记入' : '偏离') + '（项）', v: String(c.rec ? c.rec : (c.dev || 0)), t: (c.rec || c.dev) ? 'warn' : '' }];
      // 展开项：偏离／拦下／已记入带数格；符合、无权核只留一行
      const rows = [], flat = [];
      d.items.forEach(function (x) {
        const open = (x.state === 'dev' || x.state === 'block' || x.state === 'rec' || x.state === 'tbd') && x.cells && x.cells.length;
        const label = sheet && x.state === 'dev' ? '提示' : LBL[x.state] || '';
        const cells = (x.cells || []).map(function (q) { const v = (q.v === '' || q.v === null || q.v === undefined) ? '—' : String(q.v); return { k: q.k, v: v, neg: /^−/.test(v), pos: /^\+/.test(v) && x.state !== 'ok' }; });
        const o = { id: x.id, name: x.name, st: x.state, label: label, cells: cells, tags: (x.tags || []).map(function (t) { return t.k + (t.v ? ' ' + t.v : ''); }), lines: x.lines || [], flag: x.flag || '' };
        (open ? rows : flat).push(o);
      });
      // 全部符合：回包里每一项都是符合（只读回包状态，不算数）
      const allOk = d.items.length > 0 && d.items.every(function (x) { return x.state === 'ok'; });
      this.setData({ head: head, rows: rows, flat: flat, allOk: allOk });
    }
  },
  methods: {
    onReject() { if (!this.properties.busy) this.triggerEvent('reject'); },
    onApprove() { if (!this.properties.busy) this.triggerEvent('approve'); }
  }
});
