// 问088 L369 假设联动重算：改一个假设（现价），盈亏三格由程序重算并给出变化量。
// 口径同账本 FIFO：两次都走同一个 assistant 的卖还是压（core.sellOrHold 取 FIFO 成本层），这里只做两次结果的差，不另写成本算法。
// 不调模型，不新增调混元的路径。
'use strict';

const yuanFen = n => Math.round(Number(n) * 100);
const fenYuan = f => (f / 100);

// 两次 cases 逐格相减；全部按「分」整数运算，避免浮点尾差
function diffCases(a, b) {
  const A = (a && a.cases) || [], B = (b && b.cases) || [];
  if (A.length !== 3 || B.length !== 3) return null;
  return {
    pnl: B.map((c, i) => fenYuan(yuanFen(c.pnl) - yuanFen(A[i].pnl))),
    interest: B.map((c, i) => fenYuan(yuanFen(c.interest) - yuanFen(A[i].interest)))
  };
}

// 数字格式：元 2 位千分位，变化量带正负号
const fmtYuan = n => Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fmtDelta = n => (Number(n) > 0 ? '+' : Number(n) < 0 ? '−' : '') + fmtYuan(Math.abs(Number(n)));

// asst：assistant 模块；args：{ spec, tons, quote（原价）, quoteNew（新价）, freight }
async function sellRecalc(asst, me, env, today, args) {
  const a = args || {};
  const q0 = Number(a.quote), q1 = Number(a.quoteNew);
  if (!(q0 > 0) || !(q1 > 0)) return { ok: false, text: '请先给出两个现价。' };
  const base = { spec: a.spec, tons: a.tons, freight: a.freight };
  const r0 = await asst.answer(me, 'sellHold', Object.assign({}, base, { quote: q0 }), today, env);
  const r1 = await asst.answer(me, 'sellHold', Object.assign({}, base, { quote: q1 }), today, env);
  const s0 = r0 && r0.sellhold, s1 = r1 && r1.sellhold;
  if (!s0 || !s1 || s0.status !== 'ok' || s1.status !== 'ok') return { ok: false, text: (r1 && r1.text) || '暂不可算', sellhold: s1 || s0 || null };
  const d = diffCases(s0, s1);
  if (!d) return { ok: false, text: '暂不可算' };
  return { ok: true, sellhold: s1, delta: { pnl: d.pnl.map(fmtDelta), interest: d.interest.map(fmtDelta) }, quote: q1 };
}

module.exports = { sellRecalc, diffCases, fmtDelta, fmtYuan };
