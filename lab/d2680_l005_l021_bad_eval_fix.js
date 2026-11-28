// d2680 · 2026-10-18 L005／L021：点踩进评测（状态胶囊「已进评测」＋服务端 evalCand）、填正确值立刻重答（fix）
// 覆盖：胶囊渲染与文案、无痕不进评测、正确值校验（负数、非数、4 位小数不亮）、重答问句含正确值、留痕只改本人、导出去身份字段
// 反证：D2680_MUT=<k> 重跑本文件（child），撤掉对应修复，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2680_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', CLI = 'miniprogram/pages/aiask/index.js', WXML = 'miniprogram/pages/aiask/index.wxml', WXSS = 'miniprogram/pages/aiask/index.wxss', EXP = 'lab/aieval/tools/export_eval_cand.js';
const MUTS = {
  no_evalcand: [SRV, "{ fix: fx }), evalCand: true, unanswered: true, unansReason: '点踩' }", "{ fix: fx }), unanswered: true, unansReason: '点踩' }"],   // 问592 后续①：锚点跟上 mark 写法（点踩同时记 unanswered／unansReason）
  other_owner: [SRV, "{ _id: id, openid: me._openid, action: 'assistant' }", "{ _id: id, action: 'assistant' }"],
  fix_loose: [SRV, "/^\\d{1,9}(\\.\\d{1,3})?$/.test(e.fix.trim())", "/^-?\\d+(\\.\\d+)?$/.test(e.fix.trim())"],
  cli_fix_loose: [CLI, "const FIX_NUM = /^\\d{1,9}(\\.\\d{1,3})?$/;", "const FIX_NUM = /^-?\\d+(\\.\\d+)?$/;"],
  incog_eval: [CLI, "const evalIn = !this.data.incog && !!m.logId;", "const evalIn = !!m.logId;"],
  no_redo_fix: [CLI, "this.run({ question: base + '，正确值 ' + x3 + ' 吨' }, '正确值 ' + x3 + ' 吨');", "this.run({ question: base }, '正确值 ' + x3 + ' 吨');"],
  id_leak: [EXP, "题面: maskText(String(q || '')), 参考回答: maskText(String(a || '')),", "题面: maskText(String(q || '')), 参考回答: maskText(String(a || '')), openid: l.openid,"],
  no_pill: [WXML, `<view class="kst" wx:if="{{item.noted && item.evalIn}}">`, `<view class="kst" wx:if="{{false}}">`]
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
const { ai, llm, S, as, seed, fake } = require('./d2050_common');
const { loadPage } = require('./_n15_fake.js');
const { exportEvalCand } = (() => {
  const Module = require('module'), f = path.join(root, EXP), m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f));
  m._compile(fs.readFileSync(f, 'utf8'), f); return m.exports;
})();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  seed(s => {
    s.users.push({ _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '立昂', phoneVerified: true });
    s.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { boss: { calls: 500, tokens: 1500000 }, sales: { calls: 500, tokens: 1500000 }, guest: { calls: 50, tokens: 100000 } } }];
  });
  fake([{ say: '好的。' }, { say: '好的。' }, { say: '好的。' }, { say: '好的。' }], {});
  // ① 服务端
  as('o-bT'); const r1 = await ai.main({ action: 'assistant', question: '三级螺纹 25 还剩几吨，联系 13912345678' });
  as('o-sA'); const r2 = await ai.main({ action: 'assistant', question: '业务甲问一句' });
  as('o-g'); const r3 = await ai.main({ action: 'assistant', question: '客户问一句' });
  const id1 = r1.data.logId, id2 = r2.data.logId, id3 = r3.data.logId;
  as('o-bT'); const m1 = await ai.main({ action: 'markBad', logId: id1, why: ['数不对'], fix: '84.600' });
  const L1 = S.ailogs.find(l => l._id === id1);
  ok(m1.ok && L1.evalCand === true && L1.unanswered === true && L1.unansReason === '点踩' && L1.bad.why.join() === '数不对' && typeof L1.bad.at === 'number', 'L005-3 服务端：本人留痕记 evalCand:true、unanswered、unansReason=点踩、why、at');
  ok(L1.fix === 84.6 && L1.bad.fix === 84.6, 'L021-3 服务端：fix 记成数值');
  as('o-bT'); await ai.main({ action: 'markBad', logId: id2, why: ['太慢'], fix: '1.000' });
  const L2 = S.ailogs.find(l => l._id === id2);
  ok(!L2.evalCand && !L2.bad && L2.fix === undefined, '留痕只改本人：别人的留痕 evalCand／fix 都标不上');
  for (const f of ['-1', 'abc', '1.2345', '1e3', '', 5, null, '12.']) {
    as('o-g'); await ai.main({ action: 'markBad', logId: id3, why: ['数不对'], fix: f });
    const L3 = S.ailogs.find(l => l._id === id3);
    ok(L3.evalCand === true && L3.fix === undefined && L3.bad.fix === undefined, '正确值服务端校验：' + JSON.stringify(f) + ' 不记 fix（点踩照记）');
    delete L3.fix; delete L3.bad; delete L3.evalCand;
  }
  as('o-g'); await ai.main({ action: 'markBad', logId: id3, why: ['数不对'], fix: '0' });
  ok(S.ailogs.find(l => l._id === id3).fix === 0, '客户同样可用；0 是合法非负数');
  const inc = (await (async () => { as('o-bT'); const r = await ai.main({ action: 'assistant', question: '无痕问', incognito: true }); return S.ailogs.find(l => l.incog === true); })());
  as('o-bT'); await ai.main({ action: 'markBad', logId: inc && inc._id, why: ['其他'], fix: '3' });
  ok(inc && !inc.evalCand && !inc.fix, '无痕那条（强指 id）不进评测');
  // ② 前端
  const F = (stubs, wxo) => loadPage(CLI, stubs, wxo);
  const mk = (incog, logId, extra) => {
    const store = {}; const t = F({ ask: () => ({ ok: true }) }, { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; } });
    t.pg._idk = 'k1'; t.pg.data.incog = incog; t.pg.data.msgs = [{ id: 'q1', who: 'me', text: '三级螺纹 25 还剩几吨' }, Object.assign({ id: 'm1', who: 'ai', kind: 'answer', text: '在库 86.400 吨', logId, req: { question: '三级螺纹 25 还剩几吨' } }, extra || {})];
    t.pg.data.drawer = 'm1'; t.pg.data.drawerOn = { 0: true }; t.pg.data.drawerPicked = true; t.pg.data.drawerFix = ''; t.pg.data.drawerOk = true;
    return Object.assign(t, { store });
  };
  const sync = (t, fix) => { t.pg.data.drawerFix = fix; t.pg.badOk(); return t.pg.data.drawerOk; };
  const t0 = mk(false, 'L'); 
  ok(sync(t0, '') === true && sync(t0, '84.600') === true && sync(t0, '0') === true && sync(t0, '12') === true, 'L021-1 合法值：空、3 位小数、0、整数 按钮亮');
  ok(['-1', '-0.5', 'abc', '1.2345', '84.6000', '1e3', '.5', '12.', ' 8x'].every(v => sync(t0, v) === false), 'L021-1 负数、非数、4 位小数、残缺：按钮不亮');
  // 无 fix 提交：胶囊、不重答
  const p1 = mk(false, 'LID1'); p1.pg.submitBad();
  const m = p1.pg.data.msgs.find(x => x.id === 'm1');
  ok(m.noted && m.evalIn && !m.fixed && p1.calls.ask.filter(c => c[0] === 'assistant').length === 0, 'L005-2 没填正确值：回答下方出「已进评测」，不重答');
  ok(p1.calls.ask.some(c => c[0] === 'markBad' && c[1].logId === 'LID1' && c[1].fix === undefined), '没填正确值：markBad 不带 fix');
  // 带 fix 提交
  const p2 = mk(false, 'LID2'); sync(p2, '84.600'); p2.pg.submitBad();
  const ask2 = p2.calls.ask.filter(c => c[0] === 'markBad'), re2 = p2.calls.ask.filter(c => c[0] === 'assistant');
  ok(ask2.length === 1 && ask2[0][1].fix === '84.600', 'L021-3 带 fix 上传');
  ok(re2.length === 1 && /三级螺纹 25 还剩几吨/.test(re2[0][1].question) && /84\.600 吨/.test(re2[0][1].question), 'L021-4 重答问句＝原问题＋正确值（用户原话进问句）');
  const mm = p2.pg.data.msgs;
  ok(mm.find(x => x.id === 'm1').fixed === true && mm.some(x => x.who === 'me' && x.text === '正确值 84.600 吨'), 'L021-2 原回答标已改正；用户气泡「正确值 84.600 吨」');
  // 重答落页后带胶囊
  const p3 = (() => { const store = {}; const t = F({ ask: (a) => a === 'assistant' ? { ok: true, data: { text: '按你给的 84.600 吨重算', logId: 'LID9' } } : { ok: true } }, { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; } });
    t.pg._idk = 'k1'; t.pg.data.incog = false; t.pg.data.msgs = [{ id: 'q1', who: 'me', text: '三级螺纹 25 还剩几吨' }, { id: 'm1', who: 'ai', kind: 'answer', text: '在库 86.400 吨', logId: 'L3', req: { question: '三级螺纹 25 还剩几吨' } }];
    t.pg.data.drawer = 'm1'; t.pg.data.drawerOn = { 0: true }; t.pg.data.drawerPicked = true; t.pg.data.drawerFix = '84.6'; t.pg.data.drawerOk = true; return t; })();
  p3.pg.submitBad(); await new Promise(r => setTimeout(r, 80));
  const nw = p3.pg.data.msgs.filter(x => x.who === 'ai' && x.id !== 'm1').pop();
  ok(nw && nw.noted && nw.evalIn, 'L021-2 重答回答带「已进评测」胶囊状态');
  // 再纠正一次：问句不叠加旧的正确值
  if (nw) { p3.pg.data.drawer = nw.id; p3.pg.data.drawerOn = { 0: true }; p3.pg.data.drawerPicked = true; p3.pg.data.drawerFix = '85'; p3.pg.data.drawerOk = true; p3.calls.ask.length = 0; p3.pg.data.thinking = false; p3.pg.data.typing = false; p3.pg.submitBad(); }
  const re3 = p3.calls.ask.filter(c => c[0] === 'assistant')[0];
  ok(re3 && (re3[1].question.match(/正确值/g) || []).length === 1 && /85\.000 吨/.test(re3[1].question), '再纠正：问句只带最新正确值，不叠加');
  // 无痕
  const p4 = mk(true, 'LID4'); sync(p4, '84.6'); p4.pg.submitBad();
  const m4 = p4.pg.data.msgs.find(x => x.id === 'm1');
  ok(p4.calls.ask.filter(c => c[0] === 'markBad').length === 0 && !m4.evalIn && !p4.store.aiBadMsgs, '无痕：不上传、不进评测、不出「已进评测」、本机也不落');
  ok(p4.calls.ask.filter(c => c[0] === 'assistant').length === 1, '无痕填了正确值：重答照走（走无痕通道）');
  const p5 = mk(false, ''); p5.pg.submitBad();
  ok(p5.calls.ask.filter(c => c[0] === 'markBad').length === 0 && !p5.pg.data.msgs.find(x => x.id === 'm1').evalIn, '旧回答没有留痕 id：不上传，也不出胶囊');
  // 零 fix 仍按旧链：重答不发
  // ③ 界面静态检查
  const wx = fs.readFileSync(path.join(root, WXML), 'utf8'), ss = fs.readFileSync(path.join(root, WXSS), 'utf8');
  ok(/class="kst" wx:if="\{\{item\.noted && item\.evalIn\}\}"[^>]*>(?:<view class="kck"><\/view>)?已进评测<\/view>/.test(wx) && /已进评测(?!·)/.test(wx) && !/已进评测\s*·|·\s*已进评测/.test(wx), 'L005-2 胶囊文案「已进评测」，不带「·」');
  ok(/\.page\.v8\.lite \.kst\{[^}]*backdrop-filter:none/.test(ss) && /\.kst\{[^}]*var\(--kgp\)/.test(ss), 'L005-2 青瓷染色玻璃＋.lite 降级（实色、去模糊）');
  ok(/type="digit"[^>]*bindinput="onFix"/.test(wx) && /正确值（吨）/.test(wx), 'L021-1 抽屉有「正确值（吨）」数字输入');
  // 只扫 L005／L021 自己的几段：遇到不带 L005／L021 的下一段注释（后面追加的 sf-chip、mlk、mcz、shc、fcd 等，间距归 d2442 管）就截止；L005／L021 各段仍全扫
  const blkLines = []; for (const l of (ss.split('/* 2026-10-18 L005-2')[1] || '').split('\n')) { if (/^\/\* 20/.test(l) && !/L005|L021/.test(l)) break; blkLines.push(l); }
  const blk = blkLines.filter(l => !/\.kck/.test(l)).join('\n');
  ok(blkLines.length > 3 && /L021-1/.test(blkLines.join('\n')), 'L005／L021 扫描段取到了（含 L021-1 段）');
  const sp = (blk.match(/(?:height|width|padding|gap|margin(?:-[a-z]+)?|top|right|border-radius):[^;}]*/g) || []).join(' ').replace(/border-radius:\s*999rpx/g, '').match(/\d+rpx/g) || [];
  ok(sp.length > 0 && sp.every(v => parseInt(v, 10) % 8 === 0), 'L005／L021 新样式间距尺寸 rpx 取 8 的倍数（对勾小图标、线宽、字号除外）');
  const fdr = (ss.match(/\.fdr\{[^}]*height:(\d+)rpx/) || [])[1], fdv = (ss.match(/\.fdv\{[^}]*height:(\d+)rpx/) || [])[1];
  ok(Number(fdr) >= 88 && Number(fdv) >= 88 && Number(fdr) % 8 === 0, 'L021-1 输入行热区 ≥88rpx 且是 8 的倍数');
  ok(!/请输入|可不填|选填|例如/.test((wx.match(/<view class="fdr">[\s\S]*?<\/view>/) || [''])[0]), 'L021-1 输入行不加说明灰字');
  // ④ 导出
  const rawRows = S.ailogs.concat([{ _id: 'raw1', action: 'assistant', role: 'sales', openid: 'o-sA', userName: '张三', evalCand: true, calls: [{ prompt: '联系 13800001111 的货', output: '司机电话 13900002222' }], bad: { at: 1, why: ['其他', '乱写'] }, fix: 12.3456 }]);
  const out = exportEvalCand(rawRows);
  ok(out.length === 3 && out.every(o => Object.keys(o).every(k => ['题面', '参考回答', 'why', '岗位', '期望值吨'].indexOf(k) >= 0)), 'L005-4 导出只含白名单字段（题面、参考回答、why、岗位、期望值吨）');
  ok(!/o-bT|o-sA|o-g|openid|张三|高超/.test(JSON.stringify(out)), 'L005-4 导出去掉 openid 等身份字段');
  const hit = out.find(o => /库存|螺纹/.test(o.题面));
  ok(hit && hit.期望值吨 === 84.6 && hit.题面.indexOf('13912345678') < 0, 'L021-5 导出带 fix 当期望值；题面过打码');
  ok(out.find(o => o.岗位 === 'sales').期望值吨 === 12.346 && !/13800001111|13900002222/.test(JSON.stringify(out)), '导出：期望值 3 位小数、没打码的老留痕再过一道');
  ok(!exportEvalCand([{ action: 'assistant', incog: true, evalCand: true }, { action: 'assistant', bad: { at: 1, why: [] } }]).length, '导出跳过无痕、跳过没标 evalCand 的');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的修复，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const k of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2680_MUT: k }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++; console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')) : ' → 没变红（status ' + r.status + '）'));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2680 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
