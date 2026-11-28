// d909 · V2 01/06 页签与 ?act= 跳转（逐页规格 01 §3.3、06 §3）——驱动页面真本，不是搜字符串
//  A 01 领导审批：分段 segs（待我办计数、异常只在读取失败时出现且计数「未知」；2026-10-06 用户原话「领导审批怎么还有我发起，等别人，他就是审批」→ 只留 待我办 / 已完成）、切段、顶栏回退 44px、卡上批准/驳回/看详情进详情带对的单号与 act
//  B 06 审批：挂单据的申请批准/驳回进详情带 id 与 act；没有 orderId 的照旧卡上办（不跳）
//  C 详情：?act 只认 approve|reject；数据就绪后只弹一次；批准要主钮是 approve 且无缺项；办完带 act 进来的 navigateBack
const { mkPage, ROOT } = require('./mpload');
const path = require('path');
const R = process.env.D909_ROOT ? path.resolve(process.env.D909_ROOT) : null;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ok ' : '  FAIL ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
let navs = [], backs = 0;
W.navigateTo = (o) => { navs.push(o.url); };
W.navigateBack = (o) => { backs++; };
W.getStorageSync = k => (k === 'user_role' ? 'boss' : '');
const ME = { _openid: 'FAKE_o1', companyKey: 'FAKE_公司', role: 'boss', status: 'active' };
const call = async () => [];
const rel = p => R ? path.relative(ROOT, path.join(R, 'miniprogram', p)) : p;   // 变异副本

(async () => {
  console.log('\n【d909】V2 01/06 页签与 act 跳转');
  // ---- A
  console.log('\n== A 01 领导审批 ==');
  const pa = mkPage(rel('pages/planapprove/logic.js'), { call, me: ME, alert: () => {} });
  pa.onLoad({});
  ok(pa.data.navH === pa.data.sbH + 44, '取不到胶囊时顶栏高度 = 状态栏 + 44px');
  // 改断言依据：2026-10-06 用户原话「领导审批怎么还有我发起，等别人，他就是审批」——原「默认四段 todo,wait,mine,done」过时，改为只两段，并钉死不许再出现 wait/mine
  ok(pa.data.segs.map(g => g.k).join() === 'todo,done', '默认两段，异常不显示（待我办/已完成）');
  ok(!pa.data.segs.some(g => g.k === 'wait' || g.k === 'mine' || /等别人|我发起/.test(g.t)), '没有「等别人」「我发起」段');
  ok(['components/pg-approve/index.wxml', 'components/pg-approve/index.wxml'].every(f => !/seg === 'wait'|seg === 'mine'|等别人|我发起/.test(require('fs').readFileSync((R ? path.join(R, 'miniprogram', f) : path.join(ROOT, f)), 'utf8').replace(/<!--[\s\S]*?-->/g, ''))), '原页与槽内模块模板（去注释）都不再有这两段的空态');
  pa.setData({ list: [{}, {}], withdraws: [{}], done: [{}, {}, {}], error: false });
  let sg = pa._segs();
  ok(sg[0].n === 3 && sg[0].red === true, '待我办计数 = 待审 + 撤回申请，有数带红点');
  ok(sg[1].k === 'done' && sg[1].n === 3, '已完成计数 = 已处理条数');   // 原 sg[3]：去掉两段后「已完成」在第 2 位（依据同上）
  pa.setData({ error: true });
  sg = pa._segs();
  ok(sg[0].n === '未知' && sg.some(g => g.k === 'err' && g.n === '未知'), '读取失败：待我办计数「未知」、出现异常段「未知」，不显示 0');
  ok(sg.map(g => g.k).join() === 'todo,done,err', '读取失败时三段：待我办/已完成/异常');
  ok(!sg[0].red, '读取失败不亮红点');
  pa.pickSeg({ currentTarget: { dataset: { k: 'done' } } });
  ok(pa.data.seg === 'done', '点「已完成」切段');
  // 原「点等别人切段」：该段已按 10-06 用户原话去掉，改为点「待我办」切回（切段两向都核）
  pa.pickSeg({ currentTarget: { dataset: { k: 'todo' } } });
  ok(pa.data.seg === 'todo', '点「待我办」切回');
  ok(pa.data.doneOpen === false, '「已完成」分组默认折叠');
  pa.toggleDone(); ok(pa.data.doneOpen === true, '点标题展开');
  pa.toggleDone(); ok(pa.data.doneOpen === false, '再点收起');
  navs = [];
  pa.openFullDoc({ currentTarget: { dataset: { id: 'FAKE_P1', act: 'approve' } } });
  pa.openFullDoc({ currentTarget: { dataset: { id: 'FAKE_P1', act: 'reject' } } });
  pa.openFullDoc({ currentTarget: { dataset: { id: 'FAKE_P1' } } });
  pa.openFullDoc({ currentTarget: { dataset: { id: 'FAKE_P1', act: 'hack' } } });
  ok(/plan=FAKE_P1/.test(navs[0]) && /&act=approve$/.test(navs[0]), '批准 → 详情带 plan 与 act=approve');
  ok(/plan=FAKE_P1/.test(navs[1]) && /&act=reject$/.test(navs[1]), '驳回 → 详情带 act=reject');
  ok(navs[2] && navs[2].indexOf('act=') < 0, '看详情不带 act');
  ok(navs[3] && navs[3].indexOf('act=') < 0, '未知 act 当看详情，不带');

  // ---- B
  console.log('\n== B 06 审批 ==');
  const ap = mkPage(rel('pages/approve/index.js'), { call, me: ME, alert: () => {} });
  ap.setData({ reqs: [{ orderId: 'FAKE_O1', code: 'X1' }, { orderId: '', code: 'X2' }] });
  navs = [];
  ap.passReq({ currentTarget: { dataset: { i: 0 } } });
  ap.denyReq({ currentTarget: { dataset: { i: 0 } } });
  ok(/id=FAKE_O1/.test(navs[0]) && /&act=approve$/.test(navs[0]), '有 orderId：批准进详情带 id 与 act=approve');
  ok(/id=FAKE_O1/.test(navs[1]) && /&act=reject$/.test(navs[1]), '有 orderId：驳回进详情带 act=reject');
  navs = [];
  try { ap.passReq({ currentTarget: { dataset: { i: 1 } } }); } catch (e) {}
  ok(navs.length === 0, '没有 orderId（资料修改类）不跳，照旧卡上办');

  // ---- C
  console.log('\n== C 详情 ==');
  const mk = (q) => { const d = mkPage(rel('pages/detail/index.js'), { call, me: ME, alert: () => {} }); d.onLoad(q); return d; };
  let d = mk({ id: 'FAKE_O1', act: 'approve' });
  ok(d._act === 'approve' && d._fromAct === true, '?act=approve 记下');
  d = mk({ id: 'FAKE_O1', act: 'evil' });
  ok(d._act === '' && d._fromAct === false, '未知 act 忽略');
  d = mk({ id: 'FAKE_O1', act: 'approve' });
  let pass = 0, deny = 0; d.passPendReq = () => pass++; d.denyPendReq = () => deny++;
  d.setData({ pendingReq: { canReview: true } });
  d._actFireReq(); d._actFireReq();
  ok(pass === 1 && deny === 0, '申请可批：act=approve 只弹一次批准');
  d = mk({ id: 'FAKE_O1', act: 'reject' }); pass = deny = 0; d.passPendReq = () => pass++; d.denyPendReq = () => deny++;
  d.setData({ pendingReq: { canReview: true } }); d._actFireReq();
  ok(deny === 1 && pass === 0, 'act=reject 弹驳回');
  d = mk({ id: 'FAKE_O1', act: 'approve' }); pass = 0; d.passPendReq = () => pass++;
  d.setData({ pendingReq: { canReview: false } }); d._actFireReq();
  ok(pass === 0, '申请不可批（canReview 假）不弹');
  // 计划
  const plan = (act, pri, sub, badN) => { const x = mk({ plan: 'FAKE_P1', act }); const seen = []; x._planDo = k => seen.push(k); x.setData({ planPri: pri, planSub: sub }); x._actFirePlan({ review: { badN: badN || 0 } }); x._actFirePlan({ review: { badN: badN || 0 } }); return seen; };
  ok(plan('approve', { key: 'approve' }, { key: 'reject' }).join() === 'approve', '计划 act=approve：主钮是批准 → 只弹一次批准');
  ok(plan('approve', { key: 'returnShort' }, { key: 'reject' }).length === 0, '库存不够（主钮是退回改吨数）不弹批准');
  ok(plan('approve', { key: 'approve' }, { key: 'reject' }, 2).length === 0, '有缺项（badN>0）不弹批准');
  ok(plan('reject', { key: 'approve' }, { key: 'reject' }).join() === 'reject', '计划 act=reject → 弹驳回');
  ok(plan('reject', null, null).length === 0, '没有驳回钮（无权）不弹');
  // 办完回列表
  d = mk({ id: 'FAKE_O1', act: 'approve' }); backs = 0; let rl = 0;
  d._afterAct(() => rl++);
  ok(backs === 1 && rl === 0, '带 act 进来办完 → navigateBack，不就地重取');
  d = mk({ id: 'FAKE_O1' }); backs = 0; rl = 0;
  d._afterAct(() => rl++);
  ok(backs === 0 && rl === 1, '不带 act 照旧就地重取');
  console.log(bad ? 'd909 FAIL ' + bad : 'd909 ok：01 分段（待我办/已完成）与卡上跳转、06 申请跳详情、详情 act 只弹一次并回列表');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('d909 FAIL 异常 ' + (e && e.stack || e)); process.exit(1); });
