// d59 · 「我的待办」按岗位隔离（马超 2026-09-11「是谁的待办，就在谁的待办显示」；09-13 又核一遍）
// 两件事一起验：
//  ① 运维切视角时服务端按 as 分（原来只认真实身份 admin，四个视角一模一样）；
//  ② 每一类挂的岗位对不对（马超 09-13：闻喜库只管出库，入库归物采和库管）。
const path = require('path'), fs = require('fs');
console.log('读的根路径：' + path.join(__dirname, '..'));
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
function login(role, name) {
  const oid = 'lab-' + role;
  if (!S.users.some(u => u._openid === oid)) {
    S.users.push({ _id: 'u-' + oid, _openid: oid, name: name || role, role: role, status: 'active' });
  }
  sdk.__setOpenid(oid);
}

// 一批横跨各岗的在途单据
S.orders.push(
  // 已导出、盖章单没传 → 闻喜库
  { _id: 'o1', code: 'SJTH-202609-022', mode: 'out', voided: false, date: '2026-09-10', party: '甲',
    exported: true, wbRequired: true, warehouseBills: [], truck: '晋L1', totalWeight: 36.975,
    items: [{ spec: 'Φ20×9000', weight: 36.975, salePrice: 3200 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', logs: [] },
  // 已结算、销项票没开 → 业务经理
  { _id: 'o2', code: 'SJTH-202609-001', mode: 'out', voided: false, date: '2026-08-26', party: '乙',
    exported: true, wbConfirmed: true, wxStatus: 'done', truck: '晋L2', totalWeight: 30,
    items: [{ spec: 'Φ12×9000', weight: 30, salePrice: 3100 }], saleSettleStatus: 'settled', saleInvoiceStatus: 'none', logs: [] },
  // 入库：到货通知单没导（库管）＋ 还没核实到货（库管）＋ 没对结算（物采）
  { _id: 'i1', code: 'RK-202609-001', mode: 'in', voided: false, date: '2026-09-09', party: '建龙',
    verified: false, arrivalExported: false, truck: '晋M1', totalWeight: 33,
    items: [{ spec: 'Φ12×9000', weight: 33 }], settleStatus: 'none', invoiceStatus: 'none', logs: [] }
);

const mineWho = r => Array.from(new Set(((r.data || {}).mine || []).map(x => x.who)));
const labels = (arr) => (arr || []).map(x => x.label);
const has = (arr, re) => (arr || []).some(x => re.test(x.label));

// 归位表（马超 09-13 定）
const OWNER = [
  [/盖章出库单还没传/,        'wenxi'],
  [/提货申请单还没导出/,      'keeper'],
  [/等你确认无误/,            'keeper'],
  [/到货通知单还没导出/,      'keeper'],
  [/跟建龙对结算/,            'purchase'],
  [/进项发票还没核销/,        'purchase'],
  [/客户提了计划/,            'sales'],
  [/补司机车牌/,              'sales'],
  [/锁货待提/,                'sales'],
  [/销售结算单还没开/,        'sales'],
  [/销项发票还没开/,          'sales']
];

(async () => {
  console.log('\n【d59】我的待办按岗位隔离');

  console.log('\n══ ① 每一类挂的岗位（马超 09-13 归位）══');
  login('admin', '马芸超');
  let r = await apiFn.main({ action: 'qTodo' });
  ok(r.ok, 'qTodo 通' + (r.ok ? '' : '：' + r.msg));
  // 2026-09-19：admin 去重后，链路类只在 others（不再灌进 mine），归位口径从 others 读。
  const all = (r.data.others || []);          // 运维视角＝全链，挂在「其他环节待办」
  OWNER.forEach(function (x) {
    const hit = all.filter(function (t) { return x[0].test(t.label); });
    if (!hit.length) return;                   // 这一类当前没有在途单，跳过
    ok(hit.every(function (t) { return t.who === x[1]; }),
       '「' + hit[0].label + '」挂 ' + x[1] + '　得 ' + hit[0].who);
  });

  console.log('\n══ ② 运维切各岗视角：「我的」只剩自己的 ══');
  for (const as of ['keeper', 'sales', 'purchase', 'wenxi']) {
    r = await apiFn.main({ action: 'qTodo', as: as });
    const w = mineWho(r);
    ok(r.ok && r.data.role === as, as + ' 视角：服务端按 ' + as + ' 算　得 ' + (r.data && r.data.role));
    ok(w.every(function (x) { return x === as; }), as + ' 视角：我的待办只有自己的　得 [' + w.join(',') + ']');
  }

  console.log('\n══ ③ 盖章单那条只在闻喜库名下 ══');
  const seen = {};
  for (const as of ['keeper', 'sales', 'purchase', 'wenxi', 'boss']) {
    r = await apiFn.main({ action: 'qTodo', as: as });
    seen[as] = has(r.data.mine, /盖章出库单还没传/);
  }
  ok(seen.wenxi === true, '闻喜库视角：在「我的」里');
  ok(!seen.keeper && !seen.sales && !seen.purchase && !seen.boss,
     '库管/业务经理/物采/领导视角：都不在「我的」里　得 ' + JSON.stringify(seen));
  r = await apiFn.main({ action: 'qTodo', as: 'keeper' });
  const oth = (r.data.others || []).filter(function (x) { return /盖章出库单还没传/.test(x.label); })[0];
  ok(!!oth, '库管在「别人卡着的」里看得到它');
  ok(oth && oth.whoName === '闻喜库', '标着「闻喜库」　得 ' + (oth && oth.whoName));

  console.log('\n══ ④ 入库两条都归库管（马超 09-17：核实到货只有库管能点） ══');
  r = await apiFn.main({ action: 'qTodo', as: 'keeper' });
  ok(has(r.data.mine, /到货通知单还没导出/), '库管：到货通知单还没导出　在我的里');
  // 2026-09-29 审核（用户：「库管不需要再拍照核实到货」）：这条待办整条撤了，改成反证——我的、其他环节两边都不再出现
  ok(!has(r.data.mine, /核实到货/) && !has(r.data.others, /核实到货/), '★ 库管：核实到货 我的、其他环节待办都不再出现');
  r = await apiFn.main({ action: 'qTodo', as: 'purchase' });
  ok(!has(r.data.mine, /入库单还没核实到货/), '物采：核实到货 不在我的里');
  ok(!has(r.data.mine, /到货通知单还没导出/), '物采：到货通知单 不在我的里');

  console.log('\n══ ④之二 admin 不再一单两显（2026-09-19 实机反馈修）══');
  login('admin', '马芸超');
  r = await apiFn.main({ action: 'qTodo' });
  // 链路类（有 party/在途单）全部只进 others，不进 mine。mine 里只剩 admin 亲手批的那几项。
  const adminMineChain = (r.data.mine || []).filter(function (x) { return OWNER.some(function (o) { return o[0].test(x.label); }); });
  ok(adminMineChain.length === 0,
     'admin：链路类不在「我的待办」里（去重）　得 ' + labels(adminMineChain).join(' / '));
  const mineLabels = new Set(labels(r.data.mine));
  const dup = labels(r.data.others).filter(function (l) { return mineLabels.has(l); });
  ok(dup.length === 0, 'admin：同一条不在「我的」和「其他环节」各显一次　重复的 ' + dup.join(' / '));

  console.log('\n══ ⑤ 领导视角：我的只有等他批的 ══');
  r = await apiFn.main({ action: 'qTodo', as: 'boss' });
  ok((r.data.mine || []).every(function (x) { return x.who === 'boss'; }),
     '领导的「我的」里没有别岗的活　得 [' + mineWho(r).join(',') + ']');

  console.log('\n══ ⑥ 红点只数「我的」，不把别人的数进去 ══');
  for (const as of ['keeper', 'purchase', 'sales']) {
    r = await apiFn.main({ action: 'qTodo', as: as });
    const sum = (r.data.mine || []).reduce(function (a, x) { return a + x.n; }, 0);
    ok(r.data.total === sum, as + '：total＝我的笔数之和　得 ' + r.data.total + ' / ' + sum);
  }

  console.log('\n══ ⑥之二 「别人卡着的」只显示跟自己这条链有关的（马超 09-13）══');
  // 销售链：客户计划→提货申请单→盖章单→库管确认→销售结算→销项票
  // 采购链：入库→到货通知单→核实到货→跟建龙对结算→进项票
  r = await apiFn.main({ action: 'qTodo', as: 'sales' });
  ok(!has(r.data.others, /进项发票还没核销/) && !has(r.data.others, /跟建龙对结算/) && !has(r.data.others, /到货通知单/),
     '业务经理：别人卡着的里没有采购链的活　得 ' + labels(r.data.others).join(' / '));
  ok((r.data.others || []).every(function (x) { return x.chain === 'sale'; }), '业务经理看到的都是销售链');
  r = await apiFn.main({ action: 'qTodo', as: 'purchase' });
  ok(!has(r.data.others, /销项发票还没开/) && !has(r.data.others, /客户提了计划/) && !has(r.data.others, /盖章出库单/),
     '物采：别人卡着的里没有销售链的活　得 ' + labels(r.data.others).join(' / '));
  ok((r.data.others || []).every(function (x) { return x.chain === 'buy'; }), '物采看到的都是采购链');
  r = await apiFn.main({ action: 'qTodo', as: 'wenxi' });
  ok((r.data.others || []).every(function (x) { return x.chain === 'sale'; }), '闻喜库只看销售链（他只管出库）');
  r = await apiFn.main({ action: 'qTodo', as: 'keeper' });
  const kc = Array.from(new Set((r.data.others || []).map(function (x) { return x.chain; })));
  ok(kc.indexOf('sale') >= 0 && kc.indexOf('buy') >= 0, '库管两条链都看得到（他在两条链上）　得 ' + kc.join(','));

  console.log('\n══ ⑦ 别的岗位传 as 不认（不能冒充别人的视角）══');
  login('keeper', '张库管');
  r = await apiFn.main({ action: 'qTodo', as: 'sales' });
  ok(r.ok && r.data.role === 'keeper', '库管传 as=sales 仍按库管算　得 ' + (r.data && r.data.role));
  ok(mineWho(r).every(function (x) { return x === 'keeper'; }), '库管只看到库管的');
  login('admin', '马芸超');
  r = await apiFn.main({ action: 'qTodo', as: '不存在的岗' });
  ok(r.ok && r.data.role === 'admin', '运维传个不认识的岗位：退回运维本身');

  console.log('\n══ ⑧ 前端四个取待办的口子都带上视角 ══');
  const MP = path.join(__dirname, '..', 'miniprogram');
  ['pages/settle/index.js', 'pages/mine/index.js', 'custom-tab-bar/index.js'].forEach(f => {
    const s = fs.readFileSync(path.join(MP, f), 'utf8');
    // 2026-10-24 问092 d752：结算页的 qTodo 参数改为 Object.assign(todoArg(), { tri: 1 }) 形式（三方差异并进待办请求）——视角仍由 todoArg() 带；只对结算页认这一种写法，别的口子仍须原样 call('qTodo', todoArg())
    ok(!/call\('qTodo'\)/.test(s) && (f === 'pages/settle/index.js' ? /call\('qTodo', Object\.assign\(todoArg\(\), isPurchase\(\) \? \{ tri: 1 \} : \{\}\)\)/.test(s) : /call\('qTodo', todoArg\(\)\)/.test(s)) && /todoArg\s*\}\s*=\s*require\([^)]*role/.test(s),
       f + '：call(qTodo, todoArg()) 且引了 todoArg');
  });

  // 首屏 qPageBoot 也要带视角：运维预览别的岗位时，添加页首屏待办与 qTodo 同一份参数
  [['pages/add/index.js', 'add'], ['pages/mine/index.js', 'mine']].forEach(function (x) {
    const s = fs.readFileSync(path.join(MP, x[0]), 'utf8');
    ok(new RegExp("call\\('qPageBoot', Object\\.assign\\(\\{ page: '" + x[1] + "' \\}, todoArg\\(\\)\\)\\)").test(s) && s.indexOf("call('qPageBoot', { page: '" + x[1] + "' })") < 0, x[0] + '：qPageBoot 带 todoArg()');
  });

  console.log(FAIL ? `\nd59 不通过：${FAIL} 项` : '\nd59 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
