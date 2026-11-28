// 问1192：全站三家切换条——复用看板同一个分段组件（unitseg），选中的账存 utils/curbook（看板、子页共用，子页默认跟着看板所选）。
// 段数按 bookunits.booksFor 一张表出（问1232）：只有一本账的人整条不画；多本账＝自营／集采／本部里本人能看的几段。
// 宿主页放 <bookbar bind:change="onBookChange" />，收 detail.book（'self' 或单位名）后重取本页数据。
const BU = require('../../utils/bookunits.js');
const CURBOOK = require('../../utils/curbook.js');
function itemsOf(consignOnly) {
  let me = null; try { me = require('../../utils/user.js').peekMe(); } catch (e) { me = null; }
  // 问1192-01：consignOnly＝只有集采、本部有数据的页（客户额度 custbook；自营客户预付走 climit 另一本账，这里没有）不出「自营」段
  const ks = BU.booksFor(me).filter(k => !consignOnly || k !== 'self');
  return ks.length < 2 ? { ks: ks, items: [] } : { ks: ks, items: ks.map((k, i) => ({ i: i, k: k, label: k === 'self' ? '自营' : BU.short(k) })) };
}
Component({
  options: { addGlobalClass: true },
  properties: { lite: { type: Boolean, value: false }, consignOnly: { type: Boolean, value: false } },
  data: { items: [], idx: 0 },
  lifetimes: { attached() { this._sync(); } },
  pageLifetimes: { show() { this._sync(); } },
  methods: {
    _sync() {
      const o = itemsOf(this.data.consignOnly);
      if (o.items.length && !this.data.consignOnly) CURBOOK.setAllow(o.ks);   // 问1192-01：consignOnly 的页不改全局允许清单
      const cur = CURBOOK.get(), hit = o.items.filter(x => x.k === cur)[0];
      this.setData({ items: o.items, idx: hit ? hit.i : 0 });
    },
    onPick(e) {
      const i = Number(e.detail && e.detail.i) || 0, it = this.data.items[i];
      if (!it || i === this.data.idx) return;
      CURBOOK.set(it.k);
      this.setData({ idx: i });
      try { const ps = getCurrentPages(); require('../../utils/bookepoch.js').stamp(ps[ps.length - 1]); } catch (e) {}   // 问1300-06：本页自己按新账重取，外壳别再取一遍
      this.triggerEvent('change', { book: CURBOOK.get() });
    }
  }
});
