// 问327／问357 寄存货入库·手动录入半屏。内容与逻辑自带，宿主只传 show／lite／warehouses／suppliers，收 close／done。
// 货主三选一胶囊（贸易分公司、集采分公司、本部），不上锁；件数折吨走 specs.js 的 pieceTons，吨数可手改；盘螺没有件数；无金额字段。
const { SPEC_NAMES } = require('../../../../utils/specs.js');
const { today } = require('../../../../utils/fmt.js');
const { submitFlow } = require('../../../../utils/submitFlow.js');
const MI = require('./mi.js');

Component({
  options: { addGlobalClass: true },
  properties: {
    show: { type: Boolean, value: false },
    lite: { type: Boolean, value: false },
    warehouses: { type: Array, value: [] },
    suppliers: { type: Array, value: [] }
  },
  data: {
    owners: MI.OWNERS, unitItems: [], ownerIdx: -1, confirming: false, confirmRows: [], unitName: '', owner: '', spec: SPEC_NAMES[0], specNames: SPEC_NAMES, coil: false,
    pieces: '', tons: '', date: '', maxDate: '', truck: '', whIdx: 0, spIdx: 0, busy: false, ok: false, focus: ''
  },
  observers: {
    show(v) { if (v) { this.reset_(); this.setOwners_(); } }
  },
  methods: {
    setOwners_() {   // 问1025：货主胶囊按本人岗位＋单位给，取不到本人就保持全量（服务端仍会拒）
      let me = null; try { me = require('../../../../utils/user.js').peekMe(); } catch (e) {}
      const list = me ? MI.ownersFor({ role: me.role, orgUnit: me.orgUnit }) : MI.OWNERS;
      const items = list.map((o, i) => ({ i: i, label: o.label }));
      // 问1015：只有一项（集采分公司人员）自动选中，界面只显示文字
      // 问1300-12：单位＝看板当前账，不另给别账选项；当前账不在本人可录名单里就取第一项
      let cb = 'self'; try { cb = require('../../../../utils/curbook.js').get(); } catch (e) {}
      const want = cb && cb !== 'self' ? cb : '贸易分公司', hit = list.findIndex(o => o.owner === want), ix = hit < 0 ? 0 : hit;
      this.setData({ owners: list, unitItems: items, owner: list.length ? list[ix].owner : '', ownerIdx: list.length ? ix : -1, ok: false });
    },
    reset_() {
      const t = today();
      this.setData({ owner: '', spec: SPEC_NAMES[0], coil: MI.isCoil(SPEC_NAMES[0]), pieces: '', tons: '', date: t, maxDate: t, truck: '', whIdx: 0, spIdx: 0, busy: false, ok: false, focus: '', confirming: false, confirmRows: [], unitName: '' });
    },
    form_() {
      const d = this.data;
      return { owner: d.owner, spec: d.spec, pieces: d.pieces, tons: d.tons, date: d.date, truck: d.truck,
        warehouse: (this.properties.warehouses || [])[d.whIdx] || '', party: (this.properties.suppliers || [])[d.spIdx] || '' };
    },
    sync_(patch) {
      const d = Object.assign({}, this.data, patch);
      patch.ok = MI.canSave(d);
      this.setData(patch);
    },
    backEdit() { if (this.data.busy) return; this.setData({ confirming: false }); },
    onSpec(e) {
      const spec = SPEC_NAMES[Number(e.detail.value) || 0];
      const coil = MI.isCoil(spec);
      // 换规格：盘螺清掉件数，螺纹有件数就重新折吨
      const pieces = coil ? '' : this.data.pieces;
      this.sync_({ spec: spec, coil: coil, pieces: pieces, tons: coil ? this.data.tons : (pieces ? MI.tonsFrom(spec, pieces) : this.data.tons) });
    },
    onPieces(e) {
      const pieces = MI.cleanPieces(e.detail.value);
      // 件数一变就按件数重折吨（手改过的吨数让位给最新件数）；件数清空则吨数留给人填
      this.sync_({ pieces: pieces, tons: pieces ? MI.tonsFrom(this.data.spec, pieces) : '' });
    },
    onTons(e) { this.sync_({ tons: MI.cleanTons(e.detail.value) }); },
    onTruck(e) { this.sync_({ truck: String(e.detail.value || '') }); },
    onDate(e) { this.sync_({ date: e.detail.value }); },
    onWh(e) { this.setData({ whIdx: Number(e.detail.value) || 0 }); },
    onSp(e) { this.setData({ spIdx: Number(e.detail.value) || 0 }); },
    onFocus(e) { this.setData({ focus: e.currentTarget.dataset.k }); },
    onBlur() { this.setData({ focus: '' }); },
    // 问1015／问1027：保存先升确认页（同一半屏内替换），确认后才走 doSave
    save() {
      if (this.data.busy || !this.data.ok) return;
      const o = (this.data.owners || []).filter(x => x.owner === this.data.owner)[0];
      this.setData({ confirming: true, unitName: o ? o.label : '', confirmRows: MI.confirmRows(this.form_()) });
    },
    doSave() {
      if (this.data.busy || !this.data.ok) return;
      const order = MI.toOrder(this.form_());
      this.setData({ busy: true });
      submitFlow('addOrder', { order: order }).then(res => {
        this.setData({ busy: false });
        // 二轮补1102 项1补：取不到入库日指导价时照常记账，服务端回 pricePending 和话（res 已是 data 层），当场弹给录入的人
        if (res && res.pricePending && res.msg) wx.showToast({ title: String(res.msg), icon: 'none', duration: 3000 });
        this.triggerEvent('done', { code: (res && res.code) || '', id: (res && res.id) || '' });
      }).catch(err => {
        this.setData({ busy: false });
        wx.showToast({ title: String((err && err.message) || '没存上，请重试').slice(0, 24), icon: 'none' });
      });
    },
    onClose() { if (this.data.busy) return; this.triggerEvent('close'); }
  }
});
