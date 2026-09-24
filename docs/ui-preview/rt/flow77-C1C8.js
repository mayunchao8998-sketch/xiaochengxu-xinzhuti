// C1 计划审批进详情 / C8 库管退回补充与标异常：当前 ｜ 定稿（设计 2026-09-23）。依赖镜像 detailC1、detailC8、planapproveC1。
const D1 = require('./data.js');
const F64 = require('./flow64-复核-详情页模板.js').x;
const clone = o => JSON.parse(JSON.stringify(o));
const pa = D1.boss.planapprove.data;
const p0 = pa.list[0];
const H = 3600000;
const stRow = (label, dot, wait, age, line2) => ({ dot, label, wait: wait || '', age: age || '', late: false, line2: line2 || '' });

// ── C1 计划详情 ──
const P1 = F64['detail#p1'];
const rv = { amt: p0.amt, credit: !!p0.credit, payText: p0.credit ? '先货后款' : '先款后货', deliverText: p0.deliverText, pl: p0.pl };
const pBoss = x => { const f = clone(P1); Object.assign(f.data.plan, { review: rv }, x.plan || {}); Object.assign(f.data, x.data || {}); return f; };
const bossOk = pBoss({ data: { stPri: { label: '批准' }, planSub: { label: '驳回' } } });
const bossShort = pBoss({ plan: { short: 'Φ20×12 差 3.200 吨' }, data: { stPri: { label: '退回改吨数' }, planSub: { label: '驳回' } } });
const bossOk2 = clone(bossOk); bossOk2.scroll = 700;
const salesF = (() => { const f = clone(P1); f.data.stRow = stRow('待业务经理确认', 'run', '轮到你了', '已 1 小时', '下一步：业务经理确认报领导'); f.data.chain = f.data.chain.map((c, i) => ({ k: c.k, s: i < 1 ? 'done' : (i === 1 ? 'now' : '') })); f.data.stPri = { label: '确认报领导' }; f.data.planSub = { label: '退回客户' }; return f; })();
const guestF = (() => { const f = clone(salesF); f.data.stRow = stRow('待业务经理确认', 'run', '等 业务经理 杨晓锋', '已 1 小时', ''); f.data.stPri = null; f.data.planSub = { label: '撤回' }; return f; })();
const salesCur = (() => { const f = clone(salesF); f.data.stPri = null; f.data.planSub = null; return f; })();

// ── C1 列表卡 ──
const listCur = { nav: '审批', scroll: 0, data: pa };
const paDone = clone(pa); paDone.list[0].done = '已批准 · 待库管导出';
const listF = { nav: '审批', scroll: 0, data: pa };
const listDone = { nav: '审批', scroll: 0, data: paDone };

// ── C8 出库单 · 库管确认 ──
const K = F64['detail#k1b'];
const kc = x => { const f = clone(K); f.scroll = 0; Object.assign(f.data, x); return f; };
const curMore = kc({ moreOpen: true, moreKey: '', moreList: [{ key: 'note', label: '生成送货单', note: '存到相册，发给司机或客户' }, { key: 'seal', label: '封账关闭', note: '这一笔永远走不完时，让它从所有人的待办里消失；账上的数一个不动' }] });
const L = [{ key: 'note', label: '生成送货单', note: '' }, { key: 'back', label: '退回补充', note: '' }, { key: 'exc', label: '标为异常', note: '', red: true }, { key: 'seal', label: '封账关闭', note: '' }];
const TYPES = on => ['资料缺失', '件数差异', '重量异常', '车辆不匹配', '照片不清'].map((t, i) => ({ k: 'k' + i, t, on: i === on }));
const fMore = kc({ moreOpen: true, moreKey: '', moreList: L });
const fBack = kc({ moreOpen: true, moreKey: 'back', moreTo: 'site', moreList: L, moreTypes: TYPES(4), moreWhy: '出库单照片糊了，重量那一栏看不清' });
const fExc = kc({ moreOpen: true, moreKey: 'exc', moreList: L, moreTypes: TYPES(1), moreWhy: 'Φ20 实点 62 件，计划 64 件' });
const fExcSt = kc({ o: Object.assign({}, K.data.o, { exc: { type: '件数差异', note: 'Φ20 实点 62 件，计划 64 件', by: '库管 李建军', t: '09-23 15:40' } }),
  stRow: stRow('异常', 'bad', '轮到你了', '已 2 小时', '下一步：库管处理异常'), stPri: { label: '解除异常' }, moreBtn: '更多 ···' });

module.exports = {
  title: 'C1 / C8',
  intro: '<div class="x-intro"><h1>C1 计划审批进详情 ｜ C8 库管退回补充 / 标异常：当前 ｜ 定稿</h1><p>按 Codex 方案四.2「一笔业务只有一个主上下文」、六「统一业务详情页」、八「库管：标记异常或退回补充」。数据是示意。</p></div>',
  rows: [
    ['C1-1 领导 · 计划详情（待审批）', '当前：详情只读，要回审批列表批 ｜ 定稿：审批要看的挪进详情，底栏驳回 / 批准', 'a', [['detail#p1', '当前'], ['detailC1#b', '定稿 · 首屏'], ['detailC1#b2', '定稿 · 下滑（盈亏小票）']]],
    ['C1-2 领导 · 库存不够（B4）', '主按钮变「退回改吨数」，原因自动带差额', 'b', [['detailC1#s', '定稿']]],
    ['C1-3 审批列表卡', '当前：整张审批单铺在列表里 ｜ 定稿：摘要 + 毛利一行 + 批准；批完卡留在原位显示新状态和「看这一单」', 'c', [['planapprove', '当前'], ['planapproveC1', '定稿'], ['planapproveC1#d', '定稿 · 刚批完']]],
    ['C1-4 业务经理 / 客户 · 计划详情（待业务经理确认）', '同一页，按角色给当前节点的动作', 'd', [['detail#c', '当前'], ['detailC1#sa', '定稿 · 业务经理'], ['detailC1#g', '定稿 · 客户']]],
    ['C8-1 库管 · 出库单待库管确认 · 更多', '当前：没有退回 / 异常 ｜ 定稿：更多里加「退回补充」「标为异常」', 'e', [['detail', '当前'], ['detailC8', '定稿']]],
    ['C8-2 退回补充 / 标为异常（就地展开，原因必填）', '', 'f', [['detailC8#b', '退回补充'], ['detailC8#x', '标为异常']]],
    ['C8-3 异常成了真状态', '红点「异常」、原因横幅、库管主按钮「解除异常」', 'g', [['detailC8#s', '定稿']]],
  ],
  a: { todo: 0, 'detail#p1': F64['detail#p1'], 'detailC1#b': bossOk, 'detailC1#b2': bossOk2 },
  b: { todo: 0, 'detailC1#s': bossShort },
  c: { todo: 0, planapprove: listCur, planapproveC1: listF, 'planapproveC1#d': listDone },
  d: { todo: 0, 'detail#c': salesCur, 'detailC1#sa': salesF, 'detailC1#g': guestF },
  e: { todo: 0, detail: curMore, detailC8: fMore },
  f: { todo: 0, 'detailC8#b': fBack, 'detailC8#x': fExc },
  g: { todo: 0, 'detailC8#s': fExcSt },
};
