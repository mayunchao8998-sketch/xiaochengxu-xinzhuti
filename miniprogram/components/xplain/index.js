// -*- coding: utf-8 -*-
// 问111-A/B/C：讲解层通用组件。为什么＝一句话（≤28 字）＋图形条，出处＝单据芯片。
// 数据由页面算好传入，组件只渲染：ws 一句话、bar 图形条、src 出处。
Component({
  properties: {
    part: { type: String, value: 'how' },   // how＝等式条；why＝一句话、图形条、出处
    ws: { type: String, value: '' },
    bar: { type: Object, value: null },
    src: { type: String, value: '' },
    lite: { type: Boolean, value: false }
  }
});
