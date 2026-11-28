// N13-v4 审批空状态「AI 建议」三张卡（只领导；闻喜库没有审批页，不会走到这里）。
// 数据来自服务端 qApproveSug（纯规则、不调模型），排版和动效时序在 cards.js；.lite 与「减弱动态效果」一律静止、直接显示落定后的数。
const { build, buildDigest } = require('./cards.js');
const { call } = require('../../../utils/api.js');
Component({
  options: { addGlobalClass: false },
  properties: {
    rows: { type: Array, value: [] },   // 问841／问838：整页只这一份，放在招呼语下；无业务、单条、多条三态同一位置，只换内容。取数（qApproveSug）、挑行都在本分包组件里做，主包不背。问854：简报行原样进来，本组件（分包）挑最要紧的 1～3 条：审批 > 资金 > 库存 > 价格；先结论、再依据的数，点行进对应单据或页面
    lite: { type: Boolean, value: false }
  },
  data: { cards: [], picked: [], dk1: false, dk2: false, peT: '', D: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
  observers: {
    rows(r) { const K = { '审批': 0, '资金': 1, '库存': 2, '价格': 3 }; const pk = (r || []).map((x, i) => ({ text: x.text, bi: i, k: K[x.tag] === undefined ? 9 : K[x.tag] })).sort((a, b) => a.k - b.k || a.bi - b.bi).slice(0, 3); const has = w => pk.some(x => String(x.text).indexOf(w) >= 0); this.setData({ picked: pk, dk1: has('已批'), dk2: has('最近批') }); },   // 建议行已经说了「已批」「最近批」的，下面对应卡不再重复一遍
    'peT, rows'(t, r) { this.triggerEvent('pe', { on: !!(t && !(r || []).length) }); },   // 问841：一句话在场时告诉页面，数格区不再说「今天没有要处理的事」
  },
  lifetimes: {
    // 问137：失败不弹错、不挡页，留日志
    attached() { call('qApproveSug').then(d => { const e = d && d.periodEmpty && d.periodEmpty.empty; this.setData({ peT: e ? d.periodEmpty.text : '', cards: e ? buildDigest(d) : build(d) }); }).catch(err => { console.error('[问137] qApproveSug 取数失败，AI 建议区不出', err && (err.message || err.errMsg || err)); }); }
  },
  methods: {
    onPe() { this.triggerEvent('act', { act: 'pe' }); },
    tapRow(e) { this.triggerEvent('row', { i: Number(e.currentTarget.dataset.i) }); },
    tapBtn(e) { this.triggerEvent('act', { act: e.currentTarget.dataset.act, planId: e.currentTarget.dataset.plan || '', kind: e.currentTarget.dataset.kind || '' }); }
  }
});
