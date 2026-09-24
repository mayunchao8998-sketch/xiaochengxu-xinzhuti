const w = (sub, list) => ({ nav: 'AI 助手', data: { gx: 0, gy: 0, on: true, ready: true, live: false, input: '', thinking: false, small: false, msgs: [], quicks: [],
  greet: { title: '我是山晋国贸智能体', sub }, welcome: list.map(([label, s], i) => ({ key: 'k' + i, label, sub: s })) } });
module.exports = { title: 'x', intro: '', rows: [['', '', 'guest', [['aiask#g', '客户'], ['aiask#b', '领导'], ['aiask#s', '小屏']]]],
  guest: {
    'aiask#g': w('计划进度、指导价、库存，都可以问我', [['我的计划到哪一步了？', '审批、出库、结算进度'], ['今天的指导价是多少？', '建龙挂牌价'], ['现在有哪些现货？', '按规格看在库吨数']]),
    'aiask#b': w('小程序里的业务数据，都可以问我', [['本周经营怎么样？', '出库、销售、毛利'], ['今天库里还有多少？', '按规格看在库'], ['今天到了几车？', '到货车数和吨数']]),
    'aiask#s': (() => { const x = w('小程序里的业务数据，都可以问我', [['本周经营怎么样？', ''], ['今天库里还有多少？', ''], ['今天到了几车？', '']]); x.data.small = true; return x; })(),
  } };
