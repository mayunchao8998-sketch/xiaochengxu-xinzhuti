'use strict'

const yuan = n => Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const wan = yuanVal => (Number(yuanVal) / 10000).toFixed(3)

const SEE_CREDIT = { boss: 1, admin: 1 }
const canSeeCredit = role => !!SEE_CREDIT[role]

function totals(cars) {
  let tons = 0, fen = 0
  const specs = []
  ;(cars || []).forEach(c => (c.rows || []).forEach(r => {
    tons += Number(r.weight) || 0
    fen += Math.round((Number(r.weight) || 0) * (Number(r.quotePrice) || 0) * 100)
    if (r.spec && specs.indexOf(r.spec) < 0) specs.push(r.spec)
  }))
  return { tons, amount: fen / 100, specs }
}

// 2026-10-25 问088补 L413：客户帮提计划，款没到只标「待款到」、不放行提交，也不记应收；款到后标「款已到」放行。
// 字段由服务端草稿给（payState：'wait'｜'paid'，或 paid 布尔）；都没有就不出标、按钮照旧（降级）
function payView(x) {
  if (!x || typeof x !== 'object') return null;
  if (x.payState === 'wait' || x.paid === false) return { tag: '待款到', wait: true };
  if (x.payState === 'paid' || x.paid === true) return { tag: '款已到', wait: false };
  return null;
}
const canSubmit = pay => !(pay && pay.wait);

function build(form, cars, role, credit) {
  const t = totals(cars)
  const f = form || {}
  const name = [String(f.customerName || '').trim(), String(f.projectName || '').trim(), t.specs.join('、')].filter(Boolean).join(' ')
  const price = t.tons > 0 ? t.amount / t.tons : 0
  const card = {
    name: name,
    cells: [
      { k: '吨数（吨）', v: t.tons.toFixed(3) },
      { k: '单价（元/吨）', v: yuan(price) },
      { k: '金额（万元）', v: wan(t.amount) }
    ]
  }
  const pay = payView(f.pay) || (f.pay && f.pay.tag ? f.pay : null)
  if (pay) { card.pay = pay; card.wait = !canSubmit(pay) }
  if (canSeeCredit(role) && credit && Number.isFinite(Number(credit.left))) {
    const left = Number(credit.left)
    card.credit = [
      { k: '可用（万元）', v: wan(left) },
      { k: '本单占用（万元）', v: wan(t.amount) },
      { k: '提交后剩余（万元）', v: wan(left - t.amount) }
    ]
    card.low = left - t.amount < 0
  }
  return card
}

module.exports = { build, totals, canSeeCredit, payView, canSubmit }
