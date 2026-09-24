// d209 · 2026-09-24 设计第六批（审核定）
// ① 一句话里有证件字样，这句里 14～19 位数字串一律打码（不看校验位；000000 号段也打）
// ② 服务端下发操作记录前就跑同一套 maskText（utils/pii.js ↔ cloudfunctions/api/pii.js 镜像）：抓包拿到的 note 是打过码的；
//    只有可看全号的岗位（出库单：库管 / 业务经理 / 运维；客户存货：库管 / 运维）带 showPii 才给原文
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const PII = require('../miniprogram/utils/pii.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const NOTE = '司机身份证号由110101199003074515改为000000200001011234；电话13800001234';
(async () => {
  console.log('\n【d209】隐私打码：句子规则 + 服务端下发前打码');
  console.log('\n①');
  const t = PII.maskText(NOTE);
  ok(!/110101199003074515|000000200001011234|13800001234/.test(t), '★ 证件字样那句：校验位不对的真号、000000 号段都打；电话照打（' + t + '）');
  ok(PII.maskText('单号 202609240000000001 司机老王') === '单号 202609240000000001 司机老王', '　没有证件字样的句子：长数字串（单号）不动');
  ok(fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/pii.js'), 'utf8') === fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/pii.js'), 'utf8'), '小程序和云函数是同一份 pii.js');
  console.log('\n②');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('b', 'boss'), U('s', 'sales'), U('a', 'admin'), U('p', 'purchase')];
  S.orders = [{ _id: 'O1', code: 'SJTH-1', mode: 'out', date: '2026-09-20', voided: false, salesOpenid: 'o-s', party: '甲', items: [{ spec: 'Φ16×9000', weight: 1 }], logs: [{ t: new Date(), by: '库管', byRole: 'keeper', act: '改单', note: NOTE }] }];
  S.customer_stock_jobs = [{ _id: 'C1', code: 'KC-1', customerOpenid: 'o-g', company: '甲', direction: 'in', status: 'completed', rows: [], logs: [{ t: new Date(), by: '库管', byRole: 'keeper', act: '备注', note: NOTE }] }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.customer_stock_ledger = [];
  const noteOf = r => ((r && r.data && (r.data.order || r.data.job) || {}).logs || [])[0] || {};
  for (const who of ['o-k', 'o-b', 'o-s', 'o-a']) {
    as(who); const r = await api.main({ action: 'qOrderDoc', id: 'O1' });
    ok(r.ok && !/110101199003074515|13800001234/.test(noteOf(r).note || ''), '★ ' + who + ' 默认拿到的 note 已打码（「' + String(noteOf(r).note).slice(0, 30) + '…」）');
  }
  as('o-k'); let r = await api.main({ action: 'qOrderDoc', id: 'O1', showPii: true });
  ok(r.ok && noteOf(r).note === NOTE, '库管点「显示」（showPii）：给原文');
  as('o-b'); r = await api.main({ action: 'qOrderDoc', id: 'O1', showPii: true });
  ok(r.ok && noteOf(r).note !== NOTE, '★ 领导带 showPii：照样打码（不是可看全号的岗位）');
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'C1' });
  ok(r.ok && !/110101199003074515/.test(noteOf(r).note || ''), '★ 客户存货详情默认也打码');
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'C1', showPii: true });
  ok(r.ok && noteOf(r).note === NOTE, '　库管带 showPii：给原文');
  const DJ = require('./pagesrc').readPageSrc('pages/detail/index.js');
  ok(/call\('qOrderDoc', \{ id: this\.data\.id, showPii: true \}\)/.test(DJ), '详情页点「显示」带 showPii 再取一次原文');
  console.log('\n③ 审核 C：打两遍结果不变（服务端打过，前端再打一遍不能打坏）');
  const SAMP = ['证件号 1101 0119 9001 011234', '身份证号：1101011990', NOTE, '座机 0351-7654321', '老证 110101900101123', '驾驶证 11010519491231002X', '证件号是 11010119900307', '电话 138 0000 1234', '单号 202609240000000001'];
  SAMP.forEach(s => { const a = PII.maskText(s); ok(PII.maskText(a) === a, 'maskText 两遍不变：「' + a + '」'); });
  ['13800001234', '110101199003074514', '1101011990', '0351-7654321', '12', ''].forEach(s => {
    ok(PII.maskPhone(PII.maskPhone(s)) === PII.maskPhone(s) && PII.maskId(PII.maskId(s)) === PII.maskId(s), 'maskPhone / maskId 两遍不变：' + JSON.stringify(s));
  });
  ok(PII.maskText('电话 138 0000 1234') === '电话 138 **** 1234', '带字样、中间有空格的手机号也打（' + PII.maskText('电话 138 0000 1234') + '）');

  console.log('\n④ 审核 A / B：维护开关关着时怎么说');
  const { mkPage } = require('./mpload');
  const sp = mkPage('pages/customer/index.js', { call: async () => { throw new Error('系统维护中，稍后再试'); } });
  sp.load(); await new Promise(r => setTimeout(r, 30));
  ok(sp.data.error === '系统维护中，稍后再试' && sp.data.total === '—' && sp.data.kinds === '—', '★ A 客户现货取不到：大数字、规格数都是「—」（不显示 0.000 吨）');
  const SW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/components/pg-spot/index.wxml'), 'utf8');
  // 审核 A2：原因放页顶——补资料提示条同一个位置、同一种条（wx:elif 接在它后面）；大数字下面、底部都不再有
  // 设计 §101 复查（维护优先）：出错条在前（wx:if error）、补资料条接在后面改成 wx:elif；大数字下面、底部都不再有
  ok(/<view class="pending-req" wx:if="\{\{error\}\}" bindtap="retry">\{\{error\}\}<\/view>[^\n]*\n  <!-- 2026-09-23 待办 0\.7 R5[^\n]*\n  <view class="pending-req" wx:elif="\{\{profReq\}\}">/.test(SW) && !/errunder|class="tip err"/.test(SW), 'A2 原因在页顶、用补资料提示条那一种条，维护优先');
  console.log('\n⑤ §101 复查 72：「A → B」两边的座机 / 手机都打');
  ok(PII.maskText('司机电话 0351-1234567 → 0351-7654321') === '司机电话 ****-***4567 → ****-***4321', '说明文字里箭头后面的座机也打（' + PII.maskText('司机电话 0351-1234567 → 0351-7654321') + '）');
  ok(PII.maskText('电话由13800001234改为13900005678') === '电话由138****1234改为139****5678' && PII.maskText('批号 0351-7654321') === '批号 0351-7654321', '同一句里改前改后的手机都打；没有电话字样的 0 开头批号不动');
  ok(PII.piiVal('司机电话', '0351-1234567') === '********4567' && PII.piiVal('司机证件号', '110101199003074514') === '110101********4514' && PII.piiVal('车牌', '晋A12345') === '晋A12345', '改单对比按字段类型打（电话 / 证件号），别的字段原样');
  const AJ2 = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/approve/index.js'), 'utf8');
  ok(/piiVal\(x\.label, x\.from\)/.test(AJ2), '审批页改单对比两边都走 piiVal');
  const MW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/myplan/index.wxml'), 'utf8'), PW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.wxml'), 'utf8');
  ok(/error === '系统维护中，稍后再试' \? error : '没加载出来，点此重试'/.test(MW) && /errMsg === '系统维护中，稍后再试' \? errMsg : '没加载出来，点此重试'/.test(PW), 'B 我的计划 / 提计划页的计划列表：维护开关关着照实说「系统维护中，稍后再试」');

  console.log(bad ? ('\n❌ d209 有 ' + bad + ' 处不对') : '\n✅ d209 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
