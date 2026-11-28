// 问917：结算页「导出出入库单」入口行。只集采分公司物采和选了集采的运维看得到（判断与 iob-card.load 同一句，不另调云函数）；
//   点开定位到页上「出入库单」批次下载区（iob-card，页上 id=iobc）；那一区没有批次可下就提示一句。真导出在 settle ioExport（tpl:'q907'，表2 样式）。
//   virtualHost：入口行在页上是 .impg 里的直接兄弟，行间分隔线（.imp + .imp）才对得上。
Component({
  options: { addGlobalClass: true, virtualHost: true },
  data: { on: false },
  properties: { bk: { type: String, value: '' } },
  observers: { bk() { this.chk(); } },
  lifetimes: { attached() { this.chk(); } },
  pageLifetimes: { show() { this.chk(); } },
  methods: {
    chk() {
      let me = null, as = null;
      try { me = require('../../../../utils/user.js').peekMe(); } catch (e) {}
      try { as = require('../../../../utils/proxy.js').get(); } catch (e) {}
      let cur = 'self'; try { cur = require('../../../../utils/curbook.js').get(); } catch (e) {}
      const on = !!require('../../../../utils/bookunits.js').ioUnitOf(me, as, cur);   // 问1299-06：三本账都开，判断同 iob-card
      if (on !== this.data.on) this.setData({ on: on });
    },
    go() {
      const pgs = getCurrentPages(), pg = pgs[pgs.length - 1];
      const c = pg && pg.selectComponent ? pg.selectComponent('#iobc') : null;
      if (c && c.data && c.data.iob && c.data.iob.total) wx.pageScrollTo({ selector: '#iobc', duration: 300 });
      else wx.showToast({ title: '暂无可导出的批次', icon: 'none' });
    }
  }
});
