// d2015 · 2026-10-16 审查补口 G：提醒站外通知发送前，除在职、岗位外，再核收件人单位没换
//   1 入队时记下单位；发之前单位没变：照发　2 入队后换了单位：不发，状态 cancelled、原因 RECIPIENT_SCOPE_CHANGED
//   3 老入队行（没有记单位）不因此被误取消
// 撤修反证：去掉单位核对，换了单位照发
'use strict';
process.env.FIXED_NOW = process.env.FIXED_NOW || '2026-10-12T02:00:00Z';
const fs = require('fs'), path = require('path');
const F = require('./aitrade/fixtures');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const S = F.S, KEY = 'lab-only-sign-key-0123456789abcdef', MIN = 60000;
function loadNotify(revert) {
  const p = path.join(F.FN_DIR, 'notify.js');
  if (!revert) return require(p);
  let s = fs.readFileSync(p, 'utf8'); const o = s;
  s = s.replace("if (typeof d.recipientOrgUnit === 'string' && recipients.orgOf(u) !== d.recipientOrgUnit)", 'if (false)');
  if (s === o) throw new Error('反证没改到代码');
  const tmp = path.join(F.FN_DIR, '__rev_notify.js'); fs.writeFileSync(tmp, s);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
async function suite(revert) {
  const TM = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  const READY = { externalEnabled: true, appid: 'wxLAB0000000000', templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ['U-B0'], environment: 'test' };
  const N = loadNotify(revert);
  const sent = [], send = async m => { sent.push(m); return { errCode: 0 }; };
  const seed = () => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
    S.ai_trade_config = S.ai_trade_config.filter(d => d._id !== N.prefId('U-B0')).concat([{ _id: N.prefId('U-B0'), userId: 'U-B0', rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true }]);
    S.ai_trade_outbox = []; sent.length = 0;
    F.setClock(Date.parse('2026-10-12T02:00:00Z'));
  };
  const cfg = () => S.ai_trade_config.find(d => d._id === 'CONFIG');
  const deps = () => ({ cfg: cfg(), appid: 'wxLAB0000000000', detailPage: 'pages/lab/detail', send });
  const user = () => S.users.find(u => u._id === 'U-B0');
  const runOne = async () => { const out = []; for (const j of await N.claim('w1', 10)) out.push(await N.processOne(j, 'w1', deps())); return out; };
  const item = () => ({ userId: 'U-B0', role: user().role, key: 'G15|x|2026-10-12', content: 'c' });

  seed(); user().orgUnit = '公司领导';
  await N.enqueueRemind([item()], cfg(), { appid: 'wxLAB0000000000', now: Date.now() + 5 * MIN });
  const row = S.ai_trade_outbox.find(o => o.remind === true);
  ok(row && row.recipientOrgUnit === '公司领导', '1 入队时记下收件人当时的单位：' + (row && row.recipientOrgUnit));
  F.setClock(Date.now() + 10 * MIN);
  let r = await runOne();
  ok(sent.length === 1 && r.length === 1 && r[0].state !== 'cancelled', '1b 单位没变：照发（实发 ' + sent.length + '）');

  seed(); user().orgUnit = '公司领导';
  await N.enqueueRemind([item()], cfg(), { appid: 'wxLAB0000000000', now: Date.now() + 5 * MIN });
  user().orgUnit = '电商分公司';   // 入队后被调去别的单位
  F.setClock(Date.now() + 10 * MIN);
  r = await runOne();
  ok(sent.length === 0 && r.length === 1 && r[0].state === 'cancelled' && r[0].reason === 'RECIPIENT_SCOPE_CHANGED', '2 入队后换了单位：不发，cancelled／' + (r[0] && r[0].reason) + '（实发 ' + sent.length + '）');
  const row2 = S.ai_trade_outbox.find(o => o.remind === true);
  ok(row2 && row2.state === 'cancelled' && row2.reason === 'RECIPIENT_SCOPE_CHANGED', '2b 库里记下了状态和原因：' + (row2 && row2.state + '／' + row2.reason));

  seed(); user().orgUnit = '公司领导';
  await N.enqueueRemind([item()], cfg(), { appid: 'wxLAB0000000000', now: Date.now() + 5 * MIN });
  delete S.ai_trade_outbox.find(o => o.remind === true).recipientOrgUnit;   // 老行：没记单位
  user().orgUnit = '电商分公司';
  F.setClock(Date.now() + 10 * MIN);
  r = await runOne();
  ok(sent.length === 1, '3 老入队行没有记单位：不误取消（实发 ' + sent.length + '）');
}
(async () => {
  console.log('\n【d2015】提醒通知发送前核单位');
  await suite(false);
  if (process.env.REVERT === 'org') { console.log('\n── 撤修（单位核对去掉）──'); await suite(true); }
  done('d2015');
})();
