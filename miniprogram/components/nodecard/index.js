// 紧凑节点卡：列表卡片里的一行流程节点 + 当前步骤的一个操作按钮。
// 用法：
//   <nodecard steps="{{chain}}" action="{{actionText}}" bindaction="onCardAction" />
//   chain 格式同 docchain：[{ k:'计划', t:'09/01', s:'done' }, { k:'批准', s:'now' }, ...]
//   action = 当前步骤的按钮文字，空串或不传则不显示按钮
//
// 事件：bindaction 点按钮时触发，detail 里带 step（当前步骤对象）
Component({
  properties: {
    steps:  { type: Array,  value: [] },
    action: { type: String, value: '' }
  },
  data: { nodes: [], curStep: null },
  observers: {
    'steps': function (list) {
      var n = (list || []).length;
      if (!n) { this.setData({ nodes: [], curStep: null }); return; }
      var curStep = null;
      var nodes = list.map(function (s) {
        var st = s.s || '';
        if (st === 'now') curStep = s;
        return { k: s.k, t: s.t || '', s: st };
      });
      this.setData({ nodes: nodes, curStep: curStep });
    }
  },
  methods: {
    onAction: function () {
      this.triggerEvent('action', { step: this.data.curStep });
    }
  }
});
