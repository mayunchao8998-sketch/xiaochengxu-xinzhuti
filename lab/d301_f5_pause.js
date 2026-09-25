// d301 · 2026-09-25 云会话代码：审核 5i F5 暂停 P-1～P-4（规格-F5F6 §四之一「申请暂停：库管同意以后现场怎么停」）
// 设计的演练草稿还没出，按规格「演练待补」那一段逐条写；草稿出了再对齐
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', SP = 'Φ20×12';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const job = (id, status, x) => Object.assign({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: status, exported: true,
  truck: '晋测·A000' + id.slice(-1), rows: [{ spec: SP, pieces: 30, weight: 12 }], notices: [{ ver: 1, status: 'active' }], wenxiBills: [], logs: [], rev: 1 }, x || {});
function seed(jobs) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = jobs;
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 200, weight: 80 }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
const J = id => S.customer_stock_jobs.find(j => j._id === id);
const call = async (who, ev) => { as(who); return api.main(ev); };
const acts = async (who, id) => { const r = await call(who, { action: 'qCustStockDoc', id: id }); return (r.ok && r.data.job.acts) || []; };
const task = async id => { as('o-w'); return ((await api.main({ action: 'qWenxiTasks' })).data || []).find(t => t && t._id === 'cs_' + id) || null; };
const avail = async () => { as('o-g'); const b = ((await api.main({ action: 'custStockList' })).data || {}).balance || {}; return b[SP] ? b[SP].avail : NaN; };
const V1 = { ver: 1, current: true, truck: '晋测·A0001', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], rows: [{ spec: SP, pieces: 20, weight: 8 }], by: '闻喜库', at: new Date() };
const UP = (id, x) => Object.assign({ action: 'uploadWenxiBill', id: 'cs_' + id, pieces: [{ spec: SP, pieces: 30 }], bill: ['b2'], stamp: ['s2'], head: ['h2'], tail: ['t2'] }, x || {});
// 走到「库管同意暂停」：客户申请暂停（现场已开始：有一版照片）→ 库管同意
async function agreed(id) {
  await call('o-g', { action: 'requestCustPause', id: id, reason: '工地停电' });
  return call('o-k', { action: 'reviewCustChange', id: id, pass: true });
}
const PAUSE = (id, x) => Object.assign({ action: 'pauseOnSite', id: id, how: '电话', who: '闻喜库 · 赵刚', seenRev: J(id).rev }, x || {});

(async () => {
  console.log('\n【d301】F5 申请暂停：库管同意以后现场怎么停');

  console.log('\n一 · 同意暂停、还没点现场已暂停（P-1 之前）');
  seed([job('c1', 'wenxi_pending', { wenxiBills: [Object.assign({}, V1)] }), job('c2', 'wenxi_pending')]);
  let r = await agreed('c1');
  let t = await task('c1');
  ok(r.ok && J('c1').pauseAgreed && t && !t.stopped && !t.lockText, 'P-0 同意暂停后没点现场已暂停：闻喜库任务不锁（联系不上现场不假定已停）');
  ok(ST12.flags('custstock', J('c1'), { role: 'keeper' }).some(f => f.label === '已暂停') && (await acts('o-k', 'c1')).indexOf('pauseOnSite') >= 0, 'P-0b 挂「已暂停」小签；库管能点「现场已暂停」');
  r = await call('o-g', { action: 'requestCustPause', id: 'c1', reason: '再停' });
  ok(!r.ok, 'P-0c 暂停在办：客户不能再申请暂停（' + r.msg + '）');

  console.log('\n二 · 现场已暂停（P-1）');
  r = await call('o-k', PAUSE('c1', { how: '' }));
  ok(!r.ok && !J('c1').paused, 'P-1a 不选通知方式：拒');
  r = await call('o-k', PAUSE('c1', { who: '' }));
  ok(!r.ok && !J('c1').paused, 'P-1b 不写通知了谁：拒');
  r = await call('o-k', PAUSE('c1', { seenRev: undefined }));
  ok(!r.ok && r.msg === '请更新小程序后再试', 'P-1c 不带所见版本：拒「请更新」');
  r = await call('o-w', PAUSE('c1'));
  ok(!r.ok && !J('c1').paused, 'P-1d 闻喜库调：拒');
  r = await call('o-g', PAUSE('c1'));
  ok(!r.ok && !J('c1').paused, 'P-1e 客户调：拒');
  const av0 = await avail();
  r = await call('o-k', PAUSE('c1'));
  t = await task('c1');
  ok(r.ok && J('c1').paused && J('c1').paused.how === '电话' && t.stopped === true && t.lockText === '本车已暂停，等库管通知', '★ P-1f 现场已暂停：记怎么通知、通知了谁；闻喜库这一车锁定，服务端下发「本车已暂停，等库管通知」');
  ok(!(await task('c2')).stopped, 'P-1g 别的车不受影响');
  r = await call('o-w', UP('c1'));
  ok(!r.ok && r.msg === '本车已暂停，等库管通知' && J('c1').wenxiBills.length === 1, '★ P-1h 锁定后闻喜库上传被挡');
  ok((await avail()) === av0, 'P-1i 暂停不动余额（可用 ' + av0 + '）');
  ok((await acts('o-k', 'c1')).filter(a => ['resumeOnSite', 'pauseRevise', 'pauseCancel'].indexOf(a) >= 0).length === 3, 'P-1j 暂停后库管有三个处理决定');
  as('o-k'); let m = ((await api.main({ action: 'qTodo' })).data || {}).mine || [];
  ok(m.some(x => x.label === '暂停待处理' && x.n === 1), 'P-3 库管「我的」待办：暂停待处理');

  console.log('\n三 · 客户看（不给内部原因）');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'c1' });
  const gj = JSON.stringify(r.data || {});
  ok(r.ok && !/赵刚|pauseAgreed|"paused"|工地停电/.test(gj) && (r.data.job.st.flags || []).indexOf('已暂停') >= 0, 'P-客 客户看：带「已暂停」，没有谁、怎么通知、原因');

  console.log('\n四 · 恢复执行（P-2）');
  r = await call('o-k', { action: 'resumeOnSite', id: 'c1', how: '电话', who: '闻喜库 · 赵刚', reason: '', seenRev: J('c1').rev });
  ok(!r.ok && J('c1').paused, 'P-2a 不写原因：拒');
  r = await call('o-k', { action: 'resumeOnSite', id: 'c1', how: '电话', who: '闻喜库 · 赵刚', reason: '工地来电了', seenRev: J('c1').rev });
  t = await task('c1');
  ok(r.ok && !J('c1').pauseAgreed && !J('c1').paused && (J('c1').pauseHist || []).length === 1 && !t.stopped, '★ P-2b 恢复执行：标记去掉、解锁，记一条');
  r = await call('o-w', UP('c1'));
  ok(r.ok && J('c1').wenxiBills.length === 2, 'P-2c 恢复后闻喜库能传（' + (r.msg || 'ok') + '）');

  console.log('\n五 · 按现场已完成的改（P-2）');
  seed([job('c1', 'wenxi_pending', { wenxiBills: [Object.assign({}, V1)] })]);
  await agreed('c1'); await call('o-k', PAUSE('c1'));
  r = await call('o-k', { action: 'pauseRevise', id: 'c1', rows: [{ spec: SP, pieces: 40, weight: 16 }], reason: '只装了一部分', seenRev: J('c1').rev });
  ok(!r.ok && J('c1').rows[0].pieces === 30, 'P-2d 改得比原单多：拒（' + r.msg + '）');
  r = await call('o-k', { action: 'pauseRevise', id: 'c1', rows: [{ spec: SP, pieces: 20, weight: 8 }], reason: '只装了 20 件', seenRev: J('c1').rev });
  const n1 = (J('c1').notices || [])[0] || {};
  ok(r.ok && J('c1').rows[0].pieces === 20 && J('c1').wenxiBills.length === 1 && J('c1').wenxiBills[0].bill[0] === 'b' && n1.status === 'void' && n1.stopHow === '已暂停' && J('c1').status === 'wenxi_pending' && !J('c1').paused,
    '★ P-2e 按现场已完成的改：这一车改成 20 件，原版照片不覆盖，当前版直接视同现场已停用（不再点一次）');
  ok((await acts('o-k', 'c1')).indexOf('exportNoticeV2') >= 0, 'P-2f 接着走 F6 导出新版（只含已完成部分）');
  t = await task('c1');
  ok(t && t.stopped === true && t.lockText === '本车已停用，等库管新通知单', 'P-2g 新版转来之前闻喜库这一车还是停用');
  seed([job('c1', 'keeper_confirm', { wenxiBills: [Object.assign({}, V1)] })]);
  await agreed('c1'); await call('o-k', PAUSE('c1'));
  r = await call('o-k', { action: 'pauseRevise', id: 'c1', rows: [{ spec: SP, pieces: 20, weight: 8 }], reason: '只装了 20 件', seenRev: J('c1').rev });
  ok(r.ok && J('c1').status === 'wenxi_pending', 'P-2h 待库管确认那一步暂停再按已完成改：回到现场核实，闻喜库按新版补齐凭证');

  console.log('\n六 · 整车取消（P-2）');
  seed([job('c1', 'wenxi_pending', { wenxiBills: [Object.assign({}, V1)] })]);
  await agreed('c1'); await call('o-k', PAUSE('c1'));
  const av1 = await avail();
  r = await call('o-k', { action: 'pauseCancel', id: 'c1', reason: '工地不要了', seenRev: J('c1').rev });
  ok(r.ok && J('c1').status === 'canceled' && J('c1').wenxiBills.length === 1 && J('c1').cancelAgreed === true && (await avail()) === av1 + 12, '★ P-2i 整车取消：canceled，已传照片留存，占用释放（' + av1 + ' → ' + (await avail()) + '）');
  seed([job('c1', 'wenxi_pending', { wenxiBills: [Object.assign({}, V1)] })]);
  await agreed('c1');
  r = await call('o-k', { action: 'pauseCancel', id: 'c1', reason: '工地不要了', seenRev: J('c1').rev });
  ok(!r.ok && J('c1').status === 'wenxi_pending', 'P-2j 还没点现场已暂停就出处理决定：拒');

  console.log('\n七 · 页面（P-4）');
  const PJ = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8'), PW = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8');
  ok(/has\('pauseOnSite'\)\) pri = \{ action: 'pauseOnSite', label: '现场已暂停' \}/.test(PJ) && /has\('resumeOnSite'\)\) pri = \{ action: 'resumeOnSite', label: '恢复执行' \}/.test(PJ)
    && /key: 'pzrev', t: '按现场已完成的改'/.test(PJ) && /key: 'pzcancel', t: '整车取消'/.test(PJ) && /wx:if="\{\{cs\.pz\}\}"/.test(PW), 'P-4 库管侧：横幅、主按钮「现场已暂停」→「恢复执行」，更多里「按现场已完成的改」「整车取消」');
  const PT = require('../miniprogram/utils/permtable.js'), PT2 = require('../cloudfunctions/api/permtable.js');
  ok(JSON.stringify(PT.ROWS || PT.rows || Object.keys(PT)) === JSON.stringify(PT2.ROWS || PT2.rows || Object.keys(PT2)) && fs.readFileSync(path.join(__dirname, '../miniprogram/utils/permtable.js'), 'utf8') === fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/permtable.js'), 'utf8'), 'P-表 权限表前后端一份');

  console.log(bad ? '\n❌ d301 有 ' + bad + ' 处不对' : '\n✅ d301 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
