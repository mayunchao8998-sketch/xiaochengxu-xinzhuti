// d283 · 2026-09-24 云会话代码：第 3-4 批 4-7～4-10（D3 客户存货重传、F7 证据版本 / 结束重拍 / 接受缺证，演练断言 4.3 / 4.4）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', SP = 'Φ20×12', TR = '晋测·A0001';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const V1 = { ver: 1, current: true, truck: TR, bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t1'], rows: [{ spec: SP, pieces: 62, weight: 24.8 }], by: '闻喜库', byOpenid: 'o-w', at: new Date() };
function seed(status, x) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper', { name: '李建军' }), U('w', 'wenxi', { name: '闻喜甲' }),
    U('s', 'sales'), U('p', 'purchase'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: status, exported: true, exportTime: new Date(), truck: TR,
    rows: [{ spec: SP, pieces: 64, weight: 25.6 }], actualRows: [{ spec: SP, pieces: 62, weight: 24.8 }], wenxiBills: [Object.assign({}, V1)], logs: [], rev: 3 }, x || {})];
  S.customer_stock_ledger = status === 'completed' ? [{ customerOpenid: 'o-g', companyKey: A, direction: 'in', spec: SP, pieces: 62, weight: 24.8, jobId: 'cs1' }] : [];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
}
const J = () => S.customer_stock_jobs[0];
const UP = x => Object.assign({ action: 'uploadWenxiBill', id: 'cs_cs1', pieces: [{ spec: SP, pieces: 62 }], bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t2'] }, x || {});
const task = async () => { as('o-w'); const r = await api.main({ action: 'qWenxiTasks' }); return ([].concat(r.data || [])).find(t => t && t._id === 'cs_cs1') || null; };

(async () => {
  console.log('\n【d283】F7 / D3 客户存货重传、证据版本、结束重拍');

  console.log('\n一 · 待库管确认：申请 → 按组同意 → 只重拍车尾');
  seed('keeper_confirm');
  as('o-w'); let r = await api.main({ action: 'applyRetake', id: 'cs_cs1', truck: TR, reason: '车尾糊了' });
  ok(r.ok && J().retakes[0].status === 'pending', '闻喜库申请重传（' + (r.msg || 'ok') + '）');
  as('o-w'); r = await api.main({ action: 'applyRetake', id: 'cs_cs1', truck: TR, reason: '再申请' });
  ok(!r.ok, '已有待处理的：不能再提');
  as('o-k'); r = await api.main({ action: 'reviewRetake', id: 'cs_cs1', truck: TR, agree: true, groups: ['tail'] });
  ok(r.ok && J().status === 'wenxi_pending' && J().retakes[0].status === 'agreed' && J().retakes[0].groups.join() === 'tail' && J().retakes[0].by2 === '李建军', '库管只勾车尾同意：回现场核实，记批准人');
  let t = await task();
  ok(t && t.trucks[0].tail.length === 0 && t.trucks[0].head.join() === 'h1' && t.trucks[0].bill.join() === 'b1' && t.trucks[0].retake.status === 'agreed', '任务：车尾不预填（清空），别的三组照旧预填（数据层 F7）');
  as('o-w'); r = await api.main(UP({ tail: ['t1'] }));
  ok(!r.ok && /车尾还没重拍/.test(r.msg || '') && (J().wenxiBills || []).length === 1, '车尾原样交回旧照片：拒「车尾还没重拍」（' + r.msg + '）');
  as('o-w'); r = await api.main(UP({ head: ['h-乱带'], tail: ['t2'] }));
  const v2 = (J().wenxiBills || []).slice(-1)[0] || {};
  ok(r.ok && J().status === 'keeper_confirm' && v2.ver === 2 && /\/t2$/.test(v2.tail.join()) && v2.tail.length === 1 && v2.head.join() === 'h1',   /* 2026-09-25 审核 5f：新拍的照片由 load.js 补成本单路径 wenxi/<单号>/t2，按文件名结尾比 */ '重交：车尾换新，车头按原版补齐（前端乱带的不认）；回待库管确认');
  ok(v2.reason === '车尾糊了' && v2.applyBy === '闻喜甲' && v2.approveBy === '李建军' && (J().wenxiBills || []).filter(b => b.current && !b.superseded).length === 1, '第 2 版带原因、申请人、批准人；历史都在、只 1 版当前有效');
  ok(J().retakes[0].status === 'retaken' && (await task()).trucks[0].retake === null, '重拍翻篇（retaken），任务卡不再挂');

  console.log('\n二 · 已完成：确认后补拍，账不变');
  seed('completed', { ledgered: true, confirmedOnVer: 1 });
  as('o-w'); await api.main({ action: 'applyRetake', id: 'cs_cs1', truck: TR, reason: '单据拍漏一页' });
  as('o-k'); await api.main({ action: 'reviewRetake', id: 'cs_cs1', truck: TR, agree: true, groups: ['bill'] });
  ok(J().status === 'completed' && !(await task()).locked, '已完成的同意补拍：状态不变，任务解锁');
  const led0 = JSON.stringify(S.customer_stock_ledger);
  as('o-w'); r = await api.main(UP({ bill: ['b2'], tail: ['t1'], pieces: [{ spec: SP, pieces: 60 }] }));
  ok(r.ok && r.data.lateFix && J().status === 'completed' && (J().wenxiBills || []).length === 2 && JSON.stringify(S.customer_stock_ledger) === led0 && J().confirmedOnVer === 1, '补拍追加第 2 版，台账不变，确认固定的版本还是 1');
  ok(S.diff_cases.length === 1 && S.diff_cases[0].kind === '补拍件数不同' && S.diff_cases[0].sources.keeper === 62 && S.diff_cases[0].sources.wenxi === 60, '补拍件数和入账不同：另开一件差异事项');
  seed('keeper_export', { exported: false });
  as('o-w'); r = await api.main({ action: 'applyRetake', id: 'cs_cs1', truck: TR, reason: '车尾糊了' });
  ok(!r.ok && r.msg === '无权限或不存在', '还没发给闻喜库的：「无权限或不存在」');

  console.log('\n三 · 结束重拍 → 接受缺证');
  seed('keeper_confirm');
  as('o-k'); r = await api.main({ action: 'endRetake', id: 'cs1', reason: '' });
  ok(!r.ok && !J().gapPending, '结束重拍不写原因：拒');
  as('o-k'); r = await api.main({ action: 'endRetake', id: 'cs1', reason: '车已走，拍不到' });
  ok(r.ok && J().gapPending === true && J().evidenceGap === true && J().status === 'keeper_confirm', '结束重拍：不当场办结，进待接受，永久标「证据未补齐」');
  const fl = ST12.flags('custstock', J()).map(x => x.label).join('、');
  ok(/证据未补齐/.test(fl) && /待接受缺证/.test(fl), '状态小签认得出（' + fl + '）');
  ok(S.diff_cases.length === 1 && S.diff_cases[0].kind === '证据未补齐件数不同', '证据件数（62）和申请（64）不同：另开一件差异事项');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(!r.ok && J().status === 'keeper_confirm', '待接受期间确认：拒（' + r.msg + '）');
  as('o-k'); r = await api.main({ action: 'acceptGap', id: 'cs1', reason: '车已走' });
  ok(!r.ok && J().gapPending === true, '库管自己接受：拒（' + r.msg + '）');
  for (const who of ['o-s', 'o-p', 'o-g', 'o-w', 'o-bE']) { as(who); r = await api.main({ action: 'acceptGap', id: 'cs1', reason: '车已走' }); ok(!r.ok && J().gapPending === true, who + ' 接受：拒（' + r.msg + '）'); }
  as('o-bt'); r = await api.main({ action: 'acceptGap', id: 'cs1', reason: '车已走，按现有证据' });
  ok(r.ok && J().gapPending === false && J().evidenceGap === true && J().gapAccepted.by === '人bt', '公司领导接受：才关，「证据未补齐」仍保留');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1' });
  ok(r.ok && J().status === 'completed' && J().evidenceGap === true, '接受后确认入账照常，标记还在');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  const gj = (r.data && r.data.job) || {};
  ok(r.ok && gj.evidenceGap === true && (gj.photoHistory || []).length === 1 && !/闻喜甲|李建军|by/.test(JSON.stringify(gj.photoHistory)), '客户看：「证据未补齐」照样告诉，历史版只有版次和时间，没有人名');

  // 2026-09-25 审核 5f（隔离）：闻喜库上传的照片必须在「wenxi/<这张单的单号>/」下——别的单、别的目录的文件 ID 拒
  console.log('\n七 · 上传路径核到 wenxi/<单号>/（5f）');
  const P = (code, f) => 'cloud://env-1/wenxi/' + code + '/' + f;
  seed('wenxi_pending');
  as('o-w'); r = await api.main(UP({ _rawFiles: true, bill: [P('KH-T-99', 'b')], stamp: [P('KH-T-01', 's')], head: [P('KH-T-01', 'h')], tail: [P('KH-T-01', 't')] }));
  ok(!r.ok && r.msg === '照片不是这张单的，请在本单重新拍了传' && (J().wenxiBills || []).length === 1 && J().status === 'wenxi_pending', '5f-1 客户存货：夹了一张别的单目录下的照片 → 拒，一版不多');
  as('o-w'); r = await api.main(UP({ _rawFiles: true, bill: ['cloud://env-1/other/b.jpg'], stamp: [P('KH-T-01', 's')], head: [P('KH-T-01', 'h')], tail: [P('KH-T-01', 't')] }));
  ok(!r.ok && r.msg === '照片不是这张单的，请在本单重新拍了传', '5f-2 不在 wenxi/ 目录下的 → 拒');
  as('o-w'); r = await api.main(UP({ _rawFiles: true, bill: [P('KH-T-01', 'b')], stamp: [P('KH-T-01', 's')], head: [P('KH-T-01', 'h')], tail: [P('KH-T-01', 't')] }));
  ok(r.ok && (J().wenxiBills || []).length === 2, '5f-3 都在本单目录下 → 收');
  seed('wenxi_pending');
  S.orders = [{ _id: 'o9', code: 'SJTH-T-9', mode: 'out', date: '2026-09-20', party: A, truck: TR, exported: true, wbRequired: true, voided: false, items: [{ spec: SP, weight: 25.6, pieces: 64, truck: TR }], logs: [], rev: 1, createTime: new Date() }];
  as('o-w'); r = await api.main({ action: 'uploadWenxiBill', _rawFiles: true, id: 'o9', truck: TR, bill: [P('KH-T-01', 'b')], stamp: [P('SJTH-T-9', 's')], head: [P('SJTH-T-9', 'h')], tail: [P('SJTH-T-9', 't')], pieces: [{ spec: SP, pieces: 64 }] });
  ok(!r.ok && r.msg === '照片不是这张单的，请在本单重新拍了传' && !(S.orders[0].wenxiBills || []).length, '★ 5f-4 出库单：把客户存货单目录下的照片挂过来 → 拒');
  as('o-w'); r = await api.main({ action: 'uploadWenxiBill', _rawFiles: true, id: 'o9', truck: TR, bill: [P('SJTH-T-9', 'b')], stamp: [P('SJTH-T-9', 's')], head: [P('SJTH-T-9', 'h')], tail: [P('SJTH-T-9', 't')], pieces: [{ spec: SP, pieces: 64 }] });
  ok(r.ok && (S.orders[0].wenxiBills || []).length === 1, '5f-5 出库单本单目录 → 收（' + (r.msg || 'ok') + '）');

  // 2026-09-25 审核 5f F7：出库单那一侧——按组重拍、版本追加
  console.log('\n八 · 出库单按组重拍、版本追加（审核 5f F7）');
  seed('wenxi_pending');
  S.orders = [{ _id: 'o9', code: 'SJTH-T-9', mode: 'out', date: '2026-09-20', party: A, truck: TR, exported: true, wbRequired: true, voided: false, items: [{ spec: SP, weight: 25.6, pieces: 64, truck: TR }], logs: [], rev: 1, createTime: new Date() }];
  const O = () => S.orders[0];
  const OUP = x => Object.assign({ action: 'uploadWenxiBill', id: 'o9', truck: TR, bill: ['b1'], stamp: ['s1'], head: ['h1'], tail: ['t1'], pieces: [{ spec: SP, pieces: 64 }] }, x || {});
  as('o-w'); r = await api.main(OUP());
  const v1 = JSON.parse(JSON.stringify(O().wenxiBills[0]));
  as('o-k'); r = await api.main({ action: 'returnForMore', docKind: 'order', id: 'o9', truck: TR, type: '照片不清', note: '车尾看不清', groups: ['tail'] });
  const rt = (O().retakes || []).slice(-1)[0] || {};
  ok(r.ok && rt.status === 'agreed' && JSON.stringify(rt.groups) === '["tail"]', 'F7-1 库管退回重拍：只选车尾（groups 记在这一车的重拍上）（' + (r.msg || 'ok') + '）');
  as('o-w'); let tk = ((await api.main({ action: 'qWenxiTasks' })).data || []).find(t => t && t._id === 'o9');
  const tt = tk && tk.trucks[0];
  ok(tt && !tt.tail.length && tt.head.length === 1 && tt.bill.length === 1, 'F7-2 闻喜库任务：车尾不预填，别的组照旧预填');
  as('o-w'); r = await api.main(OUP({ bill: v1.bill, stamp: v1.stamp, head: v1.head, tail: v1.tail }));
  ok(!r.ok && r.msg === '车尾还没重拍' && O().wenxiBills[0].tail[0] === v1.tail[0], '★ F7-3 车尾原样交回旧的：拒「车尾还没重拍」');
  as('o-w'); r = await api.main(OUP({ bill: ['bX'], stamp: ['sX'], head: ['hX'], tail: ['t2'] }));
  const cur = O().wenxiBills[0], hist = O().wenxiBillHist || [];
  ok(r.ok && /t2$/.test(cur.tail[0]) && cur.bill[0] === v1.bill[0] && cur.head[0] === v1.head[0] && cur.stamp[0] === v1.stamp[0], '★ F7-4 只重拍车尾：没选的三组按上一版补齐，前端带的不认（' + (r.msg || 'ok') + '）');
  ok(hist.length === 1 && hist[0].tail[0] === v1.tail[0] && hist[0].ver === 1 && cur.ver === 2 && (O().retakes || []).slice(-1)[0].status === 'retaken', '★ F7-5 版本追加：第 1 版原样进 wenxiBillHist，当前是第 2 版，重拍翻篇');
  O().wbConfirmed = true;
  as('o-w'); r = await api.main({ action: 'applyRetake', id: 'o9', truck: TR, reason: '车头糊了', groups: ['head'] });
  as('o-k'); const r6 = await api.main({ action: 'reviewRetake', id: 'o9', truck: TR, agree: true });
  const rt6 = (O().retakes || []).slice(-1)[0] || {};
  ok(r.ok && r6.ok && rt6.status === 'agreed' && rt6.groups.join() === 'head', 'F7-6 已锁的车闻喜库申请重拍车头：按组记，库管同意没改选就按申请的那组（' + (r.msg || r6.msg || 'ok') + '）');

  O().retakes = []; O().wbConfirmed = true;
  as('o-w'); await api.main({ action: 'applyRetake', id: 'o9', truck: TR, reason: '车头糊了', groups: ['head'] });
  as('o-k'); await api.main({ action: 'reviewRetake', id: 'o9', truck: TR, agree: true, groups: ['head', 'tail'] });
  ok(((O().retakes || []).slice(-1)[0] || {}).groups.join() === 'head,tail', 'F7-7 库管同意时改选了组（车头 + 车尾）：按库管选的记');

  // 2026-09-25 审核 5f F7：导出装订清单、AI 认「证据未补齐」
  console.log('\n九 · 装订清单、AI 认「证据未补齐」（审核 5f F7）');
  { const ex = load('cloudfunctions/export/index.js');
    const base = { mode: 'out', date: '2026-09-20', voided: false, items: [{ spec: SP, weight: 25.6, truck: TR }], wenxiBills: [{ truck: TR, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }] };
    const br = ex._t.binderRows([Object.assign({ _id: 'x1', code: 'SJTH-X-1', evidenceGap: true, gapPending: true }, base), Object.assign({ _id: 'x2', code: 'SJTH-X-2', evidenceGap: true, gapAccepted: { by: '人bt' } }, base), Object.assign({ _id: 'x3', code: 'SJTH-X-3' }, base)], '2026-09', 'out');
    ok(br.rows[0].note === '证据未补齐（待接受缺证）' && br.rows[1].note === '证据未补齐' && br.rows[2].note === '', 'F7-8 装订清单：结束重拍的那张标「证据未补齐」（还没接受的带「待接受缺证」），别的不标');
    const t2 = require('../cloudfunctions/ai/tools2.js');
    const OG = [Object.assign({ _id: 'x1', code: 'SJTH-X-1', wbConfirmed: false, exported: true, evidenceGap: true, gapPending: true }, base)];
    const env = { plans: async () => [], orders: async () => OG, ownOrders: async () => OG, prices: async () => [], config: async () => ({}) };
    const appr = t2.ANSWER.approvals;
    if (appr) {
      let a = await appr({ _id: 'u-k', _openid: 'o-k', role: 'keeper', status: 'active' }, { code: 'SJTH-X-1' }, '2026-09-25', env);
      ok(/证据未补齐/.test(a.text || ''), 'F7-9 AI 按单号查：带「证据未补齐」（' + a.text + '）');
      a = await appr({ _id: 'u-bt', _openid: 'o-bt', role: 'boss', orgUnit: '公司领导', status: 'active' }, {}, '2026-09-25', env);
      ok(/待接受缺证 1 张/.test(a.text || ''), 'F7-10 公司领导问「我该办的」：待接受缺证 1 张（' + a.text + '）');
    } else ok(false, 'F7-9 tools2 没导出 approvals，测不了'); }

  console.log(bad ? '\n❌ d283 有 ' + bad + ' 处不对' : '\n✅ d283 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
