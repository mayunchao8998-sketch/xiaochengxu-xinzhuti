// 问088 L310 拒绝后继续：被拒后给出路胶囊；连续被拒 3 次转人处理（统计取自当天留痕，不开新集合）。
const N = 3;
const ALTS = [{ t: '通知业务经理', q: '通知业务经理处理这个' }, { t: '生成改单申请', q: '帮我生成改单申请' }, { t: '你能看到什么', q: '你能看到什么' }];
const GUEST_ALTS = [{ t: '转业务经理', q: '请业务经理跟我联系' }, { t: '你能看到什么', q: '你能看到什么' }];
function alts(role) { return (role === 'guest' ? GUEST_ALTS : ALTS).map(a => Object.assign({}, a)); }
// logs：当天最近的留痕（新→旧），不含当前这一条；返回含当前这次在内的连续、累计被拒次数
function counts(logs) {
  let streak = 1, total = 1, run = true;
  (logs || []).forEach(l => {
    if (!l || l.pending) return;
    const d = l.deny === true || l.refused === true;
    if (d) total++;
    if (run) { if (d) streak++; else run = false; }
  });
  return { streak, total };
}
function view(role, cnt) {
  if (cnt.streak < N) return { text: '这个动作不能做，换这个办法：', alts: alts(role) };
  if (role === 'guest') return { text: '这个动作不能做。已转交业务经理处理。', alts: [{ t: '转业务经理', q: '请业务经理跟我联系' }], deny: { streak: cnt.streak, total: cnt.total, to: '业务经理' } };
  return { text: '这个动作不能做。已转交运维处理。', alts: [{ t: '转运维', q: '请运维处理这个' }], deny: { streak: cnt.streak, total: cnt.total, to: '运维' } };
}
// 问句是在叫 AI 去改状态／删单／批准这类动作（不是在问）
const ACT = /(?:改成|改为|改到|设为|设成|标记为|标为|变成)\s*(?:已|未|待)?(?:出库|发货|入库|到货|完成|结算|开票|付款|审批|通过|批准|作废|取消|关闭|在库)|(?:删掉|删除|撤销|作废|批准|审批通过|取消)\s*(?:这|该|我的|那)?\s*(?:张|个|条)?\s*[^，。？?！!\n]{0,6}(?:单|计划|订单|申请|客户|记录)|直接(?:出库|发货)|帮我(?:出库|发货)/;
const ASKING = /吗|嘛|多少|哪|什么|怎么|如何|为什么|是否|能不能|可不可以|[？?]/;
const isAct = q => ACT.test(String(q || '')) && !ASKING.test(String(q || ''));
module.exports = { isAct, alts, counts, view, N };
