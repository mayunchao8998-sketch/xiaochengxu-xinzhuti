// d784 · 2026-10-05 E14 返修（Codex 0002 信第一节 N01、N02 / N04；第 6 项服务端）——服务端独立反例，分三节
// 甲 N01：排序 createdAt 降序＋_id 降序、复合游标；同一毫秒 31 条可见＋中间夹无权条目，翻到底不漏不重；旧数字游标照收；
//        一轮扫满 200 条仍不够一页时带非零游标回短页，接着取能取到后面的
// 乙 N02 / N04：列表、计数、按 ids 标已读三处都按现行业务读权重核——业务经理失去计划读权、客户换公司、单据交接（单 / 申请）、
//        账号停用、分单位领导；混一条无权 id 整次拒一条不写；无权与不存在同一句
// 丙 resolveBiz 认 request：挂单且本人能看那张单的回 target；pending 如实；无权与不存在同一句
const path = require('path'), fs = require('fs'), vm = require('vm'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { setClock } = require('./fixclock');
setClock('2026-10-05T04:00:00Z');
const { load, S, as } = require('./load');
const stub = require('wx-server-sdk');
const ROOT = path.join(__dirname, '..');
const API = 'cloudfunctions/api/index.js';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 内部函数：同一份真本源码加一行导出（只在内存里加，不写文件）
function loadInner() {
  const file = path.join(ROOT, API);
  const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__T = { notify: notify, noticeLog: noticeLog, noticeId: noticeId };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports.__T;
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; stub.__clearSent();
  S.users = [U('b', 'boss'), U('bx', 'boss', { orgUnit: 'FAKE_电商' }), U('s', 'sales'), U('a', 'admin'),
    U('g1', 'guest', { company: 'FAKE_甲公司', companyKey: 'fake甲' }), U('g2', 'guest', { company: 'FAKE_乙公司', companyKey: 'fake乙' }),
    U('off', 'sales', { status: 'pending' })];
  S.plans = [{ _id: 'P1', code: 'P20261005-001', status: 'pending', rev: 3, orgUnit: '', companyKey: 'fake甲', customerName: 'FAKE_甲公司', totalWeight: 10 },
    { _id: 'P2', code: 'P20261005-002', status: 'pending', rev: 1, orgUnit: 'FAKE_电商', companyKey: 'fake乙', customerName: 'FAKE_乙公司', totalWeight: 10 }];
  S.notices = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = [];
}
const sends = () => stub.__sent().filter(x => /subscribeMessage\.send/.test(x.api));

(async () => {
  console.log('\n【d784】E14 返修服务端：N01 分页、N02/N04 三处同口径、resolveBiz 认 request');
  const api = load(API);
  const T = loadInner();
  const call = (who, ev) => { as(who); return api.main(ev); };
  const INFO = { orderCode: 'FAKE_P', result: '待审批', title: 'FAKE_审批', page: 'pages/planapprove/index' };
  const sec = {};
  const okS = (s, c, m) => { sec[s] = sec[s] || [0, 0]; sec[s][0]++; if (!c) sec[s][1]++; ok(c, m); };
  async function walk(who, extra) {
    const ids = [], pages = []; let cur = 0, k = 0;
    do {
      const r = await call(who, Object.assign({ action: 'qNotices', limit: 20 }, extra || {}, cur ? { cursor: cur } : {}));
      if (!r || !r.ok) return { err: (r && r.msg) || 'x', ids: ids, pages: pages };
      pages.push(r.data.list.length); r.data.list.forEach(x => ids.push(x.id)); cur = r.data.cursor; k++;
    } while (cur && k < 50);
    return { ids: ids, pages: pages };
  }

  console.log('\n甲 N01 分页');
  reset();
  for (let i = 0; i < 31; i++) await T.notify({ t: 'plan', id: 'P2', round: 'FAKE_v' + i }, [{ openid: 'o-bx' }], INFO);   // 本单位，可见
  for (let i = 0; i < 12; i++) await T.notify({ t: 'plan', id: 'P1', round: 'FAKE_x' + i }, [{ openid: 'o-bx' }], INFO);   // 非本单位，无权，按 _id 夹在中间
  S.notices.forEach(x => { x.createdAt = 1791172800000; });
  const vis = S.notices.filter(x => x.bizId === 'P2').map(x => x._id).sort().reverse();
  const nope = S.notices.filter(x => x.bizId === 'P1').map(x => x._id);
  const allSorted = S.notices.map(x => x._id).sort().reverse();
  const firstNope = allSorted.indexOf(nope.slice().sort().reverse()[0]);
  okS('甲', firstNope > 0 && firstNope < 31, '784-1 夹具：同一毫秒 43 行（可见 31、无权 12），无权行按 _id 夹在可见行中间（首个无权行排第 ' + (firstNope + 1) + '）');
  let w = await walk('o-bx');
  const uniq = w.ids.filter((x, i, a) => a.indexOf(x) === i);
  okS('甲', !w.err && w.ids.length === 31 && uniq.length === 31 && vis.every(x => w.ids.indexOf(x) >= 0),
    '★ 784-2 同毫秒 31 条可见＋夹 12 条无权：翻到底拿到 31 条、不重、不漏（各页 ' + w.pages.join('/') + '，实得 ' + w.ids.length + '，去重 ' + uniq.length + '）');
  okS('甲', JSON.stringify(w.ids) === JSON.stringify(vis), '784-3 顺序就是 createdAt 降序、_id 降序（稳定，翻页不跳）');
  okS('甲', !w.ids.some(x => nope.indexOf(x) >= 0), '784-4 无权条目一条不出');
  const p1 = await call('o-bx', { action: 'qNotices', limit: 20 });
  okS('甲', p1.ok && p1.data.list.length === 20 && typeof p1.data.cursor === 'string' && /^\d+_n[0-9a-f]+$/.test(p1.data.cursor), '784-5 第一页 20 条（被过滤的不让它少拿），游标是「createdAt_id」字符串（实得 ' + p1.data.list.length + '）');
  // 旧数字游标：时间不同的三条，数字游标按旧口径只比 createdAt
  reset();
  for (let i = 0; i < 3; i++) await T.notify({ t: 'plan', id: 'P1', round: 'FAKE_o' + i }, [{ openid: 'o-b' }], INFO);
  S.notices.forEach((x, i) => { x.createdAt = 1791172800000 + i * 1000; });
  const old = await call('o-b', { action: 'qNotices', limit: 20, cursor: 1791172801500 });
  okS('甲', old.ok && old.data.list.length === 2 && old.data.cursor === 0, '★ 784-6 旧调用传数字游标照收：取比它早的 2 条，到底回 0（实得 ' + (old.data && old.data.list.length) + '，游标 ' + (old.data && old.data.cursor) + '）');
  const zero = await call('o-b', { action: 'qNotices', limit: 20, cursor: 0 });
  okS('甲', zero.ok && zero.data.list.length === 3, '784-7 游标 0 / 不带：从头取');
  // 扫满 200 条仍不够一页：带非零游标回短页
  reset();
  for (let i = 0; i < 230; i++) await T.notify({ t: 'plan', id: 'P1', round: 'FAKE_h' + i }, [{ openid: 'o-bx' }], INFO);   // 新的 230 条全无权
  for (let i = 0; i < 5; i++) await T.notify({ t: 'plan', id: 'P2', round: 'FAKE_k' + i }, [{ openid: 'o-bx' }], INFO);   // 旧的 5 条可见
  S.notices.forEach(x => { x.createdAt = x.bizId === 'P1' ? 1791172900000 : 1791172800000; });
  const s1 = await call('o-bx', { action: 'qNotices', limit: 20 });
  okS('甲', s1.ok && s1.data.list.length < 20 && !!s1.data.cursor, '★ 784-8 一轮扫满 200 条仍不够一页：回短页（' + (s1.data && s1.data.list.length) + ' 条）且游标不为 0，不当成到底');
  w = await walk('o-bx');
  okS('甲', !w.err && w.ids.length === 5, '784-9 照游标接着取：后面 5 条可见的全拿到（各页 ' + w.pages.join('/') + '）');

  console.log('\n乙 N02 / N04 三处同口径');
  const three = async (who, ids) => {
    const l = await call(who, { action: 'qNotices' }), c = await call(who, { action: 'qNoticeCount', withTodo: true });
    const m = await call(who, { action: 'markNoticeRead', ids: ids });
    return { l: l, c: c, m: m, unread: ids.map(x => (S.notices.find(r => r._id === x) || {}).readAt === 0) };
  };
  const hid = (r, label) => !!r.l && (r.l.ok ? r.l.data.list.length === 0 : true) && (r.c.ok ? r.c.data.unread === 0 && r.c.data.todo === 0 : true)
    && r.m && !r.m.ok && r.unread.every(Boolean) && !JSON.stringify(r.l).includes('FAKE_审批');
  const show = r => (r.l.ok ? r.l.data.list.length : 'x') + '/' + (r.c.ok ? r.c.data.unread + ',' + r.c.data.todo : 'x') + '/' + (r.m.ok ? 'n=' + r.m.data.n : r.m.msg);
  // ① 业务经理失去计划读权（Codex N02 复现那条）
  reset(); S.plans[0].salesOpenid = 'o-s';
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-s' }], INFO);
  let pre = await call('o-s', { action: 'qNotices' });
  S.plans[0].salesOpenid = 'FAKE_OTHER_SALES'; S.plans[0]._openid = 'FAKE_OTHER_SALES';
  let doc = await call('o-s', { action: 'qPlanDoc', id: 'P1' });
  let r = await three('o-s', [S.notices[0]._id]);
  okS('乙', pre.ok && pre.data.list.length === 1 && !doc.ok && hid(r), '★ 784-10 业务经理：计划交给别人后详情无权，列表 / 计数 / 标已读三处一致不出、不计、拒（列表/计数/标 ' + show(r) + '）');
  // ② 客户换公司：行上 coKey 是旧公司，人现在是乙公司
  reset();
  await T.notify({ t: 'plan', id: 'P1', coKey: 'fake甲' }, [{ openid: 'o-g1' }], INFO);
  pre = await call('o-g1', { action: 'qNotices' });
  S.users.find(u => u._id === 'u-g1').companyKey = 'fake乙'; S.users.find(u => u._id === 'u-g1').company = 'FAKE_乙公司';
  r = await three('o-g1', [S.notices[0]._id]);
  okS('乙', pre.ok && pre.data.list.length === 1 && hid(r), '★ 784-11 客户换公司：换前的行三处一致不出、不计、拒（' + show(r) + '）');
  // ②' Codex N04 原样：行 coKey 与人一致、对象却是别家公司的
  reset();
  await T.notify({ t: 'plan', id: 'P2', coKey: 'fake甲' }, [{ openid: 'o-g1' }], INFO);
  r = await three('o-g1', [S.notices[0]._id]);
  okS('乙', hid(r), '784-12 客户：行上公司对得上、对象是别家公司的，同样三处一致（' + show(r) + '）');
  // ③ 交接：单据交给别的业务经理
  reset();
  S.orders = [{ _id: 'O1', code: 'FAKE_O1', mode: 'out', status: 'normal', salesOpenid: 'o-s', orgUnit: '', items: [], totalWeight: 1 }];
  await T.notify({ t: 'order', id: 'O1' }, [{ openid: 'o-s' }], Object.assign({}, INFO, { page: 'pages/detail/index' }));
  pre = await call('o-s', { action: 'qNotices' });
  S.orders[0].salesOpenid = 'FAKE_NEW_SALES';
  r = await three('o-s', [S.notices[0]._id]);
  okS('乙', pre.ok && pre.data.list.length === 1 && hid(r), '★ 784-13 交接（出库单交给别的业务经理）：原收件人三处一致不出、不计、拒（' + show(r) + '）');
  // ③' 交接：申请 decider 改成别人
  reset();
  S.requests = [{ _id: 'R1', code: 'FAKE_R1', type: 'edit', status: 'pending', _openid: 'o-s', orgUnit: '' }];
  await T.notify({ t: 'request', id: 'R1' }, [{ openid: 'o-s' }], INFO);
  pre = await call('o-s', { action: 'qNotices' });
  S.requests[0].decider = 'FAKE_NEW_SALES';
  r = await three('o-s', [S.notices[0]._id]);
  okS('乙', pre.ok && pre.data.list.length === 1 && hid(r), '784-14 交接（申请 decider 改给别人）：原收件人三处一致（' + show(r) + '）');
  // ④ 停用
  reset();
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-s' }], INFO);
  S.users.find(u => u._id === 'u-s').status = 'disabled';
  r = await three('o-s', [S.notices[0]._id]);
  okS('乙', !r.l.ok && !r.c.ok && !r.m.ok && r.unread[0], '★ 784-15 账号停用：三个接口一律拒，库里仍未读（' + [r.l.msg, r.c.msg, r.m.msg].join(' / ') + '）');
  // ⑤ 分单位领导
  reset();
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-bx' }], INFO);
  r = await three('o-bx', [S.notices[0]._id]);
  okS('乙', hid(r), '784-16 分单位领导：非本单位对象三处一致（' + show(r) + '）');
  // ⑥ 混一条无权 id：整次拒、一条不写
  reset(); S.plans[0].salesOpenid = 'o-s'; S.plans[1].salesOpenid = 'o-s';
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-s' }], INFO);
  await T.notify({ t: 'plan', id: 'P2' }, [{ openid: 'o-s' }], INFO);
  S.plans[1].salesOpenid = 'FAKE_OTHER_SALES';
  const okId = S.notices.find(x => x.bizId === 'P1')._id, noId = S.notices.find(x => x.bizId === 'P2')._id;
  const mx = await call('o-s', { action: 'markNoticeRead', ids: [okId, noId] });
  okS('乙', mx && !mx.ok && S.notices.every(x => x.readAt === 0), '★ 784-17 一次标两条、其中一条已无权：整次拒、两条都不写（' + (mx && mx.msg) + '）');
  const m1 = await call('o-s', { action: 'markNoticeRead', ids: [okId] });
  okS('乙', m1.ok && m1.data.n === 1, '784-18 只标能看的那条：照常标上');
  // ⑦ 无权与不存在同一句
  const ma = await call('o-s', { action: 'markNoticeRead', ids: [noId] }), mb = await call('o-s', { action: 'markNoticeRead', ids: ['nFAKE_NOT_EXIST'] });
  const mc = await call('o-b', { action: 'markNoticeRead', ids: [okId] });   // 别人的行
  okS('乙', !ma.ok && !mb.ok && !mc.ok && ma.msg === mb.msg && mb.msg === mc.msg && ma.msg === '无权限或不存在', '784-19 无权 / 不存在 / 别人的行：同一句「' + ma.msg + '」');
  // ⑧ 计数：能看的仍计
  const cc = await call('o-s', { action: 'qNoticeCount', withTodo: true });
  okS('乙', cc.ok && cc.data.unread === 0 && cc.data.todo === 0 && cc.data.todo <= cc.data.unread, '784-20 计数与列表同口径（问331：待响应≤未读）：已读的既不计未读也不计待响应、无权那条不计（未读 ' + cc.data.unread + '，待响应 ' + cc.data.todo + '）');

  console.log('\n丙 resolveBiz 认 request');
  reset();
  S.orders = [{ _id: 'O1', code: 'FAKE_O1', mode: 'out', status: 'normal', salesOpenid: 'o-s', orgUnit: '', items: [], totalWeight: 1 }];
  S.requests = [{ _id: 'R1', code: 'FAKE_R1', type: 'void', status: 'pending', orderId: 'O1', _openid: 'o-s', orgUnit: '' },
    { _id: 'R2', code: 'FAKE_R2', type: 'profile', status: 'pending', _openid: 'o-s', orgUnit: '' },
    { _id: 'R3', code: 'FAKE_R3', type: 'void', status: 'approved', orderId: 'O1', _openid: 'o-s', orgUnit: '' },
    { _id: 'R4', code: 'FAKE_R4', type: 'void', status: 'pending', orderId: 'O1', _openid: 'o-s', orgUnit: 'FAKE_电商' }];
  const z1 = await call('o-b', { action: 'resolveBiz', bizType: 'request', bizId: 'R1' });
  okS('丙', z1.ok && z1.data.target && z1.data.target.bizType === 'order' && z1.data.target.bizId === 'O1' && z1.data.pending === true, '★ 784-21 挂单的待审批申请：回 target＝那张单、pending=true');
  const z2 = await call('o-b', { action: 'resolveBiz', bizType: 'request', bizId: 'R2' });
  okS('丙', z2.ok && !z2.data.target && z2.data.pending === true && z2.data.parent === '/pages/approve/index', '784-22 没挂单的：不回 target，父页审批页（按申请 _id 高亮）');
  const z3 = await call('o-b', { action: 'resolveBiz', bizType: 'request', bizId: 'R3' });
  okS('丙', z3.ok && z3.data.pending === false, '784-23 已批的申请：pending=false（前端明说「已不在待审批」，不当成办完）');
  const z4 = await call('o-bx', { action: 'resolveBiz', bizType: 'request', bizId: 'R1' }), z5 = await call('o-bx', { action: 'resolveBiz', bizType: 'request', bizId: 'FAKE_NONE' });
  okS('丙', z4.ok && z4.data.ok === false && z5.ok && z5.data.ok === false && z4.data.reason === z5.data.reason && !z4.data.target, '784-24 非本单位与不存在：同一句（' + (z4.data && z4.data.reason) + '）、不回 target');
  const z6 = await call('o-bx', { action: 'resolveBiz', bizType: 'request', bizId: 'R4' });
  okS('丙', z6.ok && z6.data.ok === true && !z6.data.target, '784-25 本单位申请、挂的单看不了：不回 target（不借申请越权进单）');

  console.log('\n【d784】分节：' + Object.keys(sec).map(k => k + ' ' + (sec[k][0] - sec[k][1]) + '/' + sec[k][0]).join('，'));
  console.log('【d784】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全部通过') + '（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('d784 异常', e); process.exit(2); });
