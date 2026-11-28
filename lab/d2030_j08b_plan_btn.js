// d2030 · J08b 提计划页入口卡「问 AI 整理成草稿」：岗位显隐（sales/guest/admin 可见，其他不见）＋ 跳转参数（问题＋skill=planDraft，不带 byButton）
// REVERT=role（放开所有岗位）／REVERT=skill（跳转不带 skill）／REVERT=wxml（入口卡里没有按钮）：必须红
'use strict';
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram'), REV = process.env.REVERT;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setImmediate(r));
const origRead = fs.readFileSync;
if (REV === 'role') fs.readFileSync = function (f, ...a) { const s = origRead.call(this, f, ...a); return /pages\/plan\/index\.js$/.test(String(f)) ? s.replace("['sales', 'guest', 'admin'].indexOf(getRole()) >= 0", 'true') : s; };
if (REV === 'skill') fs.readFileSync = function (f, ...a) { const s = origRead.call(this, f, ...a); return /pages\/plan\/index\.js$/.test(String(f)) ? s.replace('&skill=planDraft', '') : s; };
(async () => {
  console.log('\n【d2030】J08b 提计划页按钮');
  const want = { sales: true, guest: true, admin: true, boss: false, purchase: false, keeper: false, wenxi: false };
  for (const r of Object.keys(want)) {
    wx._store.user_role = r;
    const pp = mkPage('pages/plan/index.js', { me: { _id: 'x', role: r, status: 'active' }, call: async () => ({}), modal() {}, alert() {} });
    try { pp.onLoad && pp.onLoad({}); await pp.onShow(); } catch (e) {}
    await tick();
    ok(pp.data.aiDraftBtn === want[r], '岗位 ' + r + ' 按钮' + (want[r] ? '可见' : '不见') + '（aiDraftBtn=' + pp.data.aiDraftBtn + '）');
    if (r === 'sales') {
      let url = '';
      wx.navigateTo = o => { url = o.url; };
      pp.askAiDraft();
      const m = url.match(/^\/pages\/aiask\/index\?q=([^&]*)(?:&skill=(\w+))?(?:&byButton=(\w+))?$/);
      ok(!!m && decodeURIComponent(m[1]) === '帮我把这次提货整理成一份计划草稿' && m[2] === 'planDraft' && !m[3], '跳转：aiask，预设问题＋skill=planDraft（' + url + '）');
    }
  }
  let w = origRead.call(fs, path.join(MP, 'pages/plan/index.wxml'), 'utf8');
  if (REV === 'wxml') w = w.replace('wx:if="{{aiDraftBtn}}"', 'wx:if="{{false}}"').replace('问 AI 整理成草稿', '');
  const i = w.indexOf('class="entrow'), j = w.indexOf('class="aibtn', i);
  ok(i > 0 && j > i && j - i < 700 && /wx:if="\{\{aiDraftBtn\}\}"/.test(w.slice(j, j + 200)) && /问 AI 整理成草稿/.test(w.slice(j, j + 500)), 'wxml：入口卡 .entrow 下方有「问 AI 整理成草稿」，受 aiDraftBtn 控制');
  console.log(bad ? 'd2030 ❌ ' + bad + ' 项不过' : 'd2030 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
