// ⑧ 单据流转链路。用法：
//   <docchain steps="{{chain}}" hint="{{chainHint}}" />
//   chain = [{ k:'计划', t:'09/01', s:'done' }, { k:'批准', t:'09/02', s:'done' },
//            { k:'提货单', t:'09/04', s:'now' }, { k:'出库' }, { k:'结算' }]
//   s 只有三种：'done' 走过了 / 'now' 卡在这儿 / 空 还没走
//
// 节点的横向位置由组件自己算：第 i 个节点摆在 i/(n-1) 处，两端各留半格（pad＝50/n %），圆点落在每格中线。
// 已走的那截宽度 = 走到第几个节点 ÷ (n-1)。这两个数不让调用方算——
// 调用方只该说「走到哪一环」，不该关心像素。
Component({
  properties: {
    steps: { type: Array, value: [] },
    hint:  { type: String, value: '' }
  },
  // nodes 是算好位置的副本。**绝不能把结果写回 steps** ——
  // steps 是 properties，observer 监听它，回写等于自己触发自己，死循环。
  data: { nodes: [], doneW: 0, pad: 0 },
  observers: {
    'steps': function (list) {
      const n = (list || []).length;
      if (n < 2) { this.setData({ nodes: [], doneW: 0, pad: 0 }); return; }
      let cur = 0;
      const nodes = list.map((s, i) => {
        if (s.s === 'done' || s.s === 'now') cur = i;
        return { k: s.k, kl: s.kl || s.k, t: s.t || '', tl: s.tl || s.t || '', s: s.s || '', x: +(i / (n - 1) * 100).toFixed(2) };
      });
      // 已走的宽度按「当前节点」算：走到第 3 个（下标 2）就画到 2/(n-1)
      this.setData({ nodes: nodes, doneW: +(cur / (n - 1) * 100).toFixed(2), pad: +(50 / n).toFixed(2) });
    }
  }
});
