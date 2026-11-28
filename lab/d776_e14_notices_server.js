// d776 · 2026-10-05 乙组 E14 服务端（方案-E10-E13-E14 §三、§七 C-1～C-5）
// ① notify 去重：同人同对象同事件同轮只落一行、只发一次订阅；对象改版（rev）再发一行
// ② 集合没建（C-4）：订阅照发、不落行；qNotices / qNoticeCount 回空，不报错
// ③ 已读 / 环节变化两组互不影响：标已读不动 changed；对象状态变了 changed=true（只说明环节变了，不等于办完）
//    2026-10-05 E14 返修（Codex 协同闭环复核第二节 N02 / 第 5 项）：done 改名 changed；对象不存在与无权一样不出（原 776-8「读不到对象出 null」改为不出）
// ④ 隔离：客户只看本公司行（coKey）；分单位领导只看本单位对象；别人的行标不了已读（10-05 返修 N04：整次拒，回同一句）
// ⑤ 下发不带 openid / to / stateAtSend / coKey / unit / round；未启用账号三个接口一律拒
// ⑥ 闻喜库五处订阅不包 notify（源码静态核）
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
  console.log('\n【d776】E14 通知服务端：去重、集合缺省、已读已办、隔离、下发');
  const api = load(API);
  const T = loadInner();
  const call = (who, ev) => { as(who); return api.main(ev); };
  const INFO = { orderCode: 'P20261005-001', result: '待审批', title: 'FAKE_计划待审批', page: 'pages/planapprove/index' };

  console.log('\n① 去重');
  reset();
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }], INFO);
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }], INFO);
  ok(S.notices.length === 1 && sends().length === 1, '★ 776-1 同人同对象同事件同轮发两次：只落 1 行、只发 1 条订阅（行 ' + S.notices.length + '，订阅 ' + sends().length + '）');
  S.plans[0].rev = 4;
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }], INFO);
  ok(S.notices.length === 2 && sends().length === 2, '776-2 对象改版（rev 3→4）再发：新落 1 行、新发 1 条');
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }, { openid: 'o-a' }], INFO);
  ok(S.notices.length === 3 && sends().length === 3, '776-3 同轮加一个新收件人：只给新人落行发送，旧人不重发');
  const r0 = S.notices[0];
  ok(r0.bizType === 'plan' && r0.bizId === 'P1' && r0.readAt === 0 && r0.stateAtSend && /bizType=plan&bizId=P1/.test(sends()[0].arg.page || ''), '776-4 行记对象、未读、发送时状态；订阅落点带 bizType / bizId');

  console.log('\n② 集合没建（C-4）');
  reset(); S.__missing = ['notices'];
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }], INFO);
  ok(sends().length === 1 && !(S.notices || []).length, '★ 776-5 notices 没建：订阅照发 1 条、不落行、不抛错');
  const q0 = await call('o-b', { action: 'qNotices' }), c0 = await call('o-b', { action: 'qNoticeCount', withTodo: true });
  ok(q0 && q0.ok && q0.data.list.length === 0 && q0.data.cursor === 0 && c0 && c0.ok && c0.data.unread === 0 && c0.data.todo === 0, '776-6 notices 没建：qNotices 回空列表、qNoticeCount 回 0');

  console.log('\n③ 已读 / 已办互不影响');
  reset();
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }], INFO);
  await T.notify({ t: 'plan', id: 'NOPE' }, [{ openid: 'o-b' }], Object.assign({}, INFO, { title: 'FAKE_对象不存在' }));
  let q = await call('o-b', { action: 'qNotices' });
  const findT = (l, t) => (l || []).find(x => x.title === t) || {};
  ok(q.ok && findT(q.data.list, 'FAKE_计划待审批').changed === false && findT(q.data.list, 'FAKE_计划待审批').read === false, '776-7 刚发：未读、环节未变（changed=false）');
  ok(q.ok && q.data.list.length === 1 && !q.data.list.some(x => x.title === 'FAKE_对象不存在'), '★ 776-8 对象不存在：与无权一样不出（不下发 ID、标题）');
  let c = await call('o-b', { action: 'qNoticeCount', withTodo: true });
  ok(c.ok && c.data.unread === 1 && c.data.todo === 1, '776-9 计数：未读 1、待办 1（对象不存在的那条不计）');
  const c1 = await call('o-b', { action: 'qNoticeCount' });
  ok(c1.ok && c1.data.unread === 1 && !('todo' in c1.data), '776-10 角标那一路不带 withTodo 不算待办');
  const id1 = findT(q.data.list, 'FAKE_计划待审批').id;
  const mr = await call('o-b', { action: 'markNoticeRead', ids: [id1] });
  q = await call('o-b', { action: 'qNotices' });
  ok(mr.ok && mr.data.n === 1 && findT(q.data.list, 'FAKE_计划待审批').read === true && findT(q.data.list, 'FAKE_计划待审批').changed === false, '★ 776-11 标已读：read=true，changed 仍 false（两组互不影响）');
  S.plans[0].status = 'approved';
  q = await call('o-b', { action: 'qNotices' });
  ok(findT(q.data.list, 'FAKE_计划待审批').changed === true && findT(q.data.list, 'FAKE_计划待审批').read === true, '776-12 对象状态变了：changed=true（环节已变），read 不变');
  const qu = await call('o-b', { action: 'qNotices', only: 'unread' });
  ok(qu.ok && qu.data.list.length === 0, '776-13 只看未读：标过的那条不再出（对象不存在的那条也不出）');

  console.log('\n④ 隔离');
  reset();
  await T.notify({ t: 'plan', id: 'P1', coKey: 'fake甲' }, [{ openid: 'o-g1' }], INFO);
  await T.notify({ t: 'plan', id: 'P2', coKey: 'fake乙' }, [{ openid: 'o-g1' }], Object.assign({}, INFO, { title: 'FAKE_乙公司的' }));   // 同一人收到过别家公司的行（换公司前）
  q = await call('o-g1', { action: 'qNotices' });
  ok(q.ok && q.data.list.length === 1 && q.data.list[0].bizId === 'P1', '★ 776-14 客户只看本公司（coKey）的行，别家公司的不下发');
  c = await call('o-g1', { action: 'qNoticeCount' });
  ok(c.ok && c.data.unread === 1, '776-15 客户角标只数本公司的');
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-bx' }], INFO);
  await T.notify({ t: 'plan', id: 'P2' }, [{ openid: 'o-bx' }], Object.assign({}, INFO, { title: 'FAKE_本单位' }));
  q = await call('o-bx', { action: 'qNotices' });
  ok(q.ok && q.data.list.length === 1 && q.data.list[0].bizId === 'P2', '★ 776-16 分单位领导只看本单位对象的行');
  const other = S.notices.find(x => x.to === 'o-g1')._id;
  const mx = await call('o-bx', { action: 'markNoticeRead', ids: [other] });
  ok(mx && !mx.ok && mx.msg === '无权限或不存在' && S.notices.find(x => x._id === other).readAt === 0, '★ 776-17 别人的行标不了已读（拒，回「无权限或不存在」，库里仍未读）');

  console.log('\n⑤ 下发字段与未启用账号');
  reset();
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }], INFO);
  q = await call('o-b', { action: 'qNotices' });
  const js = JSON.stringify(q.data);
  const keys = Object.keys((q.data.list || [])[0] || {}).sort().join(',');
  ok(q.ok && !/o-b/.test(js) && keys === 'bizId,bizType,changed,createdAt,id,read,title', '★ 776-18 下发只有 id/bizType/bizId/title/createdAt/read/changed，不带 openid（实得：' + keys + '）');
  const offs = [await call('o-off', { action: 'qNotices' }), await call('o-off', { action: 'qNoticeCount' }), await call('o-off', { action: 'markNoticeRead', ids: ['x'] })];
  ok(offs.every(r => r && !r.ok), '776-19 未启用账号：qNotices / qNoticeCount / markNoticeRead 一律拒');
  const many = await call('o-b', { action: 'markNoticeRead', ids: Array.from({ length: 51 }, (_, i) => 'n' + i) });
  ok(many && !many.ok, '776-20 一次标超过 50 条拒');

  console.log('\n⑥ 闻喜库订阅不包 notify（静态）');
  const src = fs.readFileSync(path.join(ROOT, API), 'utf8');
  const body = name => { const i = src.indexOf('async function ' + name + '('); if (i < 0) return null; const j = src.indexOf('\nasync function ', i + 10); return src.slice(i, j < 0 ? undefined : j); };
  const wx = ['notifyWenxiExported', 'actUploadCustStockWenxi', 'actUploadWenxiBill', 'actApplyRetake'].map(f => [f, body(f)]);
  ok(wx.every(([f, b]) => b && !/await notify\(/.test(b)), '776-21 闻喜库相关四个函数体里没有 notify(：' + wx.map(([f, b]) => f + (b ? (/await notify\(/.test(b) ? '✗' : '✓') : '缺')).join('、'));

  console.log('\n【d776】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全部通过') + '（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('d776 异常', e); process.exit(2); });
