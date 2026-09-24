// d194 · 2026-09-23 F1（Codex《完整操作逻辑与人为容错方案》高风险先修）：客户存货现场数与申请不一致
// ① 闻喜库上传：逐规格比申请件数和现场件数——不一致记 mismatch + 明细（原来恒 false，少了几件照样「与计划一致」）；一致的不标
// ② 闻喜库任务数据如实带 mismatch（wxtask 页面不动，只是数据不再说谎）；上传接口如实回
// ③ 库管确认：有不一致必须写说明，说明记进记录和单上；详情、列表显著标出
// ④ 确认接口不许无说明用传入 rows 覆盖闻喜库现场数：和现场一样的视同没传；不一样的必须写原因，改前改后记下，现场原始数留在 wenxiBills 不动
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(r => setTimeout(r, 40));
const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
const job = (id, extra) => Object.assign({ _id: id, code: 'KC-' + id, direction: 'in', status: 'wenxi_pending', currentRole: 'wenxi', customerOpenid: 'o-g', customerName: '张客户',
  company: '山西立昂钢铁有限公司', truck: '晋LA0446', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }, { spec: 'Φ16×9000', pieces: 5, weight: 10 }], exported: true, exportTime: new Date(), logs: [], createTime: new Date() }, extra || {});

(async () => {
  console.log('\n【d194】F1 客户存货现场与申请不一致');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' }
  ];
  S.customer_stock_jobs = [job('a'), job('b')]; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = [];
  const J = id => S.customer_stock_jobs.find(x => x._id === id);

  console.log('\n① 闻喜库上传：真实比对');
  let r = await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'cs_a', pieces: [{ spec: 'Φ14×9000', pieces: 7 }, { spec: 'Φ16×9000', pieces: 5 }] }, FILES));
  ok(r.ok && r.data.mismatch === true, '现场 Φ14 少 2 件：上传接口如实回 mismatch:true（原来恒 false）');
  ok(J('a').mismatch === true && /Φ14×9000 申请 9 件 → 现场 7 件/.test(J('a').mismatchText) && !/Φ16/.test(J('a').mismatchText), '单上记 mismatch + 只列不一致的那个规格：' + J('a').mismatchText);
  ok((J('a').logs || []).some(l => /与申请不一致/.test(l.act || '')), '记录写「现场核实并上传资料（与申请不一致）」');
  r = await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'cs_b', pieces: [{ spec: 'Φ14×9000', pieces: 9 }, { spec: 'Φ16×9000', pieces: 5 }] }, FILES));
  ok(r.ok && r.data.mismatch === false && J('b').mismatch === false, '件数一致：不标');
  S.customer_stock_jobs.push(job('c'));
  r = await call('o-w', { action: 'qWenxiTasks' });
  const ta = (r.data || []).find(t => t._id === 'cs_a'), tb = (r.data || []).find(t => t._id === 'cs_b');
  ok(r.ok && ta && ta.trucks[0].mismatch === true && tb && tb.trucks[0].mismatch === false, '② 闻喜库任务数据如实带 mismatch（页面不动）');

  console.log('\n③ 库管确认：说明选填（用户铁律 §12.y 事后只能记——F1 返修，对 Codex「必填」的有意偏离）；入账后知会领导；可事后补写');
  S.users.push({ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
  S.__sent = [];
  r = await call('o-k', { action: 'confirmCustStock', id: 'a', zone: 'A 区' });
  ok(r.ok && J('a').status === 'completed' && !J('a').confirmNote, '★ 不写说明也照现场数入账（不拦）');
  ok((J('a').logs || []).some(l => /现场与申请不一致（库管未写说明）/.test(l.note || '')), '记录写明「现场与申请不一致（库管未写说明）」');
  ok((S.__sent || []).some(x => x.arg && x.arg.touser === 'o-b' && /现场与申请不一致/.test(JSON.stringify(x.arg.data || {}))), '★ 事后知会领导（订阅消息）');
  const la = S.customer_stock_ledger.filter(l => l.jobId === 'a');
  ok(la.find(l => l.spec === 'Φ14×9000').pieces === 7, '入账按现场数 7 件（不是申请的 9 件）');
  r = await call('o-g', { action: 'noteCustMismatch', id: 'a', note: '客户自己写' });
  ok(!r.ok, '客户不能补写：' + r.msg);
  r = await call('o-k', { action: 'noteCustMismatch', id: 'a', note: '客户少装 2 件，已电话确认' });
  ok(r.ok && J('a').confirmNote === '客户少装 2 件，已电话确认' && (J('a').logs || []).some(l => /补写现场不一致说明/.test(l.act || '')), '库管事后补写说明：落单、进记录（数和账不动）');
  r = await call('o-k', { action: 'noteCustMismatch', id: 'a', note: '再写一次' });
  ok(!r.ok, '已有说明的不再补：' + r.msg);
  r = await call('o-k', { action: 'noteCustMismatch', id: 'b', note: 'x 件' });
  ok(!r.ok, '没有不一致的不能补：' + r.msg);
  S.customer_stock_jobs.push(job('z', { rows: [{ spec: 'Φ14×9000', pieces: 0, weight: 20 }] }));
  r = await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'cs_z', pieces: [{ spec: 'Φ14×9000', pieces: 8 }] }, FILES));
  ok(r.ok && J('z').mismatch === true, '★ 申请 0 件、现场有 8 件：也算不一致（F1 返修：plan !== act）');
  r = await call('o-k', { action: 'confirmCustStock', id: 'b', zone: 'B 区' });
  ok(r.ok && J('b').status === 'completed', '一致的：不用写说明照常入账');

  console.log('\n④ 确认接口不许无说明覆盖现场数');
  S.customer_stock_jobs.push(job('d', { status: 'keeper_confirm', currentRole: 'keeper', mismatch: false,
    actualRows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }, { spec: 'Φ16×9000', pieces: 5, weight: 10 }],
    wenxiBills: [{ truck: '晋LA0446', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }, { spec: 'Φ16×9000', pieces: 5, weight: 10 }], by: '承岳库房' }] }));
  const fake = [{ spec: 'Φ14×9000', pieces: 20, weight: 52 }, { spec: 'Φ16×9000', pieces: 5, weight: 10 }];
  r = await call('o-k', { action: 'confirmCustStock', id: 'd', rows: fake });
  ok(!r.ok && /要写改的原因/.test(r.msg) && J('d').status === 'keeper_confirm', '传了和现场不一样的 rows、没写原因：拦住（' + r.msg + '）');
  r = await call('o-k', { action: 'confirmCustStock', id: 'd', rows: J('d').actualRows.slice() });
  ok(r.ok && J('d').status === 'completed' && J('d').rowsOverridden === false, '传的 rows 和现场一样：视同没传，照常入账');
  S.customer_stock_jobs.push(job('e', { status: 'keeper_confirm', currentRole: 'keeper', mismatch: false,
    actualRows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }, { spec: 'Φ16×9000', pieces: 5, weight: 10 }],
    wenxiBills: [{ truck: '晋LA0446', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }, { spec: 'Φ16×9000', pieces: 5, weight: 10 }], by: '承岳库房' }] }));
  r = await call('o-k', { action: 'confirmCustStock', id: 'e', rows: [{ spec: 'Φ14×9000', pieces: 8, weight: 20.824 }, { spec: 'Φ16×9000', pieces: 5, weight: 10 }], reason: '复磅少一件，照片第 3 张' });
  const E = J('e');
  ok(r.ok && E.status === 'completed' && E.rowsOverridden === true && E.overrideReason === '复磅少一件，照片第 3 张', '写了原因：按改后的数入账，原因记在单上');
  ok((E.logs || []).some(l => /改了现场数（原因：复磅少一件/.test(l.note || '') && /现场 Φ14×9000 9 件/.test(l.note || '') && /确认 Φ14×9000 8 件/.test(l.note || '')), '记录写明改前（现场 9 件）改后（8 件）和原因');
  ok(E.wenxiBills[0].rows[0].pieces === 9, '闻喜库现场原始数留在 wenxiBills 里不动');

  console.log('\n⑤ 界面：详情横幅 + 确认前要说明；列表琥珀标记');
  S.customer_stock_jobs.push(job('f', { status: 'keeper_confirm', currentRole: 'keeper', mismatch: true, mismatchText: 'Φ14×9000 申请 9 件 → 现场 6 件',
    actualRows: [{ spec: 'Φ14×9000', pieces: 6, weight: 15.618 }, { spec: 'Φ16×9000', pieces: 5, weight: 10 }] }));
  as('o-k'); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', 'keeper');
  const shown = [];
  const pg = mkPage('pages/detail/index.js', { me: me, modal: o => { shown.push(o); o.success && o.success({ confirm: true, content: '客户那边少装，已确认' }); },
    call: async (a, d) => { as('o-k'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg.okSign = () => {};
  pg.onLoad({ cs: 'f' }); pg.onShow(); await flush(); await flush();
  const DW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.wxml'), 'utf8');
  ok(pg.data.cs.mismatch === true && pg.data.cs.mismatchText && /wx:if="\{\{cs\.mismatch\}\}"><view class="sealt">现场与申请不一致/.test(DW), '详情 ④ 琥珀横幅「现场与申请不一致」+ 明细');
  global.wx.showModal = o => o.success && o.success({ confirm: true, content: 'C 区' });
  pg.csPrimary(); await flush(); await flush();
  ok(shown.some(s => s.title === '现场与申请不一致' && s.editable) && J('f').status === 'completed' && J('f').confirmNote === '客户那边少装，已确认', '点「确认入账」先问一句说明（选填）→ 再填库区 → 入账，说明落单');
  S.customer_stock_jobs.push(job('g', { status: 'completed', ledgered: true, mismatch: true, mismatchText: 'Φ14×9000 申请 9 件 → 现场 6 件', actualRows: [{ spec: 'Φ14×9000', pieces: 6, weight: 15.618 }] }));
  const pg2 = mkPage('pages/detail/index.js', { me: me, modal: o => o.success && o.success({ confirm: true, content: '事后补：客户少发' }),
    call: async (a, d) => { as('o-k'); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg2.okSign = () => {};
  pg2.onLoad({ cs: 'g' }); pg2.onShow(); await flush(); await flush();
  ok(pg2.data.csNoteable === true && /库管未写说明<\/view><view class="cs-addnote" wx:if="\{\{csNoteable && cs\.status === 'completed' && !cs\.confirmNote\}\}" catchtap="csAddNote">补写说明 ›<\/view>/.test(DW), '入账没写说明的：横幅琥珀「库管未写说明」+ 单独一块「补写说明 ›」（热区 ≥ 88rpx，渲染复核三批 1）');
  {
    let shown2 = 0, contents = [];
    const pg3 = mkPage('pages/detail/index.js', { me: me, modal: o => { shown2++; contents.push(o.content); if (shown2 === 1) o.success({ confirm: true, content: 'x' }); },
      call: async () => ({}) });
    pg3.setData({ cs: { id: 'g' }, csBusy: false });
    pg3.csAddNote(); await flush();
    ok(shown2 === 2 && contents[1] === 'x', '渲染复核三批 2：字太少时重开弹窗、带回刚写的字（' + JSON.stringify(contents) + '）');
  }
  pg2.csAddNote(); await flush(); await flush();
  ok(J('g').confirmNote === '事后补：客户少发', '点「补写说明」写一句，落单');
  const CW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'custstock', 'index.wxml'), 'utf8');
  ok(/wx:if="\{\{item\.mismatch\}\}"> · 现场不一致/.test(CW), '存货列表卡头琥珀「· 现场不一致」');

  console.log('\n⑥ 审核 / 审查员返修（09-23）');
  // 2 / 5：两个库管同时补写——后到的不盖先写的、logs 不重复
  S.users.push({ _id: 'u-k2', _openid: 'o-k2', name: '库管乙', role: 'keeper', status: 'active', phoneVerified: true });
  S.customer_stock_jobs.push(job('h', { status: 'completed', ledgered: true, mismatch: true, mismatchText: 'x', actualRows: [], logs: [] }));
  const [n1, n2] = await Promise.all([call('o-k', { action: 'noteCustMismatch', id: 'h', note: '甲写的说明' }), call('o-k2', { action: 'noteCustMismatch', id: 'h', note: '乙写的说明' })]);
  const H = J('h');
  ok([n1, n2].filter(x => x.ok).length === 1 && (H.logs || []).filter(l => /补写现场不一致说明/.test(l.act || '')).length === 1 && (H.confirmNote === '甲写的说明' || H.confirmNote === '乙写的说明'),
     '★ 两人同时补写：只成一条，后到的不盖先写的、记录只一笔（' + [n1, n2].map(x => x.ok ? '成' : x.msg).join(' ｜ ') + '）');
  // 6：说明不是字符串
  S.customer_stock_jobs.push(job('i', { status: 'completed', ledgered: true, mismatch: true, mismatchText: 'x', actualRows: [], logs: [] }));
  r = await call('o-k', { action: 'noteCustMismatch', id: 'i', note: {} });
  ok(!r.ok && r.msg === '写一句说明' && !J('i').confirmNote, '补写传 {}：拦，不写成「[object Object]」');
  S.customer_stock_jobs.push(job('j', { status: 'keeper_confirm', currentRole: 'keeper', mismatch: true, mismatchText: 'x', actualRows: [{ spec: 'Φ14×9000', pieces: 7, weight: 18.221 }] }));
  r = await call('o-k', { action: 'confirmCustStock', id: 'j', note: { a: 1 } });
  ok(!r.ok && /写一句说明/.test(r.msg) && J('j').status === 'keeper_confirm', '确认入账传 note:{}：拦');
  // 8：事后知会只发公司领导，没有公司领导只发运维，不发分公司领导
  S.users = S.users.filter(u => u.role !== 'boss').concat([{ _id: 'u-bT', _openid: 'o-bT', name: '天津领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '天津分公司' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }]);
  S.__sent = [];
  r = await call('o-k', { action: 'confirmCustStock', id: 'j' });
  const to8 = (S.__sent || []).map(x => x.arg && x.arg.touser);
  ok(r.ok && to8.indexOf('o-bT') < 0 && to8.indexOf('o-a') >= 0, '★ 没有公司领导：事后知会只发运维，不发分公司领导（' + JSON.stringify(to8) + '）');
  // 7：分公司领导看不到客户存货（单子没有单位，归公司领导），详情回统一话术
  r = await call('o-bT', { action: 'custStockList' });
  ok(r.ok && r.data.jobs.length === 0, '★ 分公司领导调 custStockList：一张都拿不到（原来全给）');
  r = await call('o-bT', { action: 'qCustStockDoc', id: 'a' });
  ok(!r.ok && r.msg === '无权限或不存在', '★ 分公司领导查任意单：「无权限或不存在」');
  S.users.push({ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
  r = await call('o-b', { action: 'custStockList' });
  // 2026-09-24 D9（1.7 U9，审核插件）：公司领导只列待他审批的入库，其余不列
  ok(r.ok && r.data.jobs.every(j => j.status === 'pending_approval' && j.direction === 'in') && r.data.jobs.length === S.customer_stock_jobs.filter(j => j.status === 'pending_approval' && j.direction === 'in').length, '公司领导：只列待审批的入库（D9，' + r.data.jobs.length + ' 张）');
  r = await call('o-k', { action: 'custStockList' });
  ok(r.ok && r.data.jobs.length > 0, '库管照旧全看');
  const API = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  ok(!/库管确认时必须写说明/.test(API), '1：老注释「必须写说明」改掉了');

  console.log(bad ? ('\n❌ d194 有 ' + bad + ' 处不对') : '\n✅ d194 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
