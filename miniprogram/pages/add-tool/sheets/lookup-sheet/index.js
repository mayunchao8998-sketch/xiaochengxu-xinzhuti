const AI = require('../../../../utils/ai.js');
const UP = require('../../../../utils/upimg.js');   // 选图后先压缩、超 7MB 不传
const { okSize } = require('../../../../utils/filesize.js');
const R = require('../../../../utils/role.js');

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false }
  },
  data: {
    busy: false,
    fileName: '',
    done: false,
    rows: [],
    total: 0,
    hit: 0,
    error: '',
    aiTip: ''
  },
  observers: {
    show(v) { if (v) this.reset(); }
  },
  methods: {
    onSheetClose() { if (this.data.busy) return; this.triggerEvent('close'); },

    chooseFile() {
      wx.chooseMessageFile({
        count: 1, type: 'file', extension: ['xlsx', 'xls'],
        success: res => {
          var f = res.tempFiles[0];
          if (!okSize(f, '查价表')) return;
          this.run(f.path, f.name, false);
        },
        fail: function () {}
      });
    },

    choosePic() {
      wx.chooseMedia({
        count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['original'],
        success: res => {
          var that = this;
          UP.prep(res.tempFiles[0].tempFilePath).then(function (fp) { if (fp) that.run(fp, '清单图片.png', true); });
        },
        fail: function () {}
      });
    },

    run(path, name, isImage) {
      this._file = '';
      this.setData({ busy: true, error: '', aiTip: '', done: false, fileName: String(name || '').replace(/\.[a-zA-Z0-9]+$/, '') });
      wx.showLoading({ title: isImage ? '识别中' : '解析中', mask: true });
      var ext = (String(name).split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      var that = this;
      AI.upPath('lookup/', ext || (isImage ? 'png' : 'xlsx')).then(cp => wx.cloud.uploadFile({
        cloudPath: cp,
        filePath: path
      }))
      .then(function (r) { that._file = r.fileID; return wx.cloud.callFunction({
        name: 'settle',
        data: { action: 'lookupStock', fileID: r.fileID, isImage: isImage }
      }); })
      .then(function (r) {
        wx.hideLoading();
        var d = (r && r.result) || {};
        if (!d.ok) {
          that.setData({ busy: false, error: d.msg || '查库失败', aiTip: '' });
          if (!isImage && /认出钢筋规格/.test(d.msg || '')) that.aiSpecs(that._file);
          return;
        }
        that.setData({ busy: false, done: true, rows: d.rows || [], total: d.total || 0, hit: d.hit || 0 });
      })
      .catch(function (err) {
        wx.hideLoading();
        var m = String((err && err.errMsg) || err);
        console.error('查库失败', m);
        that.setData({ busy: false, error: '服务暂不可用，请稍后再试或联系管理员' });
      });
    },

    aiSpecs(fileID) {
      var that = this;
      AI.on().then(function (on) { return on && AI.ask('specNorm', { fileID: fileID }); }).then(function (d) {
        if (!d || that._file !== fileID || !that.data.error) return;
        var got = (d.items || []).filter(function (x) { return x.spec; }).map(function (x) { return x.spec; });
        var uniq = got.filter(function (s, i) { return got.indexOf(s) === i; }).slice(0, 6);
        if (!uniq.length) return;
        that.setData({ aiTip: 'AI 看着像：' + uniq.join('、') + (got.filter(function (s, i) { return got.indexOf(s) === i; }).length > 6 ? ' 等' : '') + '。把清单的规格写成这种格式再查（' + AI.NOTE + '）' });
      });
    },

    reset() {
      this.setData({ aiTip: '', done: false, rows: [], fileName: '', error: '', total: 0, hit: 0, busy: false });
    }
  }
});
