'use strict'
// 2026-10-23 问088 L425 客户档案上下文：问 AI 时自动带上该客户档案，出「已带上 某某钢构 档案」胶囊；点胶囊弹档案抽屉，可编辑、可清除。
// 档案读写走 api custProfile（按人隔离）；本文件只放整形，不碰网络。

const t3 = n => Number(n).toFixed(3)
const y2 = n => Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

// 服务端回的档案 -> 抽屉展示：三格（标签在上、数字在下，单位写进标签）、规格胶囊、付款
function view(p) {
  if (!p || typeof p !== 'object') return null
  const has = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v))
  return {
    name: String(p.name || ''),
    specs: (Array.isArray(p.specs) ? p.specs : []).map(String).slice(0, 6),
    cells: [
      { k: 'qty', l: '常提量（吨）', v: has(p.usualQty) ? t3(p.usualQty) : '—' },
      { k: 'price', l: '上次价（元/吨）', v: has(p.lastPrice) ? y2(p.lastPrice) : '—' },
      { k: 'iv', l: '提货间隔（天）', v: has(p.interval) ? String(Math.floor(Number(p.interval))) : '—' }
    ],
    pay: String(p.pay || '先款后货'),
    form: {
      specs: (Array.isArray(p.specs) ? p.specs : []).join('、'),
      usualQty: has(p.usualQty) ? String(p.usualQty) : '',
      lastPrice: has(p.lastPrice) ? String(p.lastPrice) : '',
      interval: has(p.interval) ? String(p.interval) : ''
    }
  }
}

// 抽屉里编辑后的输入 -> 提交给服务端的 profile；规格用顿号、逗号、空格分
function parse(name, f) {
  f = f || {}
  const specs = String(f.specs || '').split(/[、,，;；\s]+/).map(s => s.trim()).filter(Boolean)
  const num = s => (String(s == null ? '' : s).trim() === '' ? null : Number(s))
  return { name: String(name || ''), specs: specs, usualQty: num(f.usualQty), lastPrice: num(f.lastPrice), interval: num(f.interval) }
}

// 回答里带来的名单 -> 胶囊（去重、最多 2 个、只收字符串）
function capsules(cp) {
  const out = []
  ;(Array.isArray(cp) ? cp : []).forEach(n => { if (typeof n === 'string' && n.trim() && out.indexOf(n.trim().slice(0, 30)) < 0 && out.length < 2) out.push(n.trim().slice(0, 30)) })
  return out
}

module.exports = { view, parse, capsules }
