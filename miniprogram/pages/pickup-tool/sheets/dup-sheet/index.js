'use strict';
const V = require('./dupview.js');
// 2026-10-19 问088 L410-1 疑似重复计划半屏：本次｜那一张 两格并排（数量（吨）、提交时间），底部「去看 JH-xx」｜「不是重复，继续提交」。只展示，动作交宿主
Component({
  properties: {
    show: { type: Boolean, value: false },
    lite: { type: Boolean, value: false },
    busy: { type: Boolean, value: false },
    dup: { type: Object, value: null }
  },
  observers: { dup(d) { this.setData({ v: d ? V.planDup(d.sim, d, d.at) : {} }); } },
  methods: {
    close() { this.triggerEvent('close'); },
    view() { this.triggerEvent('view'); },
    go() { if (!this.data.busy) this.triggerEvent('go'); }
  }
});
