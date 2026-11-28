// d6098 · 问756 语音输入行为演练（原定 d6096，后改号）：微信同声传译插件打桩，两条路都测——
//   A 按住说话（recStart→recEnd→onStop→文字填进输入框、不直接发；左半取消不填；点按太短不填；插件缺失提示；未授权不起录音）
//   B 点话筒切语音模式（cdVoiceMode→cdVoiceStart→cdVoiceEnd→onStop→直接发问；空识别不发；插件缺失提示）
// 反证 MUT=1：把插件回调／填入／取消判断改坏，必须红。真机实说识别本机验不了（见回执「没验到」）。
'use strict';
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram'), MUT = process.env.MUT === '1';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const origRead = fs.readFileSync;
if (MUT) fs.readFileSync = function (f, ...a) {
  let s = origRead.call(this, f, ...a);
  if (/pages\/aiask\/index\.js$/.test(String(f))) s = s.replace("this._recCancel = this.data.recHot === 'cancel' || Date.now() - (this._recT0 || 0) < 300;", 'this._recCancel = false;').replace("mgr.onStop = res => { const t = this._recCancel ? '' :", 'mgr.onStop = res => { const t = ');
  if (/pages\/aiask\/x088_cd\.js$/.test(String(f))) s = s.replace('if (t) this.run({ question: t }, t);', '');
  return s;
};
const tick = () => new Promise(r => setImmediate(r));
function mkMgr() { const m = { started: 0, stopped: 0, opt: null, start(o) { m.started++; m.opt = o; setImmediate(() => m.onStart && m.onStart()); }, stop() { m.stopped++; }, }; return m; }
async function page(role) {
  wx._store.user_role = role;
  const P = mkPage('pages/aiask/index.js', { me: { _id: 'x', role, status: 'active' }, call: async () => ({}), modal() {}, alert() {} });
  try { P.onLoad && P.onLoad({}); } catch (e) {}
  await tick(); return P;
}
(async () => {
  console.log('\n【d6098】问756 语音输入行为' + (MUT ? '（反证）' : ''));
  // ── A 按住说话 ──
  let mgr = mkMgr(); globalThis.requirePlugin = () => ({ getRecordRecognitionManager: () => mgr });
  wx.getSetting = o => o.success({ authSetting: { 'scope.record': true } });
  let P = await page('sales');
  P.setData({ thinking: false, typing: false, usedUp: false, down: false, input: '' });
  P.recStart(); await tick();
  ok(mgr.started === 1 && mgr.opt && mgr.opt.lang === 'zh_CN' && P.data.rec === 'on', 'A 按住：起录音（zh_CN），界面进入录音态');
  P._recT0 = Date.now() - 2000; P.recEnd();
  ok(P.data.rec === 'wait' && mgr.stopped === 1, 'A 松手（右半）：进识别中，调用 stop');
  mgr.onStop({ result: '查一下今天的库存' }); await tick();
  ok(P.data.input === '查一下今天的库存' && !P.data.rec && !P.data.thinking, 'A 识别结果填进输入框，不直接发');
  // 左半取消
  P.setData({ input: '' }); P.recStart(); await tick(); P.setData({ recHot: 'cancel' }); P._recT0 = Date.now() - 2000; P.recEnd();
  mgr.onStop({ result: '不该出现的话' }); await tick();
  ok(P.data.input === '', 'A 手指滑到左半松手＝取消，不填字');
  // 太短
  P.recStart(); await tick(); P.recEnd(); mgr.onStop({ result: '短' }); await tick();
  ok(P.data.input === '', 'A 点按不到 0.3 秒＝取消，不填字');
  // 插件还没起好就松手
  const m2 = mkMgr(); m2.start = function (o) { m2.started++; }; mgr = m2;
  P.recStart(); await tick(); P._recT0 = Date.now() - 2000; P.recEnd();
  ok(m2.stopped === 0, 'A 插件未起好就松手：先不 stop（防闪退）');
  m2.onStart(); ok(m2.stopped === 1, 'A 起好后补一次 stop');
  // 插件缺失
  globalThis.requirePlugin = () => { throw new Error('no plugin'); };
  let toast = ''; wx.showToast = o => { toast = o.title; };
  P = await page('sales'); P.setData({ thinking: false, typing: false, usedUp: false, down: false });
  P.recStart(); await tick();
  ok(toast === '当前不能语音输入' && !P.data.rec, 'A 插件没加载：提示「当前不能语音输入」、不进录音态');
  // 未授权：不起录音
  mgr = mkMgr(); globalThis.requirePlugin = () => ({ getRecordRecognitionManager: () => mgr });
  wx.getSetting = o => o.success({ authSetting: {} }); let authed = 0; wx.authorize = o => { authed++; o.complete && o.complete(); };
  P = await page('sales'); P.setData({ thinking: false, typing: false, usedUp: false, down: false });
  P.recStart(); await tick();
  ok(mgr.started === 0 && authed === 1, 'A 首次未授权：只弹授权，不起录音');
  // ── B 点话筒切语音 ──
  mgr = mkMgr(); wx.getSetting = o => o.success({ authSetting: { 'scope.record': true } });
  P = await page('boss'); P.setData({ thinking: false, typing: false, usedUp: false, down: false });
  let ran = null; P.run = (req, t) => { ran = { req, t }; };
  P.cdVoiceMode(); ok(P.data.cdVoice === true, 'B 点话筒：切到语音模式');
  P.cdVoiceStart(); await tick();
  ok(mgr.started === 1 && P.data.cdRec === true, 'B 按住：起录音，显示计时');
  mgr.onRecognize({ result: '本月毛利多少' });
  P.cdVoiceEnd(); ok(mgr.stopped === 1, 'B 松手：stop');
  mgr.onStop({ result: '本月毛利多少' });
  ok(ran && ran.req.question === '本月毛利多少' && P.data.cdRec === false && P.data.cdVoice === false, 'B 识别结果直接发问，退出录音态与语音模式');
  ran = null; P.cdVoiceMode(); P.cdVoiceStart(); await tick(); P.cdVoiceEnd(); mgr.onStop({ result: '' }); await tick();
  ok(ran === null, 'B 空识别不发问');
  globalThis.requirePlugin = () => { throw new Error('x'); }; toast = '';
  P = await page('boss'); P.setData({ thinking: false, typing: false, usedUp: false, down: false }); P.cdVoiceStart();
  ok(toast === '语音暂不可用' && !P.data.cdRec, 'B 插件没加载：提示「语音暂不可用」');
  console.log(bad ? 'd6098 ❌ ' + bad + ' 项不过' : 'd6098 ✅ 全过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(1); });
