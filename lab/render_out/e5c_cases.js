// E5c 逐帧用例（id = P编号-设计帧序号；同帧多态加字母后缀）。数据来自演练桩 + 真云函数代码（内存库）；模型环节为 FAKE_
const cases = [];
const C = o => cases.push(o);
const noMotion = () => { wx.getSystemInfoSync = () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20, enableReduceMotion: true }); };
// ---- P051 aiask ----
const aiBase = { role: 'boss', page: 'pages/aiask/index', pre: noMotion };
C({ ...aiBase, id: 'P051-1' });
C({ ...aiBase, id: 'P051-2', steps: async i => { i.tapQuick({ currentTarget: { dataset: { k: i.data.welcome[1].key, l: i.data.welcome[1].label } } }); await new Promise(r => setTimeout(r, 600)); i.finishType && i.finishType(true); } });
const draftAns = { ok: true, data: { text: '已按你的话填好一张提货申请草稿，核对后提交。', draft: { rows: [{ spec: 'HRB400E Φ25', weight: 0.98, pieces: 40 }], truckNo: '晋E12345', driver: '张师傅', driverPhone: '13800005521', planDate: '10-06', projectName: 'FAKE_项目', address: 'FAKE_地址', customerName: 'FAKE_客户' } } };
C({ ...aiBase, id: 'P051-3', fake: { ai: { assistant: draftAns } }, steps: async i => { i.run({ question: '帮我做提货申请' }, '帮我做提货申请'); await new Promise(r => setTimeout(r, 400)); i.finishType && i.finishType(true); } });
C({ ...aiBase, id: 'P051-4', fake: { ai: { assistant: draftAns } }, steps: async i => { i.run({ question: '帮我做提货申请' }, '帮我做提货申请'); await new Promise(r => setTimeout(r, 400)); i.finishType && i.finishType(true); const n = i.data.msgs.length - 1; i.setData({ ['msgs[' + n + '].form.okCode']: 'JH-1003-07' }); } });
C({ ...aiBase, id: 'P051-5', fake: { ai: { assistant: { ok: false } } }, steps: async i => { i.run({ question: '今日库存' }, '今日库存'); await new Promise(r => setTimeout(r, 400)); } });
C({ ...aiBase, id: 'P051-6', ov: { usedUp: true, limitMsg: '今天的次数用完了，明天 0 点自动恢复。下面几个常用问题仍然可以点。', msgs: [{ id: 'm1', who: 'me', text: '今日库存' }], quicks: [{ key: 'week', label: '本周经营' }, { key: 'stock', label: '今日库存' }, { key: 'arr', label: '今日到货' }] } });
C({ ...aiBase, id: 'P051-8', ov: { lite: true } });


// ---- 第一批：默认态（真云函数返回），逐页先看数据是否落地 ----
const dflt = (p, role, page, extra) => C({ id: p + '-d', role, page: 'pages/' + page + '/index', ...(extra || {}) });
dflt('P054', 'boss', 'profit'); dflt('P056', 'sales', 'outimport'); dflt('P058', 'sales', 'saleinvoice');
dflt('P059', 'guest', 'market'); dflt('P061', 'boss', 'prices'); dflt('P062', 'boss', 'aistats');
dflt('P063', 'purchase', 'dayin'); dflt('P064', 'purchase', 'invoice'); dflt('P065', 'boss', 'sfc');


// ---- P054 profit ----
const pf = { role: 'boss', page: 'pages/profit/index', wait: 500 };
const pfSteps = async i => { const si = require('../../miniprogram/utils/specs.js').SPEC_NAMES.findIndex(x => /Φ25/.test(x) && /9000/.test(x)) + 1 || 10; i.onSpec({ detail: { value: si } }); i.onPrice({ detail: { value: '3150' } }); i.onTons({ detail: { value: '40' } }); await new Promise(r => setTimeout(r, 300)); };
C({ ...pf, id: 'P054-1', steps: pfSteps });
C({ ...pf, id: 'P054-2', ov: { error: '数据没加载出来：请求超时。下拉重试。', readFailed: true, loading: false } });
C({ ...pf, id: 'P054-3', ov: { hasStock: false, loading: false, error: '' } });
C({ ...pf, id: 'P054-4', steps: pfSteps, ov: { lite: true } });
// ---- P059 market ----
const mk = { role: 'guest', page: 'pages/market/index', query: { spec: 'Φ25×9000' }, pre: async (ids, S) => { S.prices.push({ _id: 'pr0', date: '2026-08-31', spread: 103, items: [12, 14, 16, 18, 20, 22, 25, 28, 32].map(d => ({ diameter: d, category: '螺纹钢', mill: 3150 })) }); } };
C({ ...mk, id: 'P059-1' });
// ---- P063 dayin ----
C({ role: 'purchase', page: 'pages/dayin/index', query: { date: '2026-09-09' }, id: 'P063-1', wait: 500 });

// ======== e5c5 路（P089 P109 P115 P117 P119-123 P125 P128）========
const sleep = ms => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
// ---- P089 欢迎页（帧 A 是代码采用的版本；B/C 是未采用备选）----
C({ id: 'P089-1', role: 'guest', page: 'pages/welcome/index', pre: noMotion, steps: async i => { i.decide(null, Date.now()); }, wait: 200 });
C({ id: 'P089-1a', role: 'guest', page: 'pages/welcome/index', pre: noMotion, ov: { lite: true, msg: '这个微信还没注册过', hint: '正在返回首页，在那儿点「登录 / 注册」', diag: '身份：未注册', decided: true } });
// ---- P119 运维乙档-2 修计划状态 ----
const mkPlan = (id, code, spec, w, extra) => Object.assign({ _id: id, schemeCode: code, status: 'approved', rows: [{ spec, weight: w, pieces: 10 }], totalWeight: w, createTime: new Date(t0 - 86400000), customerName: 'FAKE_客户', byRole: 'sales', projectName: 'FAKE_项目' }, extra || {});
const mkOrd = (id, pid, voided) => ({ _id: id, planId: pid, mode: 'out', code: 'CK-' + id, voided: !!voided, items: [], logs: [], date: '2026-10-04' });
const rpPre = async (ids, S) => {
  S.plans.length = 0;
  S.plans.push(mkPlan('pa', 'P20261004-018', 'Φ16×12000', 32.5, { issuing: true, orderId: 'ordA1', status: 'approved' }));
  S.plans.push(mkPlan('pb', 'P20261003-011', 'Φ20×9000', 18.2, { issuing: true, status: 'approved', lockPlanDate: '2026-10-03' }));
  S.plans.push(mkPlan('pc', 'P20261002-007', 'Φ12×12000', 9.8, { status: 'approved' }));
  S.plans.push(mkPlan('pd', 'P20260930-004', 'Φ25×9000', 41, { status: 'approved', ovHold: true }));
  S.orders.push(mkOrd('ordA1', 'pa'));
};
const rpBase = { role: 'admin', page: 'pages/opsfix/plan', pre: rpPre, wait: 400, cov: { 'components/sheet': { vis: true } } };
const pickBy = code => async i => { const k = i.data.list.findIndex(x => x.code === code); await i.pick({ currentTarget: { dataset: { i: k } } }); await sleep(300); };
C({ ...rpBase, id: 'P119-1' });
C({ ...rpBase, id: 'P119-2', steps: pickBy('P20261004-018') });
C({ ...rpBase, id: 'P119-3', steps: pickBy('P20261003-011') });
C({ ...rpBase, id: 'P119-4', steps: pickBy('P20261002-007') });
C({ ...rpBase, id: 'P119-5', pre: async (ids, S) => { await rpPre(ids, S); S.plans.push(mkPlan('pe', 'P20261001-003', 'Φ16×12000', 22, { issuing: true, status: 'approved' })); S.orders.push(mkOrd('oe1', 'pe'), mkOrd('oe2', 'pe')); }, steps: pickBy('P20261001-003') });
C({ ...rpBase, id: 'P119-6', steps: pickBy('P20260930-004') });
C({ ...rpBase, id: 'P119-7', pre: async (ids, S) => { await rpPre(ids, S); S.plans.push(mkPlan('pf', 'P20261003-012', 'Φ20×9000', 6, { status: 'locked' })); }, steps: async i => { i.setData({ list: i.data.list.concat([{ id: 'pf', code: 'P20261003-012', tag: '已锁', am: false, specs: 'Φ20×9m', w: '6.000', done: false }]) }); await pickBy('P20261003-012')(i); } });
C({ ...rpBase, id: 'P119-8', steps: async i => { await pickBy('P20261004-018')(i); await i.confirm(); await sleep(200); } });
C({ ...rpBase, id: 'P119-9', steps: async i => { await pickBy('P20261004-018')(i); i.onReason({ detail: { value: 'FAKE_原因' } }); await i.confirm(); await sleep(600); } });
// 多车计划（orderIds 非空）：qPlans 摊成按单的卡（_id=orderId），页面拿 _id 当 planId 去 qPlanRepair
C({ ...rpBase, id: 'P119-x1', pre: async (ids, S) => { S.plans.length = 0; S.plans.push(mkPlan('pm', 'P20261004-020', 'Φ16×12000', 40, { issuing: true, orderId: 'ordM1', orderIds: ['ordM1', 'ordM2'], trucks: [{ truckNo: '晋A11111', rows: [{ spec: 'Φ16×12000', weight: 20, pieces: 8 }] }, { truckNo: '晋A22222', rows: [{ spec: 'Φ16×12000', weight: 20, pieces: 8 }] }] })); S.orders.push(mkOrd('ordM1', 'pm'), mkOrd('ordM2', 'pm')); }, steps: async i => { console.log(JSON.stringify(i.data.list)); await i.pick({ currentTarget: { dataset: { i: 0 } } }); await sleep(300); } });

// ---- P120 合并 ----
const mgBase = { role: 'admin', page: 'pages/opsfix/merge', wait: 300 };
const mgPv = { ok: true, data: { from: '太原宏远建材', to: '太原市宏远建材有限公司', orders: ['CK1','CK2','CK3','CK4','CK5','CK6','CK7'].map(x => 'FAKE_' + x), plans: ['FAKE_P1', 'FAKE_P2', 'FAKE_P3'], skipped: [{ kind: 'order', code: 'CK20260928-014', why: '已销售结算' }, { kind: 'plan', code: 'P20261001-003', why: '客户自己提的' }] } };
const mgFill = async (i, f, t) => { i.onFrom({ detail: { value: f } }); i.onTo({ detail: { value: t } }); };
C({ ...mgBase, id: 'P120-1' });
C({ ...mgBase, id: 'P120-2', fake: { api: { qMergeCustName: mgPv } }, steps: async i => { await mgFill(i, '太原宏远建材', '太原市宏远建材有限公司'); i.preview(); await sleep(300); } });
C({ ...mgBase, id: 'P120-3', fake: { api: { qMergeCustName: mgPv } }, steps: async i => { await mgFill(i, '太原宏远建材', '太原市宏远建材有限公司'); i.preview(); await sleep(300); i.onReason({ detail: { value: '名称写错，统一成全称' } }); } });
C({ ...mgBase, id: 'P120-4', steps: async i => { await mgFill(i, '太原宏远建材', '太原宏远建材'); i.preview(); await sleep(300); } });
C({ ...mgBase, id: 'P120-5', steps: async i => { await mgFill(i, '太原宏远建材', '山晋国贸有限公司'); i.preview(); await sleep(300); } });
C({ ...mgBase, id: 'P120-6', fake: { api: { qMergeCustName: mgPv, mergeCustName: { ok: true, data: { from: 'a', to: 'b', orders: 6, plans: 3, skipped: 2, changedMeanwhile: ['CK20261004-021'] } } } }, steps: async i => { await mgFill(i, '太原宏远建材', '太原市宏远建材有限公司'); i.preview(); await sleep(300); i.onReason({ detail: { value: '名称写错，统一成全称' } }); i.confirm(); await sleep(400); } });
// ---- P121 转交 ----
const trPre = async (ids, S) => { S.users.push({ _id: 'u_zs', _openid: 'o-zs', name: 'FAKE_张三', role: 'sales', status: 'retired', orgUnit: '贸易分公司' }, { _id: 'u_ww', _openid: 'o-ww', name: 'FAKE_王五', role: 'sales', status: 'active', orgUnit: '贸易分公司' }, { _id: 'u_ls', _openid: 'o-ls', name: 'FAKE_李四', role: 'sales', status: 'active', orgUnit: '贸易分公司' }, { _id: 'u_zl', _openid: 'o-zl', name: 'FAKE_赵六', role: 'sales', status: 'active', orgUnit: '国贸分公司' }); };
const trBase = { role: 'admin', page: 'pages/opsfix/transfer', pre: trPre, wait: 500 };
const trPv = { ok: true, data: { from: 'u_zs', to: 'u_ls', orders: Array.from({ length: 12 }, (_, k) => 'FAKE_CK' + k), plans: Array.from({ length: 5 }, (_, k) => 'FAKE_P' + k) } };
const idxOf = (arr, uid) => arr.findIndex(x => x.uid === uid);
const trSel = async (i, f, t) => { i.onFrom({ detail: { value: idxOf(i.data.gone, f) } }); i.onTo({ detail: { value: idxOf(i.data.live, t) } }); };
C({ ...trBase, id: 'P121-1' });
C({ ...trBase, id: 'P121-2', fake: { api: { qTransferOwner: trPv } }, steps: async i => { await trSel(i, 'u_zs', 'u_ls'); i.preview(); await sleep(300); } });
C({ ...trBase, id: 'P121-3', fake: { api: { qTransferOwner: trPv } }, steps: async i => { await trSel(i, 'u_zs', 'u_ls'); i.preview(); await sleep(300); i.onReason({ detail: { value: 'FAKE_张三离职，客户交李四' } }); } });
// 帧4：页面的「离职」候选只来自 qGoneSales（不含在职人），真页面无法选到在职的王五；这里用真服务端的原文直接调接口取拒文，再把页面 err 设为该文案
C({ ...trBase, id: 'P121-4', steps: async i => { const api = require('../../miniprogram/utils/api.js'); let m = ''; try { await api.call('qTransferOwner', { from: 'u_ww', to: 'u_ls' }); } catch (e) { m = e.message; } i.setData({ gone: [{ uid: 'u_ww', who: '贸易分公司 · FAKE_王五' }], fi: 0, ti: idxOf(i.data.live, 'u_ls'), err: m }); } });
C({ ...trBase, id: 'P121-5', steps: async i => { await trSel(i, 'u_zs', 'u_zl'); i.preview(); await sleep(300); } });
C({ ...trBase, id: 'P121-6', fake: { api: { qTransferOwner: trPv, transferSalesOwner: { ok: true, data: { from: 'u_zs', to: 'u_ls', orders: 11, plans: 5, changedMeanwhile: ['CK20261004-019'] } } } }, steps: async i => { await trSel(i, 'u_zs', 'u_ls'); i.preview(); await sleep(300); i.onReason({ detail: { value: 'FAKE_原因' } }); i.confirm(); await sleep(400); } });
// ---- P122 我的最近操作 ----
const nowT = Date.now(), ago = h => nowT - h * 3600000;
const rcRows = [
  { action: 'keeperConfirmBill', label: '确认实发', code: 'CK20261004-021', id: 'o1', at: ago(0.5), open: true, undo: 'reviewRetake', undoText: '' },
  { action: 'applyRequest', label: '申请作废', code: 'CK20261004-017', id: 'o2', at: ago(4), state: 'pending', open: true, undo: 'cancelRequest', undoText: '' },
  { action: 'settleSale', label: '销售结算', code: 'CK20261003-009', id: 'o3', at: ago(40), open: true, undo: 'unsettleSale', undoText: '' },
  { action: 'settleItem', label: '采购结算', code: 'CG20261002-004', id: 'o4', at: ago(70), open: true, undo: 'applyRequest:unsettle', undoText: '' },
  { action: 'reviewRequest', label: '批准作废', code: 'CK20261001-012', id: 'o5', at: ago(100), open: false, undo: 'applyRequest:unvoid', undoText: '' },
  { action: 'settleSaleBatch', label: '批量销售结算', code: '', id: '', at: ago(150), open: true, undo: 'unsettleSale', undoText: '' }];
const rcBase = { role: 'admin', page: 'pages/opsfix/recent', wait: 400 };
C({ ...rcBase, id: 'P122-1', fake: { api: { qMyRecentOps: { ok: true, data: rcRows } } } });
C({ ...rcBase, id: 'P122-2', fake: { api: { qMyRecentOps: { ok: true, data: [{ action: 'applyRequest', label: '申请作废', code: 'CK20261001-005', id: 'o6', at: ago(70), state: 'approved', open: true, undo: 'applyRequest:unvoid', undoText: '' }, { action: 'reviewRequest', label: '批准作废', code: 'CK20261001-012', id: 'o5', at: ago(100), open: true, undo: 'applyRequest:unvoid', undoText: '' }] } } } });
C({ ...rcBase, id: 'P122-3', fake: { api: { qMyRecentOps: { ok: true, data: [] } } } });
// ---- P123 手机号 ----
const phRows = [{ id: 'u1', who: '贸易分公司 · FAKE_李四', roleName: '业务经理', state: 'manual' }, { id: 'u2', who: '国贸分公司 · FAKE_赵六', roleName: '库管', state: 'unverified' }, { id: 'u3', who: '贸易分公司 · FAKE_孙七', roleName: '采购', state: 'reverify' }, { id: 'u4', who: '国贸分公司 · FAKE_周八', roleName: '业务经理', state: 'verified' }];
const phBase = { cov: { 'components/sheet': { vis: true } }, role: 'admin', page: 'pages/opsfix/phone', fake: { api: { qPhoneManual: { ok: true, data: phRows } } }, wait: 400 };
C({ ...phBase, id: 'P123-1' });
C({ ...phBase, id: 'P123-2', steps: async i => { i.ask({ currentTarget: { dataset: { i: 0 } } }); } });
C({ ...phBase, id: 'P123-3', steps: async i => { i.ask({ currentTarget: { dataset: { i: 0 } } }); i.confirm(); await sleep(200); } });
// ---- P125 通知角标 ----
C({ id: 'P125-1', role: 'admin', page: 'pages/mine/index', fake: { api: { qNoticeCount: { ok: true, data: { unread: 3 } } } }, wait: 500 });
C({ id: 'P125-2', role: 'admin', page: 'pages/mine/index', fake: { api: { qNoticeCount: { ok: true, data: { unread: 0 } } } }, wait: 500 });
C({ id: 'P125-3', role: 'guest', page: 'pages/myplan/index', fake: { api: { qNoticeCount: { ok: true, data: { unread: 2 } } } }, wait: 600 });

// ---- P109 exportsign：组件内部态用 cov 灌（页面数据够不着）；canvas 描线静态 HTML 画不出 → 该部分真机 ----
const esH = (cells, text, extra) => ({ role: 'purchase', page: 'pages/planexport/index', wait: 200, cov: { 'components/exportsign': Object.assign({ show: true, stamped: true, text: text || '提货申请单已导出', cells: cells || [] }, extra || {}) } });
C({ ...esH([], '提货申请单已导出 · 3 车 · 84.359 吨'), id: 'P109-1' });
C({ ...esH([{ k: '车数', v: '3', u: '车' }, { k: '吨数', v: '84.359', u: '吨' }]), id: 'P109-2' });
C({ ...esH([{ k: '', v: '84.359', u: '吨' }]), id: 'P109-3' });
C({ ...esH([{ k: '车数', v: '128', u: '车' }, { k: '吨数', v: '1,284.359', u: '吨' }]), id: 'P109-4', ov: {} });

// ---- P115 / P117 流水（list）----
const flowPre = async (ids, S) => {
  const base = S.orders[0];
  S.orders.length = 0;
  const mk = (id, code, date, truck, spec, pieces, w, ct) => Object.assign({}, base, { _id: id, code, mode: 'in', date, voided: false, totalPieces: pieces, party: 'FAKE_客户乙', salesManager: 'FAKE_用户', truck, items: [{ spec, grade: 'HRB400E', pieces, weight: w }], totalWeight: w, createTime: ct, logs: [], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', invoiceStatus: 'none' });
  S.orders.push(mk('fa', 'CK20261003-0042', '2026-10-03', '晋A12345', 'Φ16×12000', 12, 32.5, new Date('2026-10-04T06:32:00Z')),
    mk('fb', 'CK20261002-0039', '2026-10-02', '晋B23456', 'Φ20×9000', 8, 18.2, new Date('2026-10-03T09:05:00Z')),
    mk('fc', 'CK20261001-0036', '2026-10-01', '晋C34567', 'Φ25×9000', 6, 11.8, null));
};
const flBase = { role: 'boss', page: 'pages/list/index', pre: flowPre, wait: 600 };
C({ ...flBase, id: 'P115-1' });
C({ id: 'P115-2', role: 'guest', page: 'pages/myplan/index', wait: 600 });
C({ ...flBase, id: 'P117-1' });
C({ ...flBase, id: 'P117-2', steps: async i => { i.pickFlt({ currentTarget: { dataset: { f: 'recent' } } }); await sleep(500); } });

// ---- P128 运维代录选业务经理（plan 页 + sales-pick）----
const spPeople = { ok: true, data: { names: ['FAKE_张建国', 'FAKE_李晓东', 'FAKE_王海涛'], people: [{ uid: 'u1', name: 'FAKE_张建国', unit: '贸易分公司' }, { uid: 'u2', name: 'FAKE_李晓东', unit: '贸易分公司' }, { uid: 'u3', name: 'FAKE_王海涛', unit: '国贸分公司' }] } };
const spBase = { role: 'admin', page: 'pages/plan/index', fake: { api: { qSalesNames: spPeople } }, wait: 600 };
C({ ...spBase, id: 'P128-1', steps: async i => { i.setMode({ currentTarget: { dataset: { m: 'single' } } }); await sleep(200); i.onSalesPick({ detail: { uid: 'u2', name: 'FAKE_李晓东' } }); } });
C({ ...spBase, id: 'P128-2', steps: async i => { i.onSalesPick({ detail: { uid: 'u2', name: 'FAKE_李晓东' } }); }, ov: { summaryShow: true, summary: { owner: 'FAKE_客户', planDate: '2026-10-10', project: '文水县城南片区改造', mgr: { name: 'FAKE_李晓东', ch: 'F' }, trucks: [], cars: 1, total: '20.000' } } });
C({ ...spBase, id: 'P128-3', ov: { summaryShow: true, summary: { owner: 'FAKE_客户', planDate: '2026-10-10', project: '文水县城南片区改造', mgr: { name: '', ch: '' }, trucks: [], cars: 1, total: '20.000' } } });

module.exports = { cases };
