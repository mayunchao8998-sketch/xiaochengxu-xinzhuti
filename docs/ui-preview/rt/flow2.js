const b1 = require('./data.js'); const b2 = require('./data2.js');
const cfg5 = require('./cfg5p.js');
const greet = { title: '我是山晋国贸智能体', lead: '我可以帮你：', items: ['查我名下的销售、回款和计划进度', '查各规格在库吨数和到货', '替客户起草提货申请'] };
const qk = [{ key: 'mySales', label: '我名下的销售', sub: '' }, { key: 'stock', label: '现在有哪些现货？', sub: '' }];
const A = (msgs, x = {}) => ({ nav: 'AI 助手', data: { gx: 0, gy: 0, on: true, ready: true, input: '', thinking: false, quicks: qk, greet, small: false, msgs }, ...x });
const me = t => ({ id: 'u' + t.length, who: 'me', text: t });
const custs = ['运城中铁建设', '山西路桥集团第三工程有限公司', '闻喜县城投', '中建三局运城北站项目部', '运城市政工程公司', '晋南钢构', '盐湖区交通局', '稷山县鑫达商贸有限责任公司', '夏县宏远建材', '绛县建工', '新绛县永安物资', '河津市龙门钢铁贸易有限公司'];
const salesRows = custs.map((c, i) => ({ k: c, v: `${(123.456 * (i + 1)).toFixed(3)} 吨　${(42.3 * (i + 1)).toFixed(2)} 万元　${i * 3} 天` }));
const ans = { id: 'a1', who: 'ai', kind: 'answer', text: '本月你名下共 12 家客户出库，合计 9,629.568 吨、3,299.40 万元；有 4 家回款超过 20 天，建议优先跟进。', rows: salesRows, grid: [], used: '我的销售、经营' };
const grid = { id: 'a2', who: 'ai', kind: 'answer', text: '本周经营情况：', grid: [{ k: '出库吨数', v: '1,302.648', u: '吨' }, { k: '销售额', v: '4,468.27', u: '万元' }, { k: '毛利', v: '-12.36', u: '万元' }, { k: '回款', v: '3,921.05', u: '万元' }], rows: [], used: '经营' };
const refused = { id: 'r1', who: 'ai', kind: 'refused', text: '这个我查不了：成本和利润明细只有领导能看。你可以问我这些：', sug: qk };
const fail = { id: 'f1', who: 'ai', kind: 'fail', text: '今天的次数用完了，明天再来', canRetry: false };
const fail2 = { id: 'f2', who: 'ai', kind: 'fail', text: '暂时没查到，请稍后再试', canRetry: true };
const profit = { gx: 0, gy: 0, loading: false, error: '', price: '3480', specNames: [], specText: 'Φ20 HRB400E 12m', tons: '25.600', tonsAuto: true, deliver: '1', labels: [], region: '运城市区', freight: 35,
  aiAdv: { even: '3,412', range: '3,450–3,520', why: '近 7 天同规格成交 12 笔，均价 3,486；本批资金占用 23 天，已计入保本价；Φ20 在库偏多，可适当让价走量', gen: '9 月 17 日 06:00 生成' } };
const pa = b1.boss.planapprove.data;
const withRisk = JSON.parse(JSON.stringify(pa)); (withRisk.list || []).forEach((p, i) => { p.aiRisk = i === 0 ? '该客户上月回款逾期 12 天；本单 68.4 万元，高于其近 3 月单笔均值 2.1 倍；另有 1 张未结算单据（仅作参考）' : ''; });
const noRisk = JSON.parse(JSON.stringify(pa)); (noRisk.list || []).forEach(p => { p.aiRisk = ''; });
const report = { gx: 0, gy: 0, ready: true, loading: false, error: '', kind: 'week', label: '9 月 11 日 – 9 月 17 日',
  ai: { text: '本周出库 1,302.6 吨，环比 +8.4%，但吨毛利降到 -9.5 元：Φ20、Φ22 两个规格按 3,440 以下成交 16 车，低于保本价。\n建议：Φ20 在库 214 吨、库龄 31 天，下周优先按 3,460 以上报价走量；Φ25 以上货源偏紧，可适当提价。', gen: '9 月 17 日 06:00 生成',
    fundNote: '预付资金可用余额 38.6 万元，按近 7 天日均提货量约 3 天用完，建议本周内安排打款', alertNote: '巡检发现 2 张单据超过 5 天未结算：FA-0909-02、FA-0910-01' } };
const kpi = [{ k: '调用次数', v: '1,286', sub: '近 14 天 · 日均 92' }, { k: '成功率', v: '97.8%', sub: '失败 28 次' }, { k: '人工改动', v: '12.4%', sub: '识别结果被改的比例' }, { k: '平均耗时', v: '6.2s', sub: '最长 38.5s' }];
const frows = [['小钢问答', 812, '98.9%'], ['出库单核对', 214, '96.3%'], ['报价图识别', 96, '94.8%'], ['建龙库存识别', 42, '100%'], ['销项发票识别', 38, '97.4%'], ['每日批量（研判 / 走势 / 巡检）', 84, '100%']].map(([k, n, ok]) => ({ k, n, ok }));
const aistats = { gx: 0, gy: 0, win: '14', loading: false, error: '', kpi, rows: frows, admin: true, cfg: { enabled: true, guestEnabled: false, dailyLimit: 50 }, busy: '',
  metrics: ['调用次数：云函数 ai 被调用的次数，含失败', '成功率：返回结果且未报错的比例', '人工改动：AI 识别后人工修改过至少一项的单据比例'] };
const aiOffStats = { ...aistats, cfg: { ...aistats.cfg, enabled: false } };
const rowsCf = [
  { key: 'a', label: '车牌', value: '晋M·C0916', low: false, seen: true, state: 'adopted' },
  { key: 'b', label: '规格', value: 'Φ20 HRB400E 12m', low: false, seen: true, state: '' },
  { key: 'c', label: 'Φ20×12000 件数', value: '64', low: true, seen: false, state: '' },
  { key: 'd', label: 'Φ20×12000 实发吨数', value: '25.617', low: false, seen: true, state: 'pending', ai: '25.671' },
  { key: 'e', label: '出库日期', value: '2026-09-17', low: false, seen: true, state: '' },
  { key: 'f', label: '收货单位', value: '山西路桥集团第三工程有限公司运城北站配套道路项目部', low: true, seen: false, state: '' },
];
const cfOpen = { show: true, rows: rowsCf, checking: true, unseen: 2, title: '核对出库单识别结果' };
const cfDone = { show: true, rows: rowsCf.map(r => ({ ...r, seen: true, state: r.state === 'pending' ? 'adopted' : r.state, value: r.state === 'pending' ? r.ai : r.value })), checking: false, unseen: 0, title: '核对出库单识别结果' };
const detail = (cf) => ({ ready: true, gx: 0, gy: 0, o: { isSale: true, mode: 'out', truck: '晋M·C0916', weight: '37.600', party: '运城中铁建设', rows: [] }, logs: [], allLogs: false, showMore: false, aiPlates: [
  { truck: '晋M·C0916', state: 'ok', text: '' }, { truck: '晋M·A3721', state: 'bad', text: '车牌不一致', note: '出库单上识别为 晋M·A3727，计划为 晋M·A3721，请核对' },
  { truck: '晋M08418D', state: 'manual', text: '', note: '照片反光，吨数一栏没认出来，请人工看一眼' }, { truck: '晋M·K2261', state: 'checking', text: '' }], chain: [], cfShow: !!cf, cfFields: cf });
const wx = JSON.parse(JSON.stringify(b2.wenxi.wxtask.data));
wx.list[0].trucks[0].done = true; wx.list[0].trucks[0].ai = { state: 'bad', text: '车尾照看不清车牌', note: '车尾照片模糊，车牌号认不出来' };
wx.list[0].trucks.push({ ...wx.list[0].trucks[0], truck: '晋M·K2261', done: false, ai: null });
const wx2 = JSON.parse(JSON.stringify(wx)); wx2.list[0].trucks[0].ai = { state: 'checking', text: '重拍后核对中' };
const imp = { gx: 0, gy: 0, fileName: 'IMG_20260917_0931.jpg', step: 'pick', error: '这张图里没找到报价表格，请换一张清楚的正面照片再试', aiKindTip: '看起来像是建龙的结算单截图，请到「结算」页上传；如果是报价单，请拍完整的表格区域', cfShow: false };
const impCf = { ...imp, error: '', cfShow: true, cfFields: { show: true, fallback: true, title: '', checking: false, unseen: 1,
  rows: [{ key: 'p1', label: 'Φ12 HRB400E 9m', value: '3,440', seen: true }, { key: 'p2', label: 'Φ14–Φ25 HRB400E 12m', value: '3,420', seen: true }, { key: 'p3', label: 'Φ28–Φ32 HRB400E 12m', value: '3,510', low: true, seen: false }, { key: 'p4', label: '盘螺 Φ8 HPB300', value: '3,560', seen: true }, { key: 'p5', label: '报价日期', value: '2026-09-17', seen: true }] } };
const mill = { gx: 0, gy: 0, stale: false, loading: false, groups: [], cfShow: true, cfFields: { show: true, title: '核对建龙库存识别结果', checking: false, unseen: 1,
  rows: [{ key: 'm1', label: 'Φ12×9000', value: '1,318 件 / 412.600 吨', seen: true }, { key: 'm2', label: 'Φ16×12000', value: '702 件 / 286.100 吨', seen: true, state: 'pending', ai: '720 件 / 293.420 吨' }, { key: 'm3', label: 'Φ20×12000', value: '548 件 / 214.900 吨', low: true, seen: false }, { key: 'm4', label: '截止时间', value: '09-17 08:00', seen: true }] } };
const offA = { nav: 'AI 助手', data: { gx: 0, gy: 0, on: false, ready: true, msgs: [] } };
module.exports = {
  title: '视觉演练 ②–⑥', intro: '<div class="x-intro"><h1>视觉演练 ②–⑥</h1></div>',
  rows: [
    ['② 业务经理', '', 'sales', [['stock', '看板（问AI）'], ['aiask#l', '长表格'], ['aiask#g', '数字格 / 拒答 / 失败'], ['salesplan', '计划池'], ['plan', '代录预填'], ['profit', '出库定价 AI 参考']]],
    ['③ 领导', '', 'boss', [['planapprove', '审批 · 有风险'], ['planapprove#n', '审批 · 无风险'], ['report', '经营研判'], ['aistats', 'AI 使用统计'], ['aistats#off', '总开关关'], ['aiask#off', '助手关闭']]],
    ['④ 库管', '', 'keeper', [['stock', '看板（问AI）'], ['detail', '车牌核对四态'], ['detail#cf', '核对层 · 待确认'], ['detail#ok', '核对层 · 采纳后']]],
    ['⑤ 闻喜库', '', 'wenxi', [['wxtask', '任务页 · 悬浮问AI'], ['wxtask#r', '重拍后核对中']]],
    ['⑥ 物采', '', 'purchase', [['import', '认不出 · 提示条'], ['import#cf', '报价图核对层（AI 兜底）'], ['millstock', '建龙库存核对层']]],
  ],
  sales: { todo: 3, stock: { ...b2.sales.stock, ai: true, scroll: 1400 }, 'aiask#l': A([me('我名下的销售'), ans], { scroll: 400 }), 'aiask#g': A([me('本周经营'), grid, me('这单利润多少'), refused, fail2, fail], { scroll: 300 }),
    salesplan: { ...b2.sales.salesplan }, plan: { data: cfg5.sales, scroll: 350 }, profit: { data: profit, scroll: 250 } },
  boss: { todo: 3, planapprove: { data: withRisk, ai: true, scroll: 250 }, 'planapprove#n': { data: noRisk, ai: true, scroll: 250 }, report: { data: report }, aistats: { data: aistats, scroll: 300 }, 'aistats#off': { data: aiOffStats, scroll: 300 }, 'aiask#off': offA },
  keeper: { todo: 3, stock: { ...b1.keeper.stock, ai: true, scroll: 2200 }, detail: { data: detail(null), scroll: 900 }, 'detail#cf': { data: detail(cfOpen) }, 'detail#ok': { data: detail(cfDone) } },
  wenxi: { todo: 0, wxtask: { data: wx, ai: true, scroll: 250 }, 'wxtask#r': { data: wx2, ai: true, scroll: 250 } },
  purchase: { todo: 0, import: { data: imp }, 'import#cf': { data: impCf }, millstock: { data: mill } },
};
