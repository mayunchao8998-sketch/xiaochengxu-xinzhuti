// 问168 选项行：无底、无线、整行可点；点中后收成一行灰字，不再可点。逻辑全在页面里，这里只发事件。
// 问1191 提问卡：pk.questions 有题时画 Claude 式卡（卡头问句＋翻页、单选圈＋标题＋一行说明、末项「其他」、底部「跳过」「下一步」）；
//   选项只在卡内选中，点「下一步」才发事件：单题发 {oid}／{other}／{skip,oid}，多题答完发 {multi:拼好的一句}。没有 questions 照旧画选项行。
Component({
  options: { addGlobalClass: false },
  properties: {
    pk: { type: Object, value: null },
    steps: { type: Array, value: [] },
    sel: { type: String, value: '' },
    selt: { type: String, value: '' },
    off: { type: Boolean, value: false }
  },
  data: { selT: '', qi: 0, qs: [], ans: {}, oth: {}, cur: null, step: '', canNext: false, other: false },
  observers: {
    'pk, sel, selt': function (pk, sel, selt) {
      let t = '';
      if (pk && sel) {
        if (selt) t = selt;
        else { const o = (pk.opts || []).find(x => x.oid === sel); t = o ? (o.act === 'cancel' ? '已取消' : '已选：' + o.t) : ''; }
      }
      this.setData({ selT: t });
      if (this.data.qs && this.data.qs.length) this.paint();
    },
    'pk': function (pk) {
      const qs = pk && Array.isArray(pk.questions) ? pk.questions : [];
      if (qs === this.data.qs) return;
      const ans = {};
      qs.forEach(q => { const r = (q.opts || []).find(o => o.tone === 'rec'); if (r) ans[q.qid] = r.oid; });   // 默认项预选；没有默认项就不预选
      this.setData({ qs, qi: 0, ans, oth: {} }); this.paint();
    }
  },
  methods: {
    paint() {
      const { qs, qi, ans, oth } = this.data;
      const q = qs[qi];
      if (!q) { this.setData({ cur: null, step: '', canNext: false, other: false }); return; }
      const a = ans[q.qid] || '', isO = a === '__o', txt = oth[q.qid] || '';
      const rows = q.opts.map(o => ({ oid: o.oid, t: o.t, desc: o.desc, on: a === o.oid }));
      if (q.other) rows.push({ oid: '__o', t: '其他', desc: '', on: isO, input: true, ph: q.other.ph });
      const n = qs.length;
      this.setData({
        cur: { qid: q.qid, lead: q.lead, rows, skipT: q.skip ? q.skip.t : '', hasSkip: !!q.skip, last: qi >= n - 1 },
        step: n > 1 ? (qi + 1) + ' / ' + n : '', multiN: n > 1, prevOff: qi <= 0, nextOff: qi >= n - 1,
        canNext: isO ? !!txt.trim() : !!a, other: isO, otherTxt: txt
      });
    },
    tap(e) {
      if (this.data.sel) return;
      const oid = e.currentTarget.dataset.oid;
      this.triggerEvent('pick', { oid });
    },
    // 卡内选一项（只记下，不发）
    choose(e) {
      if (this.data.sel) return;
      const q = this.data.qs[this.data.qi]; if (!q) return;
      this.setData({ ans: Object.assign({}, this.data.ans, { [q.qid]: e.currentTarget.dataset.oid }) }); this.paint();
    },
    typing(e) {
      const q = this.data.qs[this.data.qi]; if (!q) return;
      this.setData({ oth: Object.assign({}, this.data.oth, { [q.qid]: String(e.detail.value || '').slice(0, 200) }) }); this.paint();
    },
    go(e) {
      const d = Number(e.currentTarget.dataset.d), k = this.data.qi + d;
      if (k < 0 || k >= this.data.qs.length) return;
      this.setData({ qi: k }); this.paint();
    },
    skip() {
      if (this.data.sel) return;
      const { qs, qi } = this.data, q = qs[qi]; if (!q || !q.skip) return;
      const ans = Object.assign({}, this.data.ans, { [q.qid]: '__s' });
      if (qi < qs.length - 1) { this.setData({ ans, qi: qi + 1 }); this.paint(); return; }
      this.setData({ ans }); this.finish(true);
    },
    next() {
      if (this.data.sel || !this.data.canNext) return;
      const { qs, qi } = this.data;
      if (qi < qs.length - 1) { this.setData({ qi: qi + 1 }); this.paint(); return; }
      this.finish(false);
    },
    // 答完最后一题：单题发原选项（走签名），多题把各题答案的 send 拼成一句
    finish(skipLast) {
      const { qs, ans, oth } = this.data;
      if (qs.length === 1) {
        const q = qs[0], a = ans[q.qid];
        if (skipLast || a === '__s') { this.triggerEvent('pick', { skip: true, oid: q.skip && q.skip.oid ? q.skip.oid : '' }); return; }
        if (a === '__o') { this.triggerEvent('pick', { other: String(oth[q.qid] || '').trim() }); return; }
        this.triggerEvent('pick', { oid: a });
        return;
      }
      const parts = [];
      qs.forEach(q => {
        const a = ans[q.qid];
        if (a === '__o') { const t = String(oth[q.qid] || '').trim(); if (t) parts.push(t); return; }
        if (!a || a === '__s') return;
        const o = q.opts.find(x => x.oid === a);
        if (o) parts.push(o.send || o.t);
      });
      if (!parts.length) { this.triggerEvent('pick', { skip: true, oid: '' }); return; }
      this.triggerEvent('pick', { multi: parts.join('；') });
    }
  }
});
