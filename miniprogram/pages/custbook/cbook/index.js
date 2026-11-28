'use strict';
// 问597：集采、本部提计划的账本块（所选客户的预付／赊销账本三格、本单、提交后可用）。
// 放 custbook 分包、宿主用 componentPlaceholder 异步加载，主包不涨（preflight【七十四】）。
// 取数只走服务端 qCustBookOf（按人锁本单位；业务经理只给本人名下的客户）；同一个 key 两个实例共用一次请求。
const { call } = require('../../../utils/api.js');
const AP = require('../../../utils/arpay.js');
let last = { key: '', p: null };
function book(key) {
  if (last.key !== key || !last.p) {
    const i = key.indexOf('|');
    last = { key: key, p: call('qCustBookOf', { ownerUnit: key.slice(0, i), customerName: key.slice(i + 1) }) };
    last.p.catch(() => { if (last.key === key) last = { key: '', p: null }; });
  }
  return last.p;
}
Component({
  properties: {
    part: { type: String, value: 'book' },
    ck: { type: String, value: '' },      // 「单位|客户名」；空＝不取
    term: { type: String, value: '' },    // cash＝预付账本，credit＝赊销账本
    fen: { type: Number, value: 0 }       // 本单金额（分）
  },
  data: { cb: null, amt: '', after: '', over: '' },
  observers: {
    ck(k) {
      this._raw = null; this.sum_();
      if (!k) return;
      book(k).then(d => { if (this.data.ck === k) { this._raw = d || null; this.sum_(); } }, () => {});
    },
    'term, fen'() { this.sum_(); }
  },
  methods: {
    sum_() {
      const D = this.data, r = this._raw, bk = D.term === 'credit' ? 'credit' : D.term === 'cash' ? 'prepay' : '';
      let v = { cb: null, amt: '', after: '', over: '' };
      if (D.ck && r && bk && r[bk]) {
        const b = r[bk], amt = D.fen > 0 ? D.fen : 0, after = b.availFen - amt;
        v = {
          cb: bk === 'credit'
            ? { t: '赊销账本', k1: '额度', v1: AP.wan(b.limitFen), k2: '已占用＋应收', v2: AP.wan(b.occFen), v3: AP.wan(b.availFen), f: b.flag }
            : { t: '预付账本', k1: '已打款', v1: AP.wan(b.paidFen), k2: '已占用', v2: AP.wan(b.occFen), v3: AP.wan(b.availFen), f: b.flag },
          amt: amt > 0 ? AP.wan(amt) : '', after: AP.wan(after), over: after < 0 ? AP.wan(-after) : ''
        };
      }
      if (v.over !== D.over || !!v.cb !== !!D.cb || v.amt !== D.amt || v.after !== D.after || JSON.stringify(v.cb) !== JSON.stringify(D.cb)) this.setData(v);
      if (this.data.part === 'book' && v.over !== this._sent) { this._sent = v.over; this.triggerEvent('over', { v: v.over }); }
    }
  }
});
