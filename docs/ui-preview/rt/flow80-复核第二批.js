// 渲染复核第二批（设计 2026-09-23）：渲的是**现在的真代码**。REAL_ED=1 时 emptydraw 按组件真画。
const clone = o => JSON.parse(JSON.stringify(o));
const D1 = require('./data.js'), D2 = require('./data2.js');
const F64 = require('./flow64-复核-详情页模板.js').x;
const F62 = require('./flow62-复核-我的页整合.js');
const F74 = require('./flow74-定稿3到8.js'), F75 = require('./flow75-定稿9到12.js');
const pa = D1.boss.planapprove.data, p0 = pa.list[0];
const rv = { amt: p0.amt, credit: !!p0.credit, payText: p0.credit ? '先货后款' : '先款后货', deliverText: p0.deliverText, pl: p0.pl };
const P1 = F64['detail#p1'];
const pd = (plan, data, st) => { const f = clone(P1); Object.assign(f.data.plan, plan || {}); Object.assign(f.data, data || {}); if (st) f.data.stRow = st; return f; };
const sr = (label, dot, wait, age, line2) => ({ dot, label, wait: wait || '', age: age || '', late: false, line2: line2 || '' });
const bossOk = pd({ review: rv }, { planPri: { key: 'approve', label: '批准' }, planSub: { key: 'reject', label: '驳回' } });
const bossOk2 = clone(bossOk); bossOk2.scroll = 640;
const bossShort = pd({ review: rv, short: 'Φ20×12 差 3.200 吨' }, { planPri: { key: 'returnShort', label: '退回改吨数' }, planSub: { key: 'reject', label: '驳回' } });
const salesF = pd({}, { planPri: { key: 'confirm', label: '确认报领导' }, planSub: { key: 'rejectCustomer', label: '退回客户' } }, sr('待业务经理确认', 'run', '轮到你了', '已 1 小时', '下一步：业务经理确认报领导'));
const guestF = pd({}, { planSub: { key: 'cancelMine', label: '撤回' } }, sr('待业务经理确认', 'run', '等 业务经理 杨晓锋', '已 1 小时', ''));
const guestRej = pd({ reviewNote: '库存不够：Φ20×12 差 3.200 吨' }, { planPri: { key: 'resubmit', label: '改了重提' } }, sr('已驳回', 'off', '', '', '驳回原因：库存不够：Φ20×12 差 3.200 吨；先提 10 吨，其余下周'));
const paL = clone(pa); paL.list = paL.list.map(p => Object.assign({ canReview: true }, p, { pl: Object.assign({ missShort: '缺报价，算不出毛利' }, p.pl) }));
const paD = clone(paL); paD.list[0].done = '已批准 · 待库管导出';
// 5.4 客户存货未填库区
const J = o => Object.assign({ statusText: '', coLabel: '运城中铁建设有限公司', dirText: '入库', direction: 'in', truck: '晋M·C0916', totalWeight: '32.000', zone: '', waitText: '', nextNode: '', status: '', acts: [] }, o);
const csJobs = [J({ code: 'KC-RK0921-02', statusText: '已完成', status: 'completed', nextNode: '—' }), J({ code: 'KC-RK0920-01', statusText: '已完成', status: 'completed', zone: 'A-02', nextNode: '—' })];
const csList = { nav: '客户存货', back: true, scroll: 0, data: { role: 'keeper', loading: false, jobs: csJobs, balance: [] } };
const csDet = { nav: '单据详情', back: true, scroll: 0, data: { gx: 0, gy: 0, ready: true, error: '', o: null, plan: null, settle: null,
  cs: { direction: 'in', dirText: '入库', w: '32.000', code: 'KC-RK0921-02', company: '运城中铁建设有限公司', date: '2026-09-21', zone: '', status: 'completed', over: '',
    rows: [{ spec: 'Φ12×12', p: 96, w: '30.100', ap: 96, aw: '30.100' }], truck: '晋M·C0916', driver: '李建军' },
  stRow: { dot: 'ok', label: '已完成', wait: '', age: '', late: false, line2: '' }, chain: [], logs: [{ t: '09-21 16:40', by: '库管 李建军', act: '确认入账', note: '' }], logsShown: [{ t: '09-21 16:40', by: '库管 李建军', act: '确认入账', note: '' }], csPri: null, csFix: true } };
const cfg = { title: '渲染复核第二批', intro: '<div class="x-intro"><h1>渲染复核第二批：代码已落地的五处（真代码）</h1><p>C1 计划详情操作区 + 列表卡 + D24 后果条；B4 退回改吨数、改了重提；我的页工牌卡 + 宫格；5.4 未填库区；普查 10 处定稿（含闻喜库空态保持旧样式）。数据是示意。</p></div>', rows: [] };
const add = (key, label, sub, frames) => { cfg[key] = { todo: 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, sub, key, frames.map(([k, , c]) => [k, c])]); };
add('c1', '① C1 领导 · 计划详情（待审批）', '审批要看的 + 盈亏小票 + D24 后果条 + 钉底栏', [['detail', bossOk, '首屏'], ['detail#b2', bossOk2, '下滑（小票 + 后果条）']]);
add('c2', '① C1 业务经理 / 客户 · 计划详情', '', [['detail#s', salesF, '业务经理'], ['detail#g', guestF, '客户']]);
add('c3', '① C1 审批列表卡', '', [['planapprove', { nav: '审批', scroll: 0, data: paL }, '待批'], ['planapprove#d', { nav: '审批', scroll: 0, data: paD }, '刚批完']]);
add('b4', '② B4 库存不够 · 退回改吨数 / 客户改了重提', '弹窗本身工具够不着，文案核代码', [['detail#short', bossShort, '领导 · 库存不够'], ['detail#rej', guestRej, '客户 · 已驳回']]);
const mine = [];
['bossTop', 'keeper', 'purchase', 'sales', 'admin'].forEach(k => mine.push(['mine#' + k, F62['x' + k].mine, k]));
add('m', '③ 我的页 · 工牌卡 + 宫格（各岗位）', '', mine);
add('z', '④ 5.4 客户存货 · 未填库区', '', [['custstock', csList, '列表'], ['detail#cs', csDet, '详情 · 库管可「更多 → 改库区」']]);
const f74 = F74; const k74 = Object.keys(f74).filter(k => /^f\d$/.test(k));
k74.forEach((k, i) => { const row = f74.rows.find(r => r[2] === k); const pg = Object.keys(f74[k]).find(n => n !== 'todo' && !/F$/.test(n)); add('p' + i, '⑤ 普查定稿落地 · ' + row[0].replace(/（定稿：.*）/, ''), '', [[pg, f74[k][pg], '真代码']]); });
const k75 = ['h0', 'h1', 'h3', 'h4'];
k75.forEach((k, i) => { const row = F75.rows.find(r => r[2] === k); const pg = Object.keys(F75[k]).find(n => n !== 'todo' && !/F$/.test(n)); add('q' + i, '⑤ 普查定稿落地 · ' + row[0].replace(/（定稿：.*）/, ''), '', [[pg, F75[k][pg], '真代码']]); });
add('w', '⑤ 闻喜库空态保持旧样式', 'emptydraw legacy', [['wxtask', { nav: '提货任务', scroll: 0, data: { gx: 0, gy: 0, loading: false, error: '', tab: 'todo', list: [], stock: [], cur: null, groups: [] } }, '待上传为空']]);
module.exports = cfg;
