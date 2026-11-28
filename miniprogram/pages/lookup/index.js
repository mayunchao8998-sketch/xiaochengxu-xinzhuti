// 查库存：传一张清单（Excel 或图片），逐条比对当前结存，报有无 / 在库多少吨
const AI = require('../../utils/ai.js');
const UP = require('../../utils/upimg.js');   // 选图后先压缩、超 7MB 不传
const { okSize } = require('../../utils/filesize.js');   // 选文件后、上传前的大小闸
const R = require('../../utils/role.js');

Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,
    lite: false,

    busy: false,
    fileName: '',
    done: false,
    rows: [],
    total: 0,
    hit: 0,
    error: ''
  },

  onLoad() {
    this.setData({ lite: require('../../utils/lite.js').lite() });   // 降级帧，同 aitrade/list
    // 走查 ⑫-1：拍照查单是内部工具，客户和闻喜库不给进（服务端也拦，这里是不让人先看见半页）
    if (!R.guardPage(['keeper', 'purchase', 'sales', 'boss'])) return;
  },

  // 从聊天记录选 Excel 清单
  chooseFile() {
    wx.chooseMessageFile({
      count: 1, type: 'file', extension: ['xlsx', 'xls'],
      success: res => {
        const f = res.tempFiles[0];
        if (!okSize(f, '查价表')) return;   // 大小闸（2026-09-20，utils/filesize.js 全项目一份）
        this.run(f.path, f.name, false);
      },
      fail: () => {}
    });
  },

  // 从相册/拍照选清单图片
  choosePic() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['original'],
      success: res => {
        UP.prep(res.tempFiles[0].tempFilePath).then(fp => { if (fp) this.run(fp, '清单图片.png', true); });
      },
      fail: () => {}
    });
  },

  run(path, name, isImage) {
    this._file = '';
    this.setData({ busy: true, error: '', aiTip: '', done: false, fileName: String(name || '').replace(/\.[a-zA-Z0-9]+$/, '') });   // 显示不带扩展名
    wx.showLoading({ title: isImage ? '识别中' : '解析中', mask: true });
    const ext = (String(name).split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    AI.upPath('lookup/', ext || (isImage ? 'png' : 'xlsx')).then(cp => wx.cloud.uploadFile({
      cloudPath: cp,
      filePath: path
    }))
    .then(r => { this._file = r.fileID; return wx.cloud.callFunction({
      name: 'settle',
      data: { action: 'lookupStock', fileID: r.fileID, isImage: isImage }
    }); })
    .then(r => {
      wx.hideLoading();
      const d = (r && r.result) || {};
      if (!d.ok) {
        this.setData({ busy: false, error: d.msg || '查库失败', aiTip: '' });
        if (!isImage && /认出钢筋规格/.test(d.msg || '')) this.aiSpecs(this._file);
        return;
      }
      this.setData({ busy: false, done: true, rows: d.rows || [], total: d.total || 0, hit: d.hit || 0 });
    })
    .catch(err => {
      wx.hideLoading();
      const m = String((err && err.errMsg) || err);
      console.error('查库失败', m);   // 走查 L22：原始错误只打日志
      this.setData({ busy: false, error: '服务暂不可用，请稍后再试或联系管理员' });
    });
  },

  // 规则没认出规格：请 AI 读一遍清单，只给「看着像」的提示，不替人去查
  aiSpecs(fileID) {
    AI.on().then(on => on && AI.ask('specNorm', { fileID: fileID })).then(d => {
      if (!d || this._file !== fileID || !this.data.error) return;
      const got = (d.items || []).filter(x => x.spec).map(x => x.spec);
      const uniq = got.filter((s, i) => got.indexOf(s) === i).slice(0, 6);
      if (!uniq.length) return;
      this.setData({ aiTip: 'AI 看着像：' + uniq.join('、') + (got.filter((s, i) => got.indexOf(s) === i).length > 6 ? ' 等' : '') + '。把清单的规格写成这种格式再查（' + AI.NOTE + '）' });
    });
  },

  reset() {
    this.setData({ aiTip: '', done: false, rows: [], fileName: '', error: '', total: 0, hit: 0 });
  }
});
