// 核实到货 · 弹层业务组件（2026-09-20，规格 docs/规格-库管待办接弹层-20260920.md 第二节）。
// 由来：这件事本身极简单（拍一张实物凭证 → 传云存储 → 调 verifyOrder，见 pages/detail:1132），
// 却被摊成四步：待办 → 流水页列表 → **自己找是哪张单** → 进详情 → 滚到按钮。三步是界面造成的。
// 死线（规格第 1 条）：**点开就是这一张单，不在弹层里再给一个列表让他选。**
// 多张待核时一张一张来：核完一张原地接上下一张（「还有 N 张」），不回列表、不跳页。
// pages/detail:397 那个按钮保留不动——弹层是新增的近路，不是替换。
const { call } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { specShort } = require('../../utils/specs.js');

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false },
    // 待办卡上那批单（qTodo 的 items：{_id, code, date, party}），组件自己一张一张走
    list: { type: Array, value: [] }
  },
  data: {
    idx: 0, left: 0,
    code: '', party: '', date: '', truck: '', rows: [],
    photo: '', busy: false, loading: false, err: ''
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
      this.setData({ loading: true, err: '', photo: '', rows: [], code: it.code || '', party: it.party || '', date: it.date || '',
                     left: Math.max(0, arr.length - i - 1) });
      call('qOrderDoc', { id: it._id })
        .then(res => {
          const d = (res && res.order) || {};
          this.setData({
            loading: false,
            code: d.code || it.code || '', party: d.party || it.party || '',
            date: String(d.date || it.date || '').slice(0, 10), truck: d.truck || '',
            // 把货摆出来（规格第 2 条）：他是对着实物核，屏幕上得有东西可对
            rows: (d.items || []).map(x => ({
              disp: specShort(x.spec || ''), grade: x.grade || '',
              pieces: Math.max(0, Math.round(Number(x.pieces || 0))),
              wText: Number(x.weight || 0).toFixed(3)
            }))
          });
        })
        .catch(err => this.setData({ loading: false, err: String((err && (err.msg || err.errMsg)) || '这张单没读出来，关掉重进试试') }));
    },
    pickPhoto() {
      if (this.data.busy) return;
      wx.chooseMedia({
        count: 1, mediaType: ['image'], sourceType: ['camera', 'album'], sizeType: ['compressed'],
        success: res => { this.setData({ photo: (res.tempFiles[0] || {}).tempFilePath || '', err: '' }); },
        fail: () => {}
      });
    },
    // 没拍照片时按钮置灰（规格第 3 条）：服务端本来就要凭证，能不让他白点一次就别让他点
    submit() {
      if (this.data.busy || !this.data.photo) return;
      const it = (this.data.list || [])[this.data.idx];
      if (!it || !it._id) return;
      this.setData({ busy: true, err: '' });
      wx.cloud.uploadFile({ cloudPath: 'verify/' + it._id + '-' + Date.now() + '.jpg', filePath: this.data.photo })
        .then(r => submitFlow('verifyOrder', { id: it._id, photo: r.fileID }))
        .then(() => {
          this.triggerEvent('done');                 // 宿主刷新待办：办完这条自己消失
          const next = this.data.idx + 1;
          this.setData({ busy: false });
          if (next < (this.data.list || []).length) { this.setData({ idx: next }); this.loadOne(next); }
          else this.triggerEvent('close');           // 都核完了，弹层自己收掉，不跳页
        })
        .catch(err => {
          // 失败：错误写在弹层里、**照片留着不用重拍**（规格第 5 条）
          this.setData({ busy: false, err: err && err.unknown ? '还没确认是否提交上' : String((err && (err.message || err.msg || err.errMsg)) || '没核上，再试一次') });   // 2026-09-24 F11 话术（设计复核 202，审核定）②：原话照显示
        });
    }
  }
});
