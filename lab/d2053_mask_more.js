// d2053 · 2026-10-16 AI 检查 H09 补全打码：银行卡、统一社会信用代码、邮箱、openid，送模型前和写 ailogs 前都打
//   m1 提问里的四样不原样进模型（messages 里没有）
//   m2 ailogs 里不留这四样原文（含 prompt、输出）
//   m3 误伤：订单号、车牌、规格、普通 18 位单号数字原样保留
//   m4 打码幂等；手机号、身份证原规则仍在
//   m5 反证：D2053_REVERT=1 把 aimask 退回只用 pii.maskText，必须红
const Module = require('module'), fs = require('fs');
if (process.env.D2053_REVERT === '1') {
  const orig = Module._extensions['.js'];
  Module._extensions['.js'] = function (m, f) {
    if (/cloudfunctions\/ai\/aimask\.js$/.test(f)) {
      let t = fs.readFileSync(f, 'utf8');
      const from = 'function maskText(t) { return maskMore(PII.maskText(t)); }';
      if (t.indexOf(from) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
      return m._compile(t.replace(from, 'function maskText(t) { return PII.maskText(t); }'), f);
    }
    return orig(m, f);
  };
}
const { ai, S, as, seed, fake } = require('./d2050_common');
const M = require('../cloudfunctions/ai/aimask.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  const CARD = '6222021234567890123', MAIL = 'zhang.san@example.com', USCC = '91140100MA0KAB1C2D', OID = 'oABCDEFGHIJKLMNOPQRSTUVWXYZ0';
  seed();
  const rec = {}; fake([{ say: '收到。' }], rec);
  as('o-bT');
  await ai.main({ action: 'assistant', question: '银行卡号 ' + CARD + ' 邮箱 ' + MAIL + ' 统一社会信用代码：' + USCC + ' openid ' + OID + ' 帮我看下库存' });
  const sent = JSON.stringify(rec.last ? rec.last.messages : []);
  [[CARD, '银行卡'], [MAIL, '邮箱'], [USCC, '统一社会信用代码'], [OID, 'openid']].forEach(([v, n]) => ok(sent.indexOf(v) < 0, 'm1 ' + n + ' 没进模型'));
  const logs = JSON.stringify(S.ailogs || []);
  [[CARD, '银行卡'], [MAIL, '邮箱'], [USCC, '统一社会信用代码'], [OID, 'openid']].forEach(([v, n]) => ok(logs.indexOf(v) < 0, 'm2 ' + n + ' 没进 ailogs'));
  ok((S.ailogs || []).some(l => l.openid === 'o-bT'), 'm2b ailogs 自己的 openid 字段不受影响');
  const keep = '订单 RK-20261016-0001 车牌 晋A11111 规格 Φ16×9000 单号 20261016123456789 金额 99000';
  ok(M.maskText(keep) === keep, 'm3 订单号、车牌、规格、普通单号不误伤');
  const once = M.maskText('卡号 ' + CARD + ' 手机 13812345678 ' + MAIL);
  ok(M.maskText(once) === once, 'm4 幂等');
  ok(/138\*\*\*\*5678/.test(once), 'm4b 手机号规则仍在');
  console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
