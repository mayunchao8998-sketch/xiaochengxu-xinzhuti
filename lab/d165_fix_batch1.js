// d165 · 渲染复核第一批返修（2026-09-23，docs/渲染复核-第一批-20260923.md；审核派）
// 功能类逐条真跑：F1 撤回传对字段、F6 下一步是下一环、F8 锁价停在提货单、Q1 驳回写原因 + 客户看得到 + 改了重提（F2 琥珀点随之消）、
// Q4 工作日、W1 内部岗不列公司、W2 驳回后再弹仍是驳回话术；界面类核结构。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram');
const R = p => fs.readFileSync(path.join(MP, p), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(res => setTimeout(res, 40));

(async () => {
  console.log('\n【d165】渲染复核第一批返修');

  console.log('\nF1 撤回');
  const OA = require(path.join(MP, 'utils', 'orgask.js'));
  const b = OA.bar({ role: 'keeper', needsOrgProfile: true }, { req: { _id: 'rq9', type: 'org', diffs: [] } });
  ok(b.id === 'rq9' && /cancelReq\(q\.id,/.test(R('pages/mine/index.js')) && /cancelReq\(q\.id,/.test(require('./pagesrc').readPageSrc('pages/customer/index.js')), 'bar() 给 id，「我的」和现货页都传 q.id（原传 q._id 恒空）');

  console.log('\nF3 / F4 / F5 看板脚注');
  ok(/specCount: specs\.filter\(x => x\.left > 0\.0005\)\.length/.test(R('pages/stock/index.js')), 'F3 在库种数不算零余量');
  // 2026-10-02 用户令「看板首页图标下的小字提示全部删除」（审核转）：gsub 两行连同 .gsub 删掉，这里改成「近 7 日」和那两行小字都不在
  ok(!/种有价格走势|种在库<|class="gsub"/.test(R('pages/stock/index.wxml')) && !/近 7 日 \{\{priceTabs/.test(R('pages/stock/index.wxml')), 'F4 不再说「近 7 日」；图标下小字已删（10-02）');
  ok(!/[本上]周数据可查/.test(R('pages/stock/index.wxml')), 'F5 「本周数据可查」已删（2026-09-29 用户：说明性小字全删）');

  console.log('\nF6 下一步是下一环（前后端同一份）');
  const ST = require(path.join(MP, 'utils', 'state12.js'));
  const kc = ST.of('order', { mode: 'out', exported: true, wxStatus: 'kconfirm' }, { wbDone: true });
  ok(kc.code === 'keeper_confirm' && kc.next === '业务经理开销售结算', '待库管确认 → 下一步：业务经理开销售结算');
  ok(ST.of('plan', { status: 'pending' }).next === '库管导出提货单', '待审批 → 下一步：库管导出提货单（不是「领导审批」本身）');
  ok(fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'state12.js'), 'utf8') === R('utils/state12.js'), 'api 镜像逐字一致');

  console.log('\nF7 冷启动单位标签');
  ok(/fetchMe\(\)\.then\(me =>/.test(R('pages/planapprove/logic.js')) && /fetchMe\(\)\.then\(me =>/.test(R('pages/report/index.js')), '审批页、报告页身份取回来再设一次范围（报告同时设标题）');

  console.log('\nQ4 工作日');
  const H = require(path.join(MP, 'utils', 'holiday.js'));
  const bj = s => Date.parse(s + '+08:00');
  ok(H.workMsBetween(bj('2026-09-22T09:00:00'), bj('2026-09-23T09:00:00')) === 86400000, '周二 9 点到周三 9 点：24 小时');
  ok(H.workMsBetween(bj('2026-09-30T18:00:00'), bj('2026-10-08T10:00:00')) === 16 * 3600000, '国庆：9/30 6 小时 + 10/8 10 小时 = 16 小时（放假七天不计）');
  ok(/workMsBetween\(new Date\(st\.enteredAt\)/.test(R('pages/detail/index.js')) && /个工作日/.test(R('pages/detail/index.js')), '详情页状态行按工作日算、写「个工作日」');

  console.log('\nW1 / W2 补资料');
  const bw = OA.bar({ role: 'keeper', needsOrgProfile: true }, { req: { _id: 'r1', type: 'org', diffs: [{ label: '公司全称', from: '', to: '山西建投物资贸易有限公司' }, { label: '所属单位', from: '', to: '电商分公司' }] } });
  ok(bw.text === '资料补全等领导批：所属单位 电商分公司', 'W1 内部岗不列「公司全称」（' + bw.text + '）');
  const store = {}; global.wx.getStorageSync = k => store[k]; global.wx.setStorageSync = (k, v) => { store[k] = v; };
  const modals = []; global.wx.showModal = o => modals.push(o);
  // 真跑 maybeAsk：驳回弹一次后，3 天后再弹仍是驳回话术
  const api2 = require(path.join(MP, 'utils', 'api.js'));
  api2.call = async () => ({ req: null, rejected: { _id: 'rj1', reviewNote: '单位选错了' } });
  const OA3 = (() => { delete require.cache[require.resolve(path.join(MP, 'utils', 'orgask.js'))]; return require(path.join(MP, 'utils', 'orgask.js')); })();
  const me = { role: 'keeper', needsOrgProfile: true };
  const T0 = Date.now();
  const r1 = await OA3.maybeAsk(me, T0), r2 = await OA3.maybeAsk(me, T0 + 3 * 86400000 + 5);
  const last = modals[modals.length - 1] || {};
  ok(r1 === 'rejected' && r2 === 'rejected' && /单位选错了/.test(last.content || ''), 'W2 驳回弹过之后 3 天再弹，仍是「资料没通过 · 原因」（' + r1 + '/' + r2 + '）');

  console.log('\nQ1 客户存货：驳回写原因 → 客户看得到 → 改了重提 → 琥珀点消');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' },
    { _id: 'u-g2', _openid: 'o-g2', name: '李别家', role: 'guest', status: 'active', phoneVerified: true, company: '运城别家建材有限公司', companyKey: '运城别家建材有限公司', companyRole: 'owner' }
  ];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = [];
  let r = await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋LA0446', driver: '袁艳', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] });
  const J1 = S.customer_stock_jobs[0];
  r = await call('o-b', { action: 'reviewCustStock', id: J1._id, pass: false });
  ok(!r.ok && /原因/.test(r.msg || ''), '领导驳回不写原因：服务端拒（' + (r.msg || '') + '）');
  r = await call('o-b', { action: 'reviewCustStock', id: J1._id, pass: false, note: '车号和磅单对不上' });
  ok(r.ok && J1.status === 'rejected', '写了原因：驳回成功');
  let l = await call('o-g', { action: 'custStockList' });
  const lj = l.data.jobs.find(j => j._id === J1._id);
  // 2026-09-24 C9（设计预审 ①）：客户不再下发 currentRole——「轮到客户改了重提」按 st 认（st.role）
  ok(lj.reviewNote === '车号和磅单对不上' && lj.st && lj.st.role === 'guest' && !('currentRole' in lj), '客户看得到驳回原因（轮到客户按 st 认，不再下发 currentRole）');
  // 2026-10-04 §八-13：现货页「我的存货」卡已撤，原「琥珀点」断言随卡删除（驳回原因客户仍看得到，见上一条）
  r = await call('o-g2', { action: 'submitCustStock', direction: 'in', truck: '晋A1', rows: [{ spec: 'Φ14×9000', pieces: 1, weight: 2.6 }], redoOf: J1._id });
  ok(!r.ok, '别家公司拿这张单号「改了重提」：拒（' + (r.msg || '') + '）');
  r = await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋LA0447', driver: '袁艳', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }], redoOf: J1._id });
  ok(r.ok && J1.redoneCode === r.data.code && J1.status === 'rejected' && !require('../cloudfunctions/api/state12.js').of('custstock', J1).role,   /* 2026-09-24 C7 4-3：不再写旧字段 currentRole，「不等客户」按 state12 现算 */ '改了重提：新单 ' + (r.data && r.data.code) + '；旧单仍是「已驳回」（不改历史），不再等客户动手');
  l = await call('o-g', { action: 'custStockList' });
  r = await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋LA0448', rows: [{ spec: 'Φ14×9000', pieces: 1, weight: 2.6 }], redoOf: J1._id });
  ok(!r.ok, '同一张再重提一次：拒（已处理）');
  console.log('\nK3 锁号只锁「真没填」');
  const IC = require(path.join(MP, 'utils', 'orgunits.js')).INTERNAL_COMPANY || '山西建投物资贸易有限公司';
  S.users.push({ _id: 'u-k1', _openid: 'o-k1', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true, orgProfileGate: true, company: IC, orgUnit: '已撤掉的旧单位' },
               { _id: 'u-k2', _openid: 'o-k2', name: '库管乙', role: 'keeper', status: 'active', phoneVerified: true, orgProfileGate: true, company: IC, orgUnit: '' });
  const m1 = (await call('o-k1', { action: 'me' })).data.user, m2 = (await call('o-k2', { action: 'me' })).data.user;
  // 2026-10-03 审核 1640 乙 口径变更：单位不在当前单位表里的现在锁（用户令：已注册人员除闻喜库外全部选单位），原「提醒不锁」
  ok(m1.needsOrgProfile === true && m1.orgProfileBlocked === true, '单位值不在当前单位表里：锁号，去补资料重选（1640 乙）');
  // 问1081-26：问1004-50（审核 11-13 裁）库房共用——公司填了、所属单位为空的库管不锁（三本账都办），照样提醒；公司也没填、或不是库管的缺单位，照旧锁到补资料页
  ok(m2.needsOrgProfile === true && m2.orgProfileBlocked === false, '库管公司已填、所属单位为空（库房共用）：不锁，只提醒（问1004-50）');
  S.users.push({ _id: 'u-k3', _openid: 'o-k3', name: '库管丙', role: 'keeper', status: 'active', phoneVerified: true, orgProfileGate: true, company: '', orgUnit: '' },
               { _id: 'u-k4', _openid: 'o-k4', name: '业务丁', role: 'sales', status: 'active', phoneVerified: true, orgProfileGate: true, company: IC, orgUnit: '' });
  const m3 = (await call('o-k3', { action: 'me' })).data.user, m4 = (await call('o-k4', { action: 'me' })).data.user;
  ok(m3.orgProfileBlocked === true, '库管公司也没填：照旧锁到补资料页');
  ok(m4.orgProfileBlocked === true, '非库管（业务经理）所属单位为空：照旧锁到补资料页');

  console.log('\nF8 / V / W / Q 结构');
  const DJ = R('pages/detail/index.js'), DW = R('pages/detail/index.wxml');
  ok(/const at = p\.status === 'locked' \? 3/.test(DJ), 'F8 锁价计划停在「提货单」');
  ok(/<view class="abtn sub" wx:if="\{\{moreBtn\}\}"/.test(DW), 'V1 左钮始终是次按钮');
  ok(/\.carhd \.k\{width:auto;flex:1;min-width:0;\}/.test(R('pages/detail/index.wxss')), 'V2 车辆块头放开宽度');
  // 2026-10-05 终版合并期望值改：wv4 V2 换皮给页面外层加了 v2 类（class="page v2"），按正则找计划版起点；找不到就报红（-1 不再静默切出整份）
  const pvAt = DW.search(/<view class="(v12 )?page( v2)?( \{\{lite \? 'lite' : ''\}\})?" wx:if="\{\{ready && plan && !o\}\}">/);   // 10-05 修件 依据：详情 B 版根补 v12 标记类＋lite（派活三「B/C/D 根补 v12＋lite」），仍锚定同一 wx:if 条件
  ok(pvAt >= 0, '找到计划版外层');
  const pv = DW.slice(pvAt);
  // 2026-09-26 72（用户令：锁货取消 3 天期限）：锁货标记不再有 overdue 警示分支，按 plan.lockInfo 认位置
  ok(pv.indexOf('<docchain') < pv.indexOf('plan.lockInfo') && pv.indexOf('<docchain') < pv.indexOf('plan.withdrawPending'), 'V3 计划版 ④ 在进度链之后');
  ok(/<view class="sec-title">操作记录<\/view>\s*<view class="log" wx:for="\{\{logsShown\}\}" wx:key="index">\s*<view class="dot"><\/view>/.test(pv), 'V4 计划版操作记录有标题和圆点');
  ok(!/<text class="stw" wx:if="\{\{stRow\.wait\}\}"> · /.test(DW), 'V15 状态行分隔点不落在行首');
  ok(!/\.gsub\{/.test(R('pages/stock/index.wxss')) && /\.gi\{[^}]*padding:8rpx 16rpx;/.test(R('pages/stock/index.wxss')), 'V6 / V7 入口两侧留白；.gsub 已随小字删（10-02）');
  ok(/\(pendCount > 0 && !scopeTag && !pendStat\)\}\}/.test(R('pages/stock/index.wxml')) && !/unbilledCount/.test(R('pages/stock/index.wxml')), 'V8 分公司领导不留空条');
  ok(/\.rnote\.out\{ margin:0 32rpx 32rpx; \}/.test(R('pages/register/index.wxss')) && /white-space:nowrap/.test(R('pages/register/index.wxss')), 'V9 / V11 注册页说明留边、「不可改」不拆行');
  ok(/AI 使用统计<\/text><text class="sarr"><text class="zf"><\/text><\/text>/.test(R('pages/mine/index.wxml')) && /\.marr\{[^}]*margin-left:8rpx;/.test(R('pages/mine/index.wxss')), 'V12 / V13 / V16 我的页');
  ok(/padding:32rpx 16rpx;margin:-32rpx 0 -32rpx 16rpx;/.test(R('pages/mine/index.wxss')) && /padding:25rpx 16rpx; margin:-25rpx 0 -25rpx 16rpx;/.test(R('pages/customer/index.wxss')), 'V10 撤回热区 ≥ 88rpx');
  // V14「我的存货 ›」加深：卡已随 2026-10-04 §八-13 撤除，该条作废
  ok(/profReq\.type !== 'org'/.test(R('pages/register/index.wxml')), 'W3 改单位的申请不说「改名字」');
  ok(/\{\{p\.unitFull\}\}暂无领导账号/.test(R('components/pg-approve/index.wxml')), 'W6 回落行用全称');
  ok(/me\.role === 'boss' \? 'pages\/stock\/index'/.test(R('app.js')), 'Q2 领导在看板弹补资料');
  const RW = R('pages/register/index.wxml');
  // 期望值改动（口径变，审核 1640 乙）：补资料页客户也必选单位，置灰与常显提示不再排除客户
  ok(/\{\{internalCompany\}\}<text class="lockmark"> 不可改<\/text><\/view><!-- 2026-09-23 返修 Q3/.test(RW) && /!\(orgMode && !orgUnit && role !== 'guest'\)/.test(RW) && /wx:if="\{\{orgMode && !orgUnit && !profReq && role !== 'guest'\}\}">\{\{orgMsg\}\}/.test(RW), 'Q3 改单位表单：内部四岗没选单位 → 置灰 + 常显提示 + 「不可改」（2026-10-16 客户不在内）');

  console.log(bad ? ('\n❌ d165 有 ' + bad + ' 处不对') : '\n✅ d165 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
