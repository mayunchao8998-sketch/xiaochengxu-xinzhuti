// 核对状态胶囊：一致 / 不一致 / 待人工看 / 核对中。只提示，不代表系统做了任何处理。
const TEXT = { ok: '一致', bad: '不一致', manual: '待人工看', checking: '核对中' };
Component({
  properties: {
    state: { type: String, value: 'checking' },   // ok | bad | manual | checking
    text: { type: String, value: '' },
    small: { type: Boolean, value: false }
  },
  data: { label: TEXT.checking },
  observers: {
    'state, text': function (s, t) { this.setData({ label: t || TEXT[s] || '' }); }
  }
});
