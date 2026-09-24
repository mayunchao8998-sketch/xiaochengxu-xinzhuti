const S = { n:38, ok:38, missStamp:0, missPhoto:0, miss:0 };
const S2 = { n:41, ok:35, missStamp:4, missPhoto:2, miss:6 };
const b = (d) => ({ nav:'装订清单', data:Object.assign({ gx:0, gy:0, canUse:true, ym:'2026-09', ymText:'2026 年 9 月', thisMonth:'2026-09', quick:'this', busy:false, loading:false, stat:null, err:'' }, d) });
const s = (d) => ({ nav:'收发存报表', data:Object.assign({ gx:0, gy:0, canUse:true, start:'2026-09-01', end:'2026-09-18', quick:'this', fromImport:false, busy:false }, d) });
module.exports = {
  title:'装订清单 binder / 收发存报表 sfc · 渲染复核',
  intro:'',
  rows: [
    ['binder 装订清单','库管 · 各状态','x', [
      ['binder#ok','都齐了（本月 38 张）'],
      ['binder#miss','缺 6 张盖章件'],
      ['binder#last','上月 · 缺件'],
      ['binder#empty','这个月没有出库单'],
      ['binder#err','读不出来'],
      ['binder#busy','正在生成'],
      ['binder#deny','闻喜库 / 业务经理打开'],
    ]],
    ['sfc 收发存报表','库管 · 各状态','x', [
      ['sfc#ok','本月'],
      ['sfc#imp','从导入识别跳进来'],
      ['sfc#busy','正在生成'],
      ['sfc#deny','无权限'],
    ]],
  ],
  x: { todo:0,
    'binder#ok':   b({ stat:S }),
    'binder#miss': b({ stat:S2 }),
    'binder#last': b({ quick:'last', ym:'2026-08', ymText:'2026 年 8 月', stat:{ n:52, ok:49, missStamp:3, missPhoto:1, miss:3 } }),
    'binder#empty':b({ stat:{ n:0 } }),
    'binder#err':  b({ err:'没加载出来，点此重试' }),
    'binder#busy': b({ stat:S, busy:true }),
    'binder#deny': b({ canUse:false }),
    'sfc#ok':   s({}),
    'sfc#imp':  s({ fromImport:true }),
    'sfc#busy': s({ busy:true }),
    'sfc#deny': s({ canUse:false }),
  }
};
