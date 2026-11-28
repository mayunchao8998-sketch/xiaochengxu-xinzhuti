// d2054 · 2026-10-16 AI 检查 H10 额度：失败不扣、超时记字数、快捷问题名走自身键、并发不越过 token 上限、导出重放不重复出文件
//   m1 模型 429 / 空回 / 超时：留痕 refunded:true，当日次数不扣（客户每天 3 次，三次失败后第四问仍能答）
//   m2 超时：留痕有 chars（已发出的字数）且 tokens 有估计下限；成功调用不被退
//   m3 quick 取 constructor / __proto__ / toString：不当快捷问题免额度（会占位留痕，不是直出）
//   m4 并发 6 条同时问（客户 token 上限 5000）：不再全部放行
//   m5 同一签名 30 分钟内重复导出：只上传一次，回同一份文件
//   m6 反证：D2054_REVERT=1 在读源码这一层撤回五处，必须红
const fs = require('fs');
const ANCH = [
  ["!spentModel(ctx);", "!ctx.calls.length;"],
  ["!spentModel(ctx) ?", "!ctx.calls.length ?"],
  ["refund || quickFree ?", "refund ?"],
  ["const isQuick = q => typeof q === 'string' && Object.prototype.hasOwnProperty.call(asst.QUICK, q);", "const isQuick = q => !!(q && asst.QUICK[q]);"],
  ["if (slot) tokN -= RESERVE_TOKENS;", ""],
  ["tokens: RESERVE_TOKENS, at:", "at:"],
  ["if (hit && Date.now() - hit.at < EXPORT_TTL) return done({ file: hit.file, reused: true });", ""],
  ["if (pr && pr.file && Date.now() - Number(pr.ts || 0) < EXPORT_TTL)", "if (false)"]
];
if (process.env.D2054_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/ai\/index\.js$/.test(String(f))) return t;
    let u = t;
    for (const [a, b] of ANCH) { if (u.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a); process.exit(3); } u = u.split(a).join(b); }
    return u;
  };
}
const { ai, llm, S, as, seed, fake } = require('./d2050_common');
const L = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const guestSeed = (calls, tokens) => seed(s => {
  s.users.push({ _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '立昂', phoneVerified: true });
  s.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { guest: { calls, tokens } } }];
});
(async () => {
  console.log('m1 失败不扣次数');
  guestSeed(3, 100000);
  const e429 = Object.assign(new Error('429 Too Many Requests'), { status: 429 });
  const r429 = [{ throw: e429 }, { throw: e429 }, { throw: e429 }, { throw: e429 }];   // 问088 L117：模型层对 429 退避重试 3 次，一问共 4 次调用
  fake(r429.concat([{ say: '' }], r429, [{ say: '好的，可以提计划。' }]), {});
  as('o-g');
  const rs = [];
  for (let i = 1; i <= 4; i++) rs.push(await ai.main({ action: 'assistant', question: '我要提个计划' + i }));
  ok(S.ailogs.slice(0, 3).every(l => l.refunded === true), 'm1 前三条失败留痕都标了 refunded');
  ok(rs[3].ok === true && !rs[3].limit, 'm1b 三次失败后第四问仍能答，没被限额挡');

  console.log('m2 超时记字数');
  guestSeed(3, 100000);
  const rec = {}; fake([{ hang: 800, say: '晚了' }], rec);
  llm._setBudgetMs(150);
  as('o-g');
  await ai.main({ action: 'assistant', question: '我要提个超时的计划问题' });
  llm._setBudgetMs(40000);
  const lg = S.ailogs[0] || {};
  ok(lg.refunded === true, 'm2 超时：次数退还');
  ok(lg.chars >= 10, 'm2b 超时：记了已发出的字数 chars=' + lg.chars);
  ok(lg.tokens > 0, 'm2c 超时：tokens 有估计下限 tokens=' + lg.tokens);
  guestSeed(3, 100000); fake([{ say: '好的。' }], {}); as('o-g');
  await ai.main({ action: 'assistant', question: '随便问一句' });
  ok(!S.ailogs[0].refunded, 'm2d 成功的调用不退次数');

  console.log('m3 快捷问题名取原型键');
  for (const k of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    guestSeed(3, 100000); fake([{ say: '好的。' }], {}); as('o-g');   // 真走额度闸会先占位，失败时占位退还（refunded）；当成快捷问题免额度就没有占位
    let r; try { r = await ai.main({ action: 'assistant', quick: k }); } catch (e) { r = { ok: false }; }
    ok(S.ailogs.length === 1 && S.ailogs[0].refunded === true, 'm3 quick=' + k + ' 走了额度闸（占位后退还）');
  }

  console.log('m3c 快捷问题连点不占额度（F3-AI-01）');
  guestSeed(3, 100000); fake([{ say: '好的。' }], {}); as('o-g');
  for (let i = 0; i < 5; i++) await ai.main({ action: 'assistant', quick: 'stock' });
  const qLogs = S.ailogs.filter(l => l.quick === 'stock');
  ok(qLogs.length > 0 && qLogs.every(l => l.refunded === true), 'm3c 快捷问题留痕全标 refunded（' + qLogs.length + ' 条）');
  const rq = await ai.main({ action: 'assistant', question: '随便问一句' });
  ok(rq.ok === true && !rq.limited, 'm3d 连点 5 次快捷问题后真问一句（客户每天 3 次）不被拦');

  console.log('m4 并发不越过 token 上限');
  guestSeed(50, 5000);
  const rec4 = {}; fake(Array.from({ length: 6 }, () => ({ hang: 30, say: '好的。', tokens: 10 })), rec4);
  as('o-g');
  const rr = await Promise.all([1, 2, 3, 4, 5, 6].map(i => ai.main({ action: 'assistant', question: '并发问题' + i })));
  const passed = rr.filter(r => r.ok).length;
  ok(passed < 6, 'm4 6 条并发放行 ' + passed + ' 条（不应全放行）');
  guestSeed(50, 5000); fake([{ say: '好的。' }], {}); as('o-g');
  const one = await ai.main({ action: 'assistant', question: '单条问题' });
  ok(one.ok === true, 'm4b 单条（没有并发）照常放行');

  console.log('m5 导出重放');
  seed();
  as('o-bT');
  let ups = 0; const up0 = L.stub.uploadFile; L.stub.uploadFile = async o => { ups++; return up0(o); };
  const me = S.users[0], tbl = [{ 规格: 'Φ16×9000', 吨: '30.000' }], ttl = '测试表';
  const sig = ai._t.tblSig(me, tbl, Date.now(), ttl);
  const a = await ai.main({ action: 'exportTable', table: tbl, tsig: sig, title: ttl });
  const upsA = ups;
  const b = await ai.main({ action: 'exportTable', table: tbl, tsig: sig, title: ttl });
  L.stub.uploadFile = up0;
  ok(a.ok && b.ok && a.data.file.fileID === b.data.file.fileID, 'm5 两次回同一份文件');
  ok(upsA === 2 && ups === upsA, 'm5b 第一次上传 xlsx＋docx 报告共 2 份，重放一份不再传（' + upsA + ' → ' + ups + '）');
  ok(!(S.ailogs || []).some(l => l.action === 'exportTable' && l.refunded !== true), 'm5c 导出留痕不占次数');
  console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
