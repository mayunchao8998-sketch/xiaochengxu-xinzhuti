// N13-v4 审批空状态「AI 建议」三张卡的视图数据：服务端 qApproveSug 回的是数字，这里只做排版和动效时序，不再算业务。
// 所有数字来自传入的 data；时序数值照 N13-v4 预览（入场 0.5 秒、卡间隔 0.14 秒，卡内动效在入场落定后 0.45 秒开始，全部 3 秒内收尾）。
const WD = ['周一', '周二', '周三', '周四', '周五'];
const TONE = {
  k1: { tc: '100,128,108', td: '64,88,72' },
  k2: { tc: '88,118,160', td: '62,86,128' },
  k3: { tc: '176,108,84', td: '138,70,52' },
  k4: { tc: '88,118,160', td: '62,86,128' }   // 问845：本周有数卡，色同 k2，key 单独一个免得跟 k2 撞
};
const SEG = ['#6C86C4', '#B0883A', '#8A9199'];
const EASE_OUT = 'cubic-bezier(.16,.84,.3,1)', EASE_POP = 'cubic-bezier(.2,.8,.2,1)';
const r3 = v => Math.round((Number(v) || 0) * 1000) / 1000;
const n0 = v => Math.max(0, Math.floor(Number(v) || 0));
const sec = v => String(Math.round(v * 1000) / 1000);

// 一个数字单元里的每个字符：数字 → 滚轮（k 为落点）；小数点原样
function partsOf(text, mk) {
  const out = []; let di = 0;
  String(text).split('').forEach(ch => {
    if (ch >= '0' && ch <= '9') { out.push(Object.assign({ d: Number(ch) }, mk(Number(ch), di))); di++; }
    else out.push({ s: ch });
  });
  return out;
}
const sty = (k, delay, dur, ease) => '--k:' + k + ';animation-delay:' + delay + ';animation-duration:' + dur + 's;animation-timing-function:' + ease;

// 主数滚动：1.1 秒，逐位错开 0.07 秒（预览 v3）
function bigCell(l, text, u, dBase) {
  return { l: l, text: text, u: u, parts: partsOf(text, (k, i) => ({ sty: sty(k, 'calc(var(--d) + ' + sec(0.3 + i * 0.07) + 's)', 1.1, EASE_OUT) })) };
}
// 逐级滚动：每位按落点步数走（steps）
function stepCell(l, text, u, delayExpr, dur) {
  return { l: l, text: text, u: u, parts: partsOf(text, k => ({ sty: sty(k, delayExpr, dur, 'steps(' + Math.max(1, k) + ',end)') })) };
}

function card1(d, idx) {
  const days = (d.days || []).slice(0, 5).map(n0);
  const mx = Math.max.apply(null, days.concat([0]));
  const pk = mx > 0 ? days.indexOf(mx) : -1;
  const today = Number(d.today);
  return {
    k: 'k1', ft: '已处理记录', act: 'done', btn: '看已处理',
    title: '本周已批 ' + n0(d.approved) + ' 单' + (pk >= 0 ? '，' + WD[pk] + '最多' : ''),
    cells: [bigCell('已批', String(n0(d.approved)), '单'), bigCell('计划吨数', r3(d.tons).toFixed(3), '吨'), bigCell('驳回', String(n0(d.rejected)), '单')],
    days: days.map((c, i) => ({
      w: WD[i], mx: i === pk, td: i === today, i: i, text: String(c),
      h: c ? Math.round(4 + 21 * c / mx) : 2,
      parts: partsOf(String(c), k => ({ sty: sty(k, 'calc(var(--b) + ' + sec(i * 0.12 + 0.05) + 's)', 0.5, 'steps(' + Math.max(1, k) + ',end)') }))
    }))
  };
}
function card2(d) {
  const t = d.types || {}, v = [n0(t.plan), n0(t.out), n0(t.data)], total = v[0] + v[1] + v[2];
  const names = ['计划单', '出库修改', '资料修改'];
  const u = 1.1 / total;
  const top = v.indexOf(Math.max.apply(null, v));
  let cum = 0;
  const cells = [], prop = [];
  v.forEach((c, i) => {
    const at = cum * u, span = c * u;
    const dur = span >= 0.6 ? 0.7 : (span >= 0.2 ? 0.5 : 0.4);
    cells.push(stepCell(names[i], String(c), '单', 'calc(var(--b) + ' + sec(at) + 's)', dur));
    if (c > 0) prop.push({ c: c, bg: SEG[i], sty: 'flex:' + c + ';background:' + SEG[i] + ';--fs:calc(var(--b) + ' + sec(at) + 's);--fd:' + sec(span) + 's' });
    cum += c;
  });
  return { k: 'k2', ft: '已处理记录', act: 'plans', btn: '看计划单', title: '最近批的多是' + names[top], cells: cells, prop: prop };
}
function card3(w) {
  const tons = r3(w.tons).toFixed(3), days = n0(w.days), cars = n0(w.cars);
  const who = String(w.customer || '');
  return {
    k: 'k3', ft: '出库计划', act: 'out', planId: String(w.planId || ''), btn: '看出库',
    title: (who ? who + ' ' : '') + tons + ' 吨' + (days >= 1 ? '批后 ' + days + ' 天没出库' : '批后待出库'),
    cells: [
      { l: '待出库', text: tons, u: '吨', parts: partsOf(tons, k => ({ sty: sty(k, 'calc(var(--b) + .1s)', 0.9, EASE_POP) })) },
      stepCell('已等', String(days), '天', 'calc(var(--b) + .32s)', Math.min(1.2, Math.max(0.4, days * 0.4))),
      cars > 0 ? stepCell('车辆', String(cars), '辆', 'calc(var(--b) + .54s)', 0.7) : { l: '车辆', text: '—', u: '', parts: [{ s: '—' }] }
    ]
  };
}

// 问845：「本周有数」卡，加在原卡之前、原卡照留。数全来自服务端 d.digest（周报 FIFO 同源：出库吨、毛利万元、待办＋异常条数），这里只排版；没有 digest 或 ok 不为真就不出卡
function digestCard(g) {
  if (!g || g.ok !== true) return null;
  const cnt = String(n0(g.todoN) + n0(g.abnormalN));
  return {
    k: 'k4', ft: '周报 先进先出毛利', act: 'report', kind: (g.period && g.period.kind) || 'week', btn: '看经营报告',
    title: String(g.sentence || ''),
    cells: [bigCell('出库', String(g.outTon), '吨'), bigCell('毛利', String(g.grossWan), '万元'), bigCell('待办异常', cnt, '条')],
    b: '1.15', d: '0.7', sd: '1.6', tc: TONE.k4.tc, td: TONE.k4.td
  };
}
function buildDigest(d) { const c = d && digestCard(d.digest); return c ? [c] : []; }

// data: 服务端 qApproveSug 回的数据；返回要渲染的卡（卡 1 必出，卡 2、卡 3 没有数据不出）
function build(d) {
  if (!d || typeof d !== 'object') return [];
  const cs = [];
  cs.push(card1(d));   // 问137：本周一单没批也出卡 1（已批 0 单），空待办下 AI 建议区必定有卡；没数据的是卡 2、卡 3
  if (n0(d.approved) > 0) cs.push(card2(d));
  if (d.wait && typeof d.wait === 'object') cs.push(card3(d.wait));
  return buildDigest(d).concat(cs.map((c, i) => Object.assign(c, TONE[c.k], { b: sec(1.15 + 0.14 * i), d: sec(0.7 + 0.14 * i), sd: sec(1.6 + 0.9 * i) })));
}

module.exports = { build, buildDigest, WD };
