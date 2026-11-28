// 演练八十四 · 2026-09-18：岗位 × 接口 权限矩阵（无死角检查第 2 项）
// 做法：七个岗位逐个调 api 的全部 action（只传最小参数），记录「放行 / 拒绝」，
// 再拿几条铁律去卡这张表。生成的矩阵写到 docs/权限矩阵-生成.md，给人看。
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const ROLES = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest', 'wenxi'];
const CN = { boss: '领导', admin: '运维', keeper: '库管', purchase: '物采', sales: '业务经理', guest: '客户', wenxi: '闻喜库' };
// 服务端的两张白名单（与 api/index.js 里的常量对照，改了这里对不上就会报）
// 2026-09-18 自主修改：客户在业务经理确认之后要撤计划，得能提申请、也能撤回自己提的那条；
// 闻喜库在库管确认之后要重拍照片，得能申请重传、也能撤回。两处都是「留修改入口」，不是放权。
// 2026-09-23 待办 3.3 第五类：qCustStockDoc 放客户（动作里按本公司限、白名单下发，审核认可）
// 2026-09-23 待办 5.3：qVehicle / qTruckHint 放客户（动作里只取本公司的趟）
// 2026-09-23 返修 B4 追加：resubmitPlan 放客户（被退回的计划改吨数重提；动作里只许本公司、只收 rejected）
const GUEST_ALLOW = ['openIntent', 'qMyIntents', 'seenIntent',   // 2026-09-27 第 64 条：规格-U 预付计划防重 §10「openIntent、qMyIntents 两个都要进 GUEST_ALLOW（客户提计划）」；seenIntent 是 §3.4 顶条「知道了」记 seenAt 用的（只认本人）
  'custStockLedger',   // 2026-09-24 第 7 批 D7：我的存货台账流水（动作里按本公司限，不出批次号）
  'resubmitPlan', 'qVehicle', 'qTruckHint', 'qCustStockDoc', 'qGuestStock', 'qGuestQuotes', 'qSalesNames', 'qPlanSuggest', 'submitPlan', 'myPlans',
  'updateMyPlan', 'cancelMyPlan', 'setCompany', 'fillLockTrucks', 'fillPlanPrice', 'issuePickup',   // 2026-11-07 问734：待定价锁货单补价（客户自己的单；动作里 ownsLock 判，非提交人拦）
 
  // 2026-09-23 待办 0.3：Codex 09-22 加的四个，核过都是客户该有的——补资料申请/查自己的申请、看自己的存货/提交存货申请
  'applyOrgProfile', 'myProfileReq', 'custStockList', 'submitCustStock',
  'cancelCustStock',   // 2026-09-24 第 1-2 批 D8：客户撤没导出的存货单
  'resolveBiz',   // 2026-09-24 C2 批 1-1：客户进详情前核权（只回能不能看、当前是哪张、父列表，不回内容）
  // 2026-09-23 待办 1.4：公司成员、主账号批/拒/移除员工、申请人撤回加入（主账号独有的那几个服务端再判）
  'qCompanyStaff', 'reviewCompanyJoin', 'removeCompanyStaff', 'cancelJoin',
  'qPlanDoc',   // 2026-09-23 待办 3.3：计划详情（服务端按公司判能不能看）
  'applyPlanWithdraw', 'cancelRequest',
  // E14 与全站搜索：服务端按本人/公司裁剪，不是全公司广播。
  'qNotices', 'qNoticeCount', 'markNoticeRead', 'qSearch'];
const WENXI_ALLOW = ['qWenxiTasks', 'uploadWenxiBill', 'qWenxiStock', 'applyRetake', 'cancelRetake'];
// 三个入口人人可调（认身份 / 落地页 / 首屏）
const OPEN = ['qBoot', 'getConfig', 'qPageBoot'];

const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
const ACTIONS = Array.from(new Set((src.match(/case '([a-zA-Z]+)'/g) || []).map(x => x.slice(6, -1)))).sort();

(async () => {
  console.log('\n【d84】岗位 × 接口 权限矩阵');
  S.users = ROLES.map(r => ({ _id: r, _openid: 'o-' + r, name: CN[r], role: r, status: 'active', phoneVerified: true,
    company: r === 'guest' ? '山西立昂钢铁有限公司' : '' }));
  S.orders = []; S.plans = []; S.prices = []; S.requests = []; S.oplogs = [];

  const grid = {};
  for (const role of ROLES) {
    as('o-' + role);
    grid[role] = {};
    for (const a of ACTIONS) {
      let r;
      try { r = await api.main({ action: a }); } catch (e) { r = { ok: false, msg: '抛错：' + (e && e.message) }; }
      // 「参数不对」「单据不存在」这类算放行（闸门过了，只是没给参数）；
      // 只有明确的权限话术才算拦住
      const msg = String((r && r.msg) || '');
      const denied = !r.ok && /无权|不能|由|只有|仅|不给|未开放|归|账号未启用|不是你的|看不了/.test(msg);
      grid[role][a] = denied ? '拒' : (r && r.ok ? '过' : '过(参数)');
    }
  }

  // 铁律一：客户只能碰白名单里的
  const guestPassed = ACTIONS.filter(a => grid.guest[a] !== '拒');
  // 2026-10-25 红基线 A（W14 6dde3c39）：外部货主的三个接口在白名单里，但真闸在服务端的身份判（绑货主 + 外部岗位），
  // 参数不全时先回「缺编号／分段不对」会让空参矩阵误当放行。这里不是放宽：只豁免这三个，且必须用齐全参数实打实证明普通客户被「无权限或不存在」拦住。
  const EXT_GATED = ['qExtPlans', 'extApprovePlan', 'extRejectPlan'];
  const extFull = { qExtPlans: { seg: 'todo' }, extApprovePlan: { reqId: 'd84-ext-approve-0001', planId: 'P-x', rev: 0 }, extRejectPlan: { reqId: 'd84-ext-reject-0001', planId: 'P-x', rev: 0, reason: '不要了' } };
  const extProof = {};
  as('o-guest');
  for (const a of EXT_GATED) {
    let r; try { r = await api.main(Object.assign({ action: a }, extFull[a])); } catch (e) { r = { ok: false, msg: '抛错' }; }
    extProof[a] = !!r && r.ok === false && /无权限或不存在/.test(String(r.msg || ''));
    ok(extProof[a], '普通客户（没绑外部货主）调 ' + a + ' 带齐参数仍被「无权限或不存在」拦住（' + JSON.stringify(r).slice(0, 80) + '）');
  }
  const guestExtra = guestPassed.filter(a => GUEST_ALLOW.indexOf(a) < 0 && OPEN.indexOf(a) < 0 && !(EXT_GATED.indexOf(a) >= 0 && extProof[a]));
  ok(!guestExtra.length, '客户只能调白名单里的接口，多出来的：' + (guestExtra.join('、') || '无'));

  // 铁律二：闻喜库同理
  const wxPassed = ACTIONS.filter(a => grid.wenxi[a] !== '拒');
  const wxExtra = wxPassed.filter(a => WENXI_ALLOW.indexOf(a) < 0 && OPEN.indexOf(a) < 0);
  ok(!wxExtra.length, '闻喜库只能调那三个接口，多出来的：' + (wxExtra.join('、') || '无'));

  // 铁律三：物采碰不到计划与销售侧（09-18 修的那批）
  const purchaseNo = ['qPlans', 'reviewPlan', 'confirmPlan', 'settleSale', 'issueSaleBill', 'markSaleInvoice',
    'markSaleInvoiceBatch', 'unsettleSale', 'qSaleUninvoiced', 'qSaleUnsettled'];
  const purchaseLeak = purchaseNo.filter(a => ACTIONS.indexOf(a) >= 0 && grid.purchase[a] !== '拒');
  ok(!purchaseLeak.length, '物采碰不到计划与销售侧，漏的：' + (purchaseLeak.join('、') || '无'));

  // 铁律四：只有领导/运维能审批、改岗、改额度
  const bossOnly = ['reviewPlan', 'reviewRequest', 'reviewUser', 'setUserRole', 'removeUser', 'retireUsers',
    'setFundLimit', 'addFundBatch', 'delFundBatch', 'unsettleSale', 'unsettleOrder', 'fixOrderRows', 'qTrace', 'resetPwd', 'qBatchPnl'];   // 2026-09-24 批次价格涨跌：只公司领导 / 运维
  const leak4 = [];
  bossOnly.forEach(a => {
    if (ACTIONS.indexOf(a) < 0) return;
    ['keeper', 'purchase', 'sales', 'guest', 'wenxi'].forEach(r => { if (grid[r][a] !== '拒') leak4.push(r + '→' + a); });
  });
  ok(!leak4.length, '审批、改岗、改额度、撤结算只有领导和运维能做，漏的：' + (leak4.join('、') || '无'));

  // 铁律五：运维能调的最多（顶班），客户最少
  const cnt = r => ACTIONS.filter(a => grid[r][a] !== '拒').length;
  ok(cnt('admin') >= cnt('boss') && cnt('boss') > cnt('guest') && cnt('wenxi') <= cnt('guest') + 3,
     '放行面：运维 ' + cnt('admin') + ' ≥ 领导 ' + cnt('boss') + ' > 客户 ' + cnt('guest') + '，闻喜库 ' + cnt('wenxi'));

  // 停用、退出登录的账号一律拒（抽三个接口验）
  S.users.push({ _id: 'off', _openid: 'o-off', name: '停用的', role: 'keeper', status: 'disabled', phoneVerified: true });
  S.users.push({ _id: 'out', _openid: 'o-out', name: '退出的', role: 'keeper', status: 'active', phoneVerified: true, loggedOut: true });
  S.users.push({ _id: 'np', _openid: 'o-np', name: '没验号的', role: 'keeper', status: 'active', phoneVerified: false });
  for (const [who, label] of [['o-off', '停用'], ['o-out', '已退出登录'], ['o-np', '没验手机号']]) {
    as(who);
    const rs = await Promise.all(['qStock', 'qOrders', 'addOrder'].map(a => api.main({ action: a })));
    ok(rs.every(r => !r.ok), label + '的账号一律拒');
  }
  as('');
  const anon = await api.main({ action: 'qStock' });
  ok(!anon.ok, '没有 openid 的调用一律拒');

  // 生成矩阵文档
  const lines = ['# 岗位 × 接口 权限矩阵（自动生成）', '',
    '由 `lab/d84_rolematrix.js` 跑出来的：逐个岗位调每个接口，看服务端放行还是拦住。',
    '「拒」= 被权限话术拦住；「过(参数)」= 闸门过了、只是没给参数；「过」= 直接成功。', '',
    '| 接口 | ' + ROLES.map(r => CN[r]).join(' | ') + ' |',
    '|---|' + ROLES.map(() => '---').join('|') + '|'];
  ACTIONS.forEach(a => lines.push('| `' + a + '` | ' + ROLES.map(r => grid[r][a]).join(' | ') + ' |'));
  lines.push('', '生成时间：2026-09-18。接口共 ' + ACTIONS.length + ' 个。');
  fs.writeFileSync(path.join(__dirname, '..', 'docs', '权限矩阵-生成.md'), lines.join('\n') + '\n');
  console.log('  · 矩阵已写到 docs/权限矩阵-生成.md（' + ACTIONS.length + ' 个接口 × 7 个岗位）');

  console.log(bad === 0 ? '\n✅ d84 全部通过' : ('\n❌ d84 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
