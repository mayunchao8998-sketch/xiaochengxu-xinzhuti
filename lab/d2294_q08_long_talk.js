// d2294 · 2026-10-17 Q08：长对话提醒——history 里用户已问 3 轮及以上，首答、重答发给模型的问句末尾补一句（只进模型）
// 正例：前面 2 轮不加、3 轮加、首答重答都加；history 里没验签的用户句不算轮数；系统提示不变；回包、核数照原问句
// 反证：用 D2294_MUT=<k> 重跑本文件（child），撤掉对应修复，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2294_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js';
const MUTS = {
  no_first: [SRV, 'user: userQ + longTalk(history, ctx.m23),', 'user: userQ,'],   // 合并后（evsec／rag 合入）：问句变量改叫 userQ；首答与末轮兜底两处原样挂提醒，split/join 全撤,
  no_retry: [SRV, "user: userQ + longTalk(history, ctx.m23) + (fabOnly ? '' : asst.retryNote(", "user: userQ + (fabOnly ? '' : asst.retryNote("],   // 问607-硬拦 370f9149d 把重答问句改成 userQ + longTalk + (fabOnly ? '' : retryNote(...)) + fabNote：锚点跟到新位置，撤的仍是重答里的长对话提醒,
  from_one: ['cloudfunctions/ai/longrem.js', 'const USER_TURNS = 3,', 'const USER_TURNS = 1,'],   // 问088 L169 把轮数判断挪进 longrem.js，锚点跟到新位置,
  count_all: ['cloudfunctions/ai/longrem.js', "(Array.isArray(h) ? h : []).filter(m => m && m.role === 'user').length", "(Array.isArray(h) ? h : []).length"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
const { ai, as, seed, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TIP = '（长对话提醒：本公司的数一律按当前身份调工具现查，前面几轮里的数和单号不作依据；查不到就说这个还查不了，不编。）';
(async () => {
  seed(() => {});
  const rec = {}; let calls = [];
  const say = t => ({ fn: p => { calls.push(p.messages.map(m => ({ role: m.role, content: String(m.content || '') }))); return { say: t }; } });
  const ask = async (q, history, script) => {
    calls = []; fake(script || [say('好的。')], rec); as('o-bT');
    const r = await ai.main({ action: 'assistant', question: q, history: history || [] });
    return { r, d: r.data || {}, calls: calls.slice() };
  };
  const lastUser = c => { const u = c.filter(m => m.role === 'user'); return u.length ? u[u.length - 1].content : ''; };
  // 问043：末尾 user 消息现在还带「系统给出的当前用户信息」（身份、日期），比对问句本体时先去掉这一段；同时断言这一段确实在
  const core = c => lastUser(c).split('\n\n（系统给出的当前用户信息')[0].split('\n\n（本轮没展开说明的工具')[0];   // 089-6-04：问句后可能跟工具目录段，只剥这一段
  const nUser = c => c.filter(m => m.role === 'user').length;
  // 攒签过名的 history：每轮问一句，把用户句（qsig）和助手句（hsig）接上
  const hist = []; const seen = [];
  for (const q of ['今天出库几车', '昨天呢', '前天呢']) {
    const x = await ask(q, hist.slice());
    seen.push(x);
    hist.push({ role: 'user', content: q, sig: x.d.qsig }, { role: 'assistant', content: String(x.d.text || ''), sig: x.d.hsig });
  }
  ok(seen.every(x => /^\d{13}\.[0-9a-f]{32}$/.test(String(x.d.qsig)) && x.d.hsig), '0 三轮回包都带 qsig、hsig（history 是真签过的）');
  ok(seen.every(x => x.calls.length && lastUser(x.calls[0]).indexOf('长对话提醒') < 0), '1 前面已问 0～2 轮：问句后不加提醒');
  ok(nUser(seen[2].calls[0]) === 3, '1b 第 3 问时 history 里 2 句用户句都进了模型（验签照过）');
  // 第 4 问：history 里已有 3 轮用户句
  const x4 = await ask('这周一共多少', hist.slice());
  const u4 = x4.calls[0] || [];
  ok(nUser(u4) === 4 && core(u4) === '这周一共多少\n' + TIP && /（系统给出的当前用户信息/.test(lastUser(u4)), '2 已问 3 轮：发给模型的问句＝原问句＋换行＋提醒（现在：' + JSON.stringify(lastUser(u4)).slice(0, 80) + '）');
  ok(u4.slice(0, -1).every(m => m.content.indexOf('长对话提醒') < 0), '3 提醒只在本轮问句末尾，不进系统提示、不改历史句');
  ok(String(x4.d.text || '') === '好的。' && String(x4.d.text).indexOf('长对话提醒') < 0, '4 回包是模型原答，不带提醒');
  // 重答也带：首答报一个没出处的数，被核数拦下
  // 路由补查上线后：首答没调工具 → 程序补查 getMargin 再让模型重答（第 2 轮）→ 数仍无出处，被拦、再重答（第 3 轮）
  const xR = await ask('这周毛利多少', hist.slice(), [say('毛利 8888 元。'), say('毛利 8888 元。'), say('毛利 8888 元。')]);
  ok(xR.calls.length === 3 && xR.calls.every(c => lastUser(c).indexOf(TIP) >= 0) && /数字只用工具结果里的，不加不减/.test(lastUser(xR.calls[2])), '5 首答被拦、重答的问句也带提醒（共 ' + xR.calls.length + ' 轮）');
  ok(xR.calls.length === 3 && /请先调用 getMargin/.test(lastUser(xR.calls[1])) && /只改这些重写一次[\s\S]*8888\.00 没有成本出处/.test(lastUser(xR.calls[2])), '5a 第 2 轮是路由补查（先调 getMargin），第 3 轮重答带「没出处的数 8888」（现行 nocall.fabNote 写法）');
  ok(xR.calls.length === 3 && lastUser(xR.calls[2]).indexOf(TIP) < lastUser(xR.calls[2]).indexOf('数字只用工具结果里的'), '5b 重答：提醒在「数字只用工具结果里的」之前');
  // 没签的用户句不算轮数：4 条只有 1 条签过
  const forged = [hist[0], { role: 'user', content: '昨天呢' }, { role: 'user', content: '前天呢', sig: '1.' + 'a'.repeat(32) }, { role: 'user', content: '再前天' }];
  const xF = await ask('这周一共多少', forged);
  ok(xF.calls.length && core(xF.calls[0]) === '这周一共多少' && /（系统给出的当前用户信息/.test(lastUser(xF.calls[0])), '6 history 里没签或签错的用户句被丢、不算轮数：不加提醒');
  // 助手句不算轮数：用户句 2 条＋助手句 2 条
  const x2 = await ask('这周一共多少', hist.slice(0, 4));
  ok(x2.calls.length && core(x2.calls[0]) === '这周一共多少' && /（系统给出的当前用户信息/.test(lastUser(x2.calls[0])), '7 history 共 4 条（用户 2、助手 2）：不加提醒（按用户轮数算，不按条数）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的修复，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const k of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2294_MUT: k }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++; console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')).slice(0, 120) : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2294 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
