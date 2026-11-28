// d2031 · J08b 发票页「问 AI 差在哪」：只在 warn（存在差异）态出现；岗位 purchase/boss/admin；点了带 skill=reconcile＋byButton=1
// REVERT=state（对平也出）／REVERT=by（不带 byButton）／REVERT=role（放开岗位）：必须红
'use strict';
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload'); const { pageHtml } = require('./e5b_expand');
const REV = process.env.REVERT, origRead = fs.readFileSync;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setImmediate(r));
let editHit = 0, editArmed = false; // 替换须真命中：命中数为 0 则反证无效，记红
const invalid = why => { console.log('  ❌ REVERT=' + REV + ' 替换未命中（' + why + '），反证无效，记红'); process.exit(1); };
const edit = (re, a, b) => { editArmed = true; fs.readFileSync = function (f, ...x) { const s = origRead.call(this, f, ...x); if (!re.test(String(f))) return s; const t = s.replace(a, b); if (t === s) invalid(String(f)); editHit++; return t; }; };
if (REV === 'state') edit(/pages\/invoice\/index\.wxml$/, "checks && verdict === 'warn' && aiAsk", 'checks && aiAsk');
if (REV === 'by') edit(/pages\/invoice\/index\.js$/, '&skill=reconcile&byButton=1', '&skill=reconcile');
if (REV === 'role') edit(/pages\/invoice\/index\.js$/, "['purchase', 'boss', 'admin'].indexOf(require('../../utils/role.js').getRole()) >= 0", 'true');
(async () => {
  console.log('\n【d2031】J08b 发票页按钮');
  const want = { purchase: true, boss: true, admin: true, sales: false, keeper: false, guest: false };
  let url = '';
  for (const r of Object.keys(want)) {
    wx._store.user_role = r;
    const ip = mkPage('pages/invoice/index.js', { me: { _id: 'x', role: r, status: 'active' }, call: async () => ({}), modal() {}, alert() {} });
    ip.onLoad && ip.onLoad({}); await tick();
    ok(ip.data.aiAsk === want[r], '岗位 ' + r + ' 按钮' + (want[r] ? '可见' : '不见') + '（aiAsk=' + ip.data.aiAsk + '）');
    if (r === 'purchase') { wx.navigateTo = o => { url = o.url; }; ip.askAiDiff(); }
  }
  const m = url.match(/^\/pages\/aiask\/index\?q=([^&]*)&skill=(\w+)&byButton=(\w+)$/);
  ok(!!m && decodeURIComponent(m[1]) === '这批发票和结算差在哪' && m[2] === 'reconcile' && m[3] === '1', '点了：aiask，预设问题＋skill=reconcile＋byButton=1（' + url + '）');
  // 渲染：warn 出、ok 不出
  const base = { aiAsk: true, canWrite: true, loading: false, error: '', head: { subject: 'x', period: 'p', invCount: 1, pdfCount: 1, totalInc: '1.00' }, invoices: [], rows: [], showRows: false, noSettleData: false,
    checks: { internalOk: true, noMatch: false, lineVsMeta: '0', metaVsHandover: '0', batchOk: true, diffCount: 0 } };
  const ip0 = mkPage('pages/invoice/index.js', { me: { _id: 'x', role: 'purchase' }, call: async () => ({}), modal() {}, alert() {} });
  const hw = pageHtml('pages/invoice/index', Object.assign({}, ip0.data, base, { verdict: 'warn' })), ho = pageHtml('pages/invoice/index', Object.assign({}, ip0.data, base, { verdict: 'ok' }));
  const hn = pageHtml('pages/invoice/index', Object.assign({}, ip0.data, base, { verdict: 'warn', aiAsk: false }));
  ok(/问 AI 差在哪/.test(hw), '渲染：存在差异（warn）出按钮');
  ok(!/问 AI 差在哪/.test(ho), '渲染：对平（ok）不出按钮');
  ok(!/问 AI 差在哪/.test(hn), '渲染：非对账岗位 warn 也不出');
  if (editArmed && !editHit) invalid('目标文件从未被读取');
  console.log(bad ? 'd2031 ❌ ' + bad + ' 项不过' : 'd2031 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
