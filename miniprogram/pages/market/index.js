// 行情详情（客户）：只给涨跌 + 一句判断。绝对挂牌价 2026-09-19 起不给客户（=我方入库价锚）。
// 绝不含现货吨数、近 7 天走货、紧俏、进货底价、绝对挂牌价——这些服务端 qGuestQuotes 已不下发（游客收口）。
const { call } = require('../../utils/api.js');
const { specShort } = require('../../utils/specs.js');
const { diaOf, catOf } = require('../../utils/price.js');
Page({
  data: {
    // 光斑跟手机倾斜（L7），由 app.js 的 Page 包装统一喂
    gx: 0, gy: 0,
 lite: false, loading: true, error: '', b: null, judge: '', tone: 'flat',
    hasChg: false, chgSign: '', chgDigits: [], chgArrow: '' },   // 涨跌翻牌板
  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });   // 降级帧，同 aitrade/list
    // 正常从客户「现货行情」页点播报条进来，品种挂在 globalData 上（只带涨跌 chg，2026-09-19 起不带绝对价 mill——客户侧一律不给挂牌价）。
    // 深链或 globalData 丢失时只有 url 的 spec，补出 dia/cat/title，涨跌下面向服务端补（服务端也不下发 mill）。
    let b = (getApp().globalData && getApp().globalData.quotePick) || null;
    const spec = decodeURIComponent(String((q && q.spec) || ''));
    if (!b && spec) b = { spec: spec, dia: diaOf(spec), cat: catOf(spec), title: specShort(spec) };
    this.setData({ b: b, error: b ? '' : '没拿到品种信息，请从「现货行情」页重新点进来。' });
    this.load(b);
  },
  load(b) {
    if (!b) { this.setData({ loading: false }); return; }
    this.setData({ loading: true, error: '', judge: '', hasChg: false });
    call('qGuestQuotes').then(d => {
      if (!d || !Array.isArray(d.items)) throw new Error('行情回包不完整');
      const items = d.items;
      // 同一直径各定尺挂牌价一致，取该品类+直径任一条即可
      const one = items.filter(it => it.dia === b.dia && it.cat === b.cat)[0] || null;
      // 定稿空态：没有有效涨跌不是“持平”，也不拿进页时的旧值顶替实时行情。
      if (!one || typeof one.chg !== 'number' || !Number.isFinite(one.chg)) {
        this.setData({ loading: false, b: null, judge: '', hasChg: false, chgDigits: [], chgSign: '', chgArrow: '' });
        return;
      }
      const patch = {};
      if (one) {
        // 2026-09-19：挂牌价 mill(绝对价)不再从服务端来，也不补给客户；只补涨跌 chg。b.mill 一律不设。
        patch['b.chg'] = one.chg;
      }
      const chg = one.chg;
      const up = chg > 0, down = chg < 0;
      // 走查 L36 当初改的是「上涨时文案不对」；2026-09-18 再改一次，换的是性质：
      // 这三句原来在给客户出交易建议（「建议尽早锁价」「可择机采购」），那是替客户做买卖判断，
      // 既不合「系统摆事实、人做决定」的规矩，给外部客户看也说不清。一律改成陈述句。
      // 2026-09-19：客户侧不提「挂牌价」（暗示有绝对价给客户）；只说行情涨跌方向。
      const judge = up ? '行情较上期上行。'
                  : (down ? '行情较上期回调。'
                          : '行情较上期持平。');
      // 涨跌做成候机牌翻牌：符号一张牌、每位数字一张牌、方向用三角
      const av = Math.round(Math.abs(chg));   // 走查 L36：先取整再拆牌，小数点不单独成牌
      this.setData(Object.assign(patch, {
        loading: false, judge: judge, tone: up ? 'up' : (down ? 'down' : 'flat'),
        hasChg: av !== 0,
        chgSign: up ? '+' : (down ? '−' : ''),
        chgDigits: String(av).split(''),
        chgArrow: up ? '▲' : (down ? '▼' : '')
      }));
    }).catch(e => { console.error(e); this.setData({ loading: false, error: '行情没取到，请稍后再试' }); });
  }
});
