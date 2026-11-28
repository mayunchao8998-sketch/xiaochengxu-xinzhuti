// 识别结果确认弹层（① 厚玻璃底部弹层）
// 规则识别的结果立即显示、立即可确认；后台 AI 校对（ai.docShadow）完成后，有分歧的字段下面出现
// 「AI 校对：xxx」+「采纳 / 忽略」。AI 的值只有人点「采纳」才替换。主按钮永远可点。
//
// 用法：
//   <ai-confirm show="{{cfShow}}" fields="{{cfFields}}" kind="outBill" file-id="{{fileID}}"
//               bindconfirm="onCfConfirm" bindedit="onCfEdit" bindclose="onCfClose" />
//   fields：[{ key:'rows.0.weight', label:'Φ16×9000 吨数', value:'30.100', low:false }]
//   key 与 ai 云函数 doc.flatten 的字段路径一致，校对结果按 key 对上。
//   confirm 事件 detail：{ values:{ key: 最终值 }, adopted:[被采纳的 key] }——页面拿去走原有写接口。
const { ask } = require('../../utils/ai.js');
const POLL_MS = 3000, POLL_MAX = 20;

Component({
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '核对 AI 识别结果' },
    fields: { type: Array, value: [] },
    kind: { type: String, value: '' },
    fileId: { type: String, value: '' },
    fallback: { type: Boolean, value: false }   // 规则识别失败、由 AI 兜底识别时为 true
  },
  data: { rows: [], checking: false, unseen: 0, MK_LOW: { st: 'low' }, MK_AI: { st: 'ai' } },
  observers: {
    'show, fields': function (show, fields) {
      if (!show) { this._stop(); return; }
      const rows = (fields || []).map(f => Object.assign({ seen: !f.low, ai: null, state: '' }, f));
      this.setData({ rows, unseen: rows.filter(r => r.low && !r.seen).length });
      if (this.data.kind && this.data.fileId && !this.data.fallback) this._poll();
    }
  },
  lifetimes: { detached() { this._stop(); } },
  methods: {
    _stop() { this._gen = (this._gen || 0) + 1; if (this._t) clearTimeout(this._t); this._t = null; this._n = 0; if (this.data.checking) this.setData({ checking: false }); },
    _poll() {
      this._stop();
      // 代次守卫（走查）：请求还在路上时弹层被重开，_stop 只清得掉定时器，
      // 在途的那次 then 回来照样会再排一轮，于是两条轮询链并行跑
      const gen = (this._gen = (this._gen || 0) + 1);
      this.setData({ checking: true });
      const tick = () => {
        this._n = (this._n || 0) + 1;
        ask('qDoc', { kind: this.data.kind, fileID: this.data.fileId }).then(d => {
          if (gen !== this._gen) return;
          if (!this.data.show) return;
          if (d && d.status === 'done') { this._apply(d); this.setData({ checking: false }); return; }
          if (!d || d.status === 'failed' || this._n >= POLL_MAX) { this.setData({ checking: false }); return; }
          this._t = setTimeout(tick, POLL_MS);
        });
      };
      this._t = setTimeout(tick, 1500);
    },
    _apply(d) {
      const diff = {};
      (d.diffs || []).forEach(x => { diff[x.field] = x.ai; });
      const low = {};
      (d.low || []).forEach(k => { low[k] = true; });
      const rows = this.data.rows.map(r => {
        const has = Object.prototype.hasOwnProperty.call(diff, r.key) && diff[r.key] !== null && diff[r.key] !== undefined && diff[r.key] !== '';
        return Object.assign({}, r, { ai: has ? String(diff[r.key]) : null, state: has ? 'pending' : '' });
      });
      this.setData({ rows });
    },
    onSeen(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (!this.data.rows[i] || this.data.rows[i].seen) return;
      this.setData({ ['rows[' + i + '].seen']: true }, () => this.setData({ unseen: this.data.rows.filter(r => r.low && !r.seen).length }));
    },
    onAdopt(e) {
      const i = Number(e.currentTarget.dataset.i);
      const r = this.data.rows[i]; if (!r) return;
      this.setData({ ['rows[' + i + '].value']: r.ai, ['rows[' + i + '].state']: 'adopted', ['rows[' + i + '].seen']: true },
        () => this.setData({ unseen: this.data.rows.filter(x => x.low && !x.seen).length }));
    },
    onIgnore(e) {
      const i = Number(e.currentTarget.dataset.i);
      this.setData({ ['rows[' + i + '].state']: 'ignored', ['rows[' + i + '].seen']: true },
        () => this.setData({ unseen: this.data.rows.filter(x => x.low && !x.seen).length }));
    },
    onConfirm() {
      const values = {}, adopted = [];
      this.data.rows.forEach(r => { values[r.key] = r.value; if (r.state === 'adopted') adopted.push(r.key); });
      this._stop();
      this.triggerEvent('confirm', { values, adopted });
    },
    onEdit() { this._stop(); this.triggerEvent('edit'); },
    onClose() { this._stop(); this.triggerEvent('close'); },
    noop() {}
  }
});
