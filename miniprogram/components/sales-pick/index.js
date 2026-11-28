// 运维代录选业务经理（规格 10-04）：只在运维页里挂；选中传 uid（users _id），「不指定」传空串。
Component({
  properties: { people: { type: Array, value: [] }, uid: { type: String, value: '' }, mru: { type: Array, value: [] } },
  data: { open: false, cur: null, chips: [] },
  observers: {
    'people, uid, mru': function (people, uid, mru) {
      const list = people || [], cur = list.filter(function (p) { return p.uid === uid; })[0] || null;
      const chips = (mru || []).map(function (n) { return list.filter(function (p) { return p.name === n; })[0]; }).filter(Boolean);
      this.setData({ cur: cur ? { uid: cur.uid, name: cur.name, ch: cur.name.slice(0, 1) } : null, chips: chips });
    }
  },
  lifetimes: { detached() { if (this.data.open) this._tabHide(false); } },
  methods: {
    show() { this.setData({ open: true }); this._tabHide(true); },
    hide() { this.setData({ open: false }); this._tabHide(false); },
    // 弹层（z 801）开着时页签条（z 900）和问AI钮退场；组件自己开的弹层宿主不知道，这里直接找当前页的页签条（真页签页 getTabBar，假页签页 #tabbar，同 api.js 刷新待办那一句）
    _tabHide(on) {
      try {
        const ps = getCurrentPages(), pg = ps && ps[ps.length - 1];
        const tb = pg && ((typeof pg.getTabBar === 'function' && pg.getTabBar()) || (typeof pg.selectComponent === 'function' && pg.selectComponent('#tabbar')));
        if (tb && tb.setData) tb.setData({ hide: !!on });
      } catch (e) {}
    },
    pick(e) {
      const u = String(e.currentTarget.dataset.u || '');
      const was = this.data.open;
      this.setData({ open: false }); if (was) this._tabHide(false);
      const p = (this.data.people || []).filter(function (x) { return x.uid === u; })[0];
      this.triggerEvent('change', { uid: p ? p.uid : '', name: p ? p.name : '' });
    },
    noop() {}
  }
});
