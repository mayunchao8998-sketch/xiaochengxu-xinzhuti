'use strict';
// 2026-10-19 问088 L423-2／3 缺货信号半屏：只展示，数由宿主从服务端取来（qOosSignal）。
// 物采、公司领导、运维看全部询价客户；业务经理只看自己名下的客户（服务端已按身份裁好）。
Component({
  properties: {
    show: { type: Boolean, value: false },
    lite: { type: Boolean, value: false },
    off: { type: Boolean, value: false },   // 问088补 L402：缺货解除版式
    oos: { type: Object, value: null },
    err: { type: String, value: '' }
  },
  data: { src: false },
  observers: { show(v) { if (!v) this.setData({ src: false }); } },
  methods: {
    close() { this.triggerEvent('close'); },
    srcTap() { this.setData({ src: !this.data.src }); },
    go(e) { this.triggerEvent('go', { pid: String(e.currentTarget.dataset.pid || '') }); }
  }
});
