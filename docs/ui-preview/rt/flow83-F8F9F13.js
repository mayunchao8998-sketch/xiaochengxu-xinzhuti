// F8 交付后差错争议 / F9 异常闭环七步与转派 / F13 入库差异（设计 2026-09-23）。依赖镜像 custstockD 的 det 视图。
const B = require('./flow82-F5F6.js');
const base = JSON.parse(JSON.stringify(B.c['custstockD#k3'].data));
Object.assign(base, { vers: null, ban: '', banSub: '', steps: null, facts: null, cars13: null, pri: '', sub: '' });
const v = (over, nav) => ({ nav: nav || '客户存货', back: true, scroll: 0, data: Object.assign({}, base, over) });
const S7 = ['发现', '暂停', '证据', '指派', '决定', '复核', '关闭'];
const st = n => S7.map((k, i) => ({ k, s: i < n ? 'done' : (i === n ? 'now' : '') }));
// F9 异常闭环：错客户货，已暂停、证据齐、指派库管，等决定
const f9 = v({ detKind: '存货出库', detW: '12.000', detCars: '1 车 · 晋L·65338', detCode: 'KC-CK0924-02', detVer: '', detDot: 'bad', detSt: '异常 · 错客户货', detWait: '· 等 库管 李建军', detNext: '库管定怎么处理（卸回重拣 / 部分交付）',
  ban: '本车已暂停交付', banSub: '同单另一车照常', banCls: 'red',
  stepsTitle: '异常处理', stepsWho: '闻喜库 刘师傅 发现 · 09-24 11:20', steps: st(4),
  facts: [{ k: '问题', v: '装了临汾路桥 A-05 的 Φ12，本应取 A-02', cls: 'red' }, { k: '证据', v: '车头车尾 + 货物标签照 4 张 · 闻喜库说明' }, { k: '处理人', v: '库管 李建军 · 09-24 11:25 接手' }, { k: '已等', v: '2 小时', cls: '' }],
  detRows: [{ spec: 'Φ12×12（装错）', txt: '38 件 · 12.000 吨' }], pri: '定处理办法', sub: '转派' });
// F9 超时转派
const f9b = v({ detKind: '存货出库', detW: '12.000', detCars: '1 车 · 晋L·65338', detCode: 'KC-CK0924-02', detVer: '', detDot: 'bad', detSt: '异常 · 错客户货', detWait: '· 等 库管 李建军 · 超 24 小时', detNext: '领导转派给其他库管',
  stepsTitle: '异常处理', stepsWho: '闻喜库 刘师傅 发现 · 09-23 11:20', steps: st(3), moreList: null,
  facts: [{ k: '处理人', v: '库管 李建军（休假）', cls: 'warn' }, { k: '已等', v: '1 天 3 小时', cls: 'warn' }],
  pri: '转派给…', sub: '更多 ···' }, '客户存货');
// F8 交付后报差异
const f8 = v({ detKind: '存货出库', detDot: 'bad', detSt: '差异处理中', detWait: '· 等 库管', detNext: '库管核实现场记录，定补发 / 退库 / 维持',
  ban: '客户报差异：少 2 件', banSub: '原单和原流水只读；Φ12 批次 KC-RK0915-02 的 2 件暂冻结', banCls: '',
  stepsTitle: '差异单 CY-0925-01', stepsWho: '客户 · 09-25 09:10', steps: st(2),
  facts: [{ k: '原单', v: 'KC-CK0924-01 · 通知单第 2 版' }, { k: '现场记录', v: '闻喜库实点 30 件 · 库管确认 30 件', cls: '' }, { k: '客户说', v: '到场 28 件', cls: 'warn' }],
  pri: '核实', sub: '更多 ···' }, '客户存货');
// F13 入库：一车正常、一车未到、一车超送
const f13 = v({ detKind: '存货入库', detW: '60.400', detCars: '3 车', detCode: 'KC-RK0925-01', detVer: '通知单第 1 版', detDot: '', detSt: '部分入库', detWait: '· 1 / 3 车已入库', detNext: '处理未到车和超送车',
  cars13Sum: '可用余额 +30.100 吨', cars13: [{ truck: '晋M·C0916', st: '已入库 30.100 吨', cls: 'ok' }, { truck: '晋M·A3721', st: '没到 · 客户申请改期', cls: 'off', act: '改期' }, { truck: '晋M·B5520', st: '超送 4 件 · 待退回', cls: 'warn', act: '开退回' }],
  detRows: [{ spec: 'Φ12×12', txt: '96 件 · 30.100 吨（已入）' }, { spec: 'Φ20×12', txt: '计划 76 件 · 实到 80 件' }], pri: '', sub: '更多 ···' }, '客户存货');
module.exports = { title: 'F8 F9 F13', intro: '<div class="x-intro"><h1>F9 异常闭环七步与转派 ｜ F8 交付后差异 ｜ F13 入库差异</h1><p>Codex《完整操作逻辑与人为容错方案》§4.3–§5，审核意见八节。数据是示意。</p></div>',
  rows: [
    ['F9 异常七步', '一车错客户货：只停这一车；进度条七步；处理人和已等多久', 'a', [['custstockD#f9', '等库管定处理'], ['custstockD#f9b', '超 24 小时 · 领导转派']]],
    ['F8 交付后报差异 ｜ F13 入库按车差异', '', 'b', [['custstockD#f8', '客户报少货'], ['custstockD#f13', '3 车：1 入 1 未到 1 超送']]],
  ],
  a: { todo: 0, 'custstockD#f9': f9, 'custstockD#f9b': f9b }, b: { todo: 0, 'custstockD#f8': f8, 'custstockD#f13': f13 } };
