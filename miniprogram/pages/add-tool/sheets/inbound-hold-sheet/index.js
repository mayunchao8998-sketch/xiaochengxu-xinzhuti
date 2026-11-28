// 旧版登记待核 · 弹层业务组件（2026-09-26 审核 5dw ③ / 5eb ③ 第 78 条，规格-78 §三「在哪核」）。
// 旧前端的入库登记没进库存，原样收在 inbound_holds；核的人从待办点开，就地看原样内容和照片，点「入库」或「不入」（不入必须写原因）。
// 照 verify-sheet：多条一张一张来，办完一条接下一条；回「已处理」（别人先核了）同样接下一条
const { submitFlow } = require('../../../../utils/submitFlow.js');
const { alert } = require('../../../../utils/api.js');
const { specShort } = require('../../../../utils/specs.js');
const { isCoil } = require('../../../../utils/speckey.js');   // 问139：盘螺不设件数

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false },
    // 待办卡上那批（qTodo 的 items：{_id, code:车号, date, party, ticketNo, from, rows, photos}）
    list: { type: Array, value: [] }
  },
  data: {
    idx: 0, left: 0, sub: '', rows: [], from: '', ticketNo: '', photos: [],
    dropping: false, reason: '', busy: false, err: ''
  },
  observers: {
    show(v) { if (v) { this.setData({ idx: 0 }); this.loadOne(0); } }
  },
  methods: {
    onSheetClose() { if (this.data.busy) return; this.triggerEvent('close'); },
    loadOne(i) {
      const arr = this.data.list || [];
      const it = arr[i];
      if (!it || !it._id) { this.triggerEvent('close'); return; }
      this.setData({
        sub: (it.code || '') + (it.date ? '　' + it.date : ''), from: it.from || '', ticketNo: it.ticketNo || '',
        photos: Array.isArray(it.photos) ? it.photos : [],
        rows: (it.rows || []).map(x => ({ disp: specShort(x.spec || ''), coil: isCoil(x.spec), pieces: Math.max(0, Math.round(Number(x.pieces || 0))), wText: Number(x.weight || 0).toFixed(3) })),
        left: Math.max(0, arr.length - i - 1), dropping: false, reason: '', err: ''
      });
    },
    viewPhoto(e) {
      const u = e.currentTarget.dataset.u;
      if (u) wx.previewImage({ current: u, urls: this.data.photos });
    },
    onReason(e) { this.setData({ reason: e.detail.value }); },
    tapDrop() {
      if (this.data.busy) return;
      if (!this.data.dropping) { this.setData({ dropping: true, err: '' }); return; }
      if (String(this.data.reason || '').trim().length < 2) return;
      this.send(false);
    },
    tapPass() { if (!this.data.busy) this.send(true); },
    send(pass) {
      const it = (this.data.list || [])[this.data.idx];
      if (!it || !it._id) return;
      this.setData({ busy: true, err: '' });
      const arg = { id: it._id, pass: pass };
      if (!pass) arg.reason = String(this.data.reason || '').trim();
      submitFlow('reviewInboundHold', arg)
        .then(() => this.next())
        .catch(err => {
          const msg = String((err && (err.message || err.msg || err.errMsg)) || '');
          if (msg === '已处理') { this.next(); return; }
          if (err && err.unknown) alert('', err, { form: true });   // 2026-10-05 wsf ⑥补：结果未明，弹层里原字照留，另接共用三条出路，同结果未明共用提示
          this.setData({ busy: false, err: err && err.unknown ? '还没确认是否提交上' : (msg || '没办成，再试一次') });
        });
    },
    next() {
      this.triggerEvent('done');
      const n = this.data.idx + 1;
      this.setData({ busy: false });
      if (n < (this.data.list || []).length) { this.setData({ idx: n }); this.loadOne(n); }
      else this.triggerEvent('close');
    }
  }
});
