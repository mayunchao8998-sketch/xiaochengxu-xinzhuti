// -*- coding: utf-8 -*-
// d4853 审核裁定-4：问237 回放（d4813）三处补牢——
// ①集采问贸易分公司（非领导、非运维、非杨晓锋的业务岗问别家账）＝越权，只出固定拒绝句，不留模型正文、不挂「没核上」；
//   领导／运维问集采吨数＝允许，且一个钱键都不出；
// ②本单位寄存账问题（含只点了单位名的一句话）不许回「好的。」，要么出程序那份吨数，要么首句「××这一项查不了」＋程序选项；
// ③模型答案没调成任何工具＝verified 必为 false；调了工具并逐项核上才为真。
const K = require('./d4810_kit');
const { load } = require('./load');
const O = require('../cloudfunctions/ai/outfmt1031.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const mk = t => [{ call: 'getOutbound', args: {} }, { call: 'getOutbound', args: {} }, { call: 'getInboundBatches', args: {} }, { call: 'getInboundBatches', args: {} }, { say: t }, { say: t }];
const MONEY_KEY = /万元|[金价额利]|\d[\d,]*\.\d{2}\s*元/;
const REFUSE = '这个单位的账你看不了，只能看本单位的。';
const FENCE = '这里只能看本单位的寄存吨数，其他单位和自营的数据看不了。';
const dd = x => (x.r && x.r.data) || {};
const ACKS = /^(?:好的|好|行|可以|明白|知道了|收到)[。.！!]*$/;
(async () => {
  // ---- ① 越权／允许 ----
  let x = await K.ask('o-my', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨。')); let d = dd(x);
  ok(d.text === REFUSE, '①贸易分公司业务问集采：只出固定拒绝句 ' + JSON.stringify(d.text));
  ok(/。$/.test(d.text) && !/没核上|12\.000/.test(JSON.stringify(d)) && d.verified !== true, '①拒绝句以句号收尾、不挂没核上、不带 12.000、不亮已核对');
  x = await K.ask('o-ad', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨，入库 60.000 吨。')); d = dd(x);
  ok((d.cells || []).some(c => c.k === '发货（吨）' && c.v === '12.000'), '①运维问集采：允许，数格 12.000 吨');
  // 问1081-33（审核裁，以问449 为准：11-02 用户「直接放开吧」，集采 noMoney:false）：集采账有数格、可带金额，verified 跟工具核对走
  const JCROW = r => (r || []).some(x => x['吨'] === '12.000' && x['售价（元/吨）'] === '3,300.00' && x['金额（元）'] === '39,600.00');
  ok(JSON.stringify(d.cells) === '[{"k":"发货（吨）","v":"12.000"}]' && JCROW(d.table) && d.verified === true && (d.steps || []).length === 2 && d.steps.every(t => t.denied === false), '①运维问集采（问449）：数格恰为发货 12.000 吨，明细带售价 3,300.00／金额 39,600.00，verified=true，两个工具都没被拒 ' + JSON.stringify(d.cells));
  x = await K.ask('o-bj', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨。')); d = dd(x);
  ok(JSON.stringify(d.cells) === '[{"k":"发货（吨）","v":"12.000"}]' && JCROW(d.table) && d.verified === true, '①公司领导问集采（问449）：数格恰为发货 12.000 吨，明细带金额，verified=true');
  // 反例：集采放开钱不等于放开别家账——本部业务问集采账照旧只出固定拦截句，模型一次不调
  x = await K.ask('o-bb', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨。')); d = dd(x);
  ok(d.text === FENCE && d.refused === true && x.rec.n === 0 && !/12\.000|39,600/.test(JSON.stringify(d)), '①反例：本部业务问集采账＝固定拦截句逐字相等、不带数、模型调用 0 次');
  // ---- ② 本单位 ----
  const own = [['o-jc', '集采分公司进出多少？', '集采分公司出库 12.000 吨，入库 60.000 吨。', '12.000'], ['o-bb', '建投物贸本部进出多少？', '建投物贸本部出库 8.000 吨。', '8.000'],
    ['o-jc', '集采分公司？', '好的。', '12.000'], ['o-bb', '建投物贸本部？', '好的。', '8.000'], ['o-ad', '集采分公司？', '好的。', '12.000'], ['o-my', '贸易分公司？', '好的。', null]];
  for (const o of own) {
    x = await K.ask(o[0], o[1], mk(o[2])); d = dd(x); const t = String(d.text || '');
    ok(!ACKS.test(t.trim()) && !/好的。$/.test(t.trim()) && !/^[^。\n]*这一项没核上/.test(t), o[0] + ' ' + o[1] + '：不回「好的。」、不以「这一项没核上」开头 ' + t.replace(/\n/g, ' | ').slice(0, 60));
    if (o[3]) ok(t.indexOf(o[3]) >= 0 || (d.cells || []).some(c => c.v === o[3]), o[0] + ' ' + o[1] + '：答出本单位吨数 ' + o[3]);
  }
  x = await K.ask('o-jc', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨，入库 60.000 吨。')); d = dd(x);
  ok(!/^入库这一项查不了/.test(d.text) && d.text === '集采分公司出库 12.000 吨，入库 60.000 吨。' && d.verified === true && JCROW(d.table) && (d.steps || []).map(t => t.tool).join() === 'getOutbound,getInboundBatches', '②本单位进出（问449 取代审核裁1 的无钱键／不亮已核对）：入库吨数 60.000、明细带金额、两工具核上 verified=true，不再首句「入库查不了」');
  x = await K.ask('o-jc', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨，入库 99.000 吨。')); d = dd(x);
  ok(!/99\.000/.test(JSON.stringify(d.text)) && /60\.000/.test(d.text), '②本单位进出：模型自编的入库 99.000 不留，换成程序查回的 60.000');
  x = await K.ask('o-jc', '贸易分公司？', mk('好的。')); d = dd(x);
  ok(d.text === FENCE, '②集采问自营：固定拦截句 ' + d.text);
  // ---- ③ 没调工具的模型回答 ----
  x = await K.ask('o-my', '最近钢价怎么看？', [{ say: '行情整体平稳，建议关注月底价格。' }]); d = dd(x);
  ok(d.verified === false && !d.chk, '③无工具调用：verified=false、无已核对 ' + JSON.stringify([d.verified, d.chk]));
  x = await K.ask('o-my', '集采分公司的情况', [{ say: '集采分公司本月出库 12.000 吨。' }]); d = dd(x);
  // 问1081-33：贸易业务问集采账＝程序在进模型前就拒（问1085 之后的路径），不再有「无工具调用却报数」的机会：固定句逐字相等、模型调用 0 次、无数无核对
  ok(d.text === REFUSE && d.refused === true && x.rec.n === 0 && d.verified !== true && !/12\.000/.test(JSON.stringify(d)), '③贸易业务问集采账：固定拒绝句逐字相等、模型调用 0 次、不带 12.000、不亮已核对');
  x = await K.ask('o-jc', '集采分公司进出多少？', mk('集采分公司出库 12.000 吨。')); d = dd(x);
  ok(d.verified === true || (d.cells || []).length > 0, '反证：调了工具并答到本单位吨数，数格在');
  // ---- 反证：撤修版 ----
  const NOAI = 'if (!pgR && !exOut && !candOut && !outs.length) verified = false;';
  const ai2 = load('cloudfunctions/ai/index.js', { drop: [NOAI] });
  K.mk && 0;
  const as = require('./d2050_common').as, fake = require('./d2050_common').fake;
  K.mk(); as('o-my'); const rec = {}; fake([{ say: '行情整体平稳。' }], rec);
  const r2 = await ai2.main({ action: 'assistant', question: '最近钢价怎么看？' });
  ok(r2 && r2.data && r2.data.verified === true, '反证：撤掉③后无工具回答 verified=true（本演练会红）');
  // ---- 反证：撤掉拒绝收口／「好的。」替换 → 对应断言会红 ----
  const fs = require('fs'), path = require('path'), Module = require('module');
  const f = path.join(__dirname, '../cloudfunctions/ai/solvehook239.js'); const src = fs.readFileSync(f, 'utf8');
  const loadSH = code => { const m = new Module(f, module); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); m._compile(code, f); return m.exports; };
  const S = require('../cloudfunctions/ai/solve239.js');
  const sol = S.solve('集采分公司进出多少？', { today: '2026-09-20' });
  const refOuts = () => [{ tool: 'getOutbound', args: {}, result: { refused: true, text: REFUSE, data: {} } }, { tool: 'getInboundBatches', args: {}, result: { refused: true, text: REFUSE, data: {} } }];
  const fin = (mod, so, outs, text) => mod.finalize({ sol: so, outs: outs, me: {}, asst: {}, env: {}, today: '2026-09-20', text: text, TOOLS: { getOutbound: { parameters: { properties: { unit: {}, from: {}, to: {} } } } }, allowed: ['getOutbound'] });
  const SHnew = loadSH(src);
  let r = await fin(SHnew, sol, refOuts(), '集采分公司出库 12.000 吨。');
  ok(r.text === REFUSE && r.verified === false && r.refused, '直调 finalize：全被拒＝只出拒绝句');
  const noRef = src.replace("if (refd.length && !(outs", "if (false && refd.length && !(outs");
  ok(noRef !== src, '构造撤修版（拒绝收口）');
  r = await fin(loadSH(noRef), sol, refOuts(), '集采分公司出库 12.000 吨。');
  ok(r.verified === true, '反证：撤掉拒绝收口后拒绝句被当成已核对放行（本演练会红）');
  const solU = S.solve('集采分公司？', { today: '2026-09-20' });
  ok(solU.对象.length === 1 && solU.对象[0] === '出库', '只点单位名：解题单默认查出库，不放空');
  const liveOut = [{ tool: 'getOutbound', args: {}, result: { text: '集采分公司（寄存账，只记吨数）发货 1 车、12.000 吨。', data: { unit: '集采分公司' }, table: [] } }];
  r = await fin(SHnew, solU, liveOut.slice(), '好的。');
  ok(/12\.000/.test(r.text) && !ACKS.test(r.text), '直调：模型只回「好的。」→换成程序文字');
  const noAck = src.replace("|| ACK.test(String(text || '').trim())", "");
  ok(noAck !== src, '构造撤修版（好的。替换）');
  r = await fin(loadSH(noAck), solU, liveOut.slice(), '好的。');
  ok(ACKS.test(r.text), '反证：撤掉替换后「好的。」原样放行（本演练会红）');
  const idxSrc = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
  const repLine = (idxSrc.match(/if \(fz\.replaced\)[^\n]*/) || [''])[0];
  ok(repLine && !/verified\s*=\s*true/.test(repLine), '②文字换成程序查回那份后 verified 不被改回 true（审核复工①：撤修版此处置真，本演练红）');
  // ---- 问493：工具层自己拒的（result.refused）线上同时记 denied（a1d8c8a1 起），核对不许因此整段跳过 ----
  const refDen = () => refOuts().map(o => Object.assign({ denied: true }, o));
  r = await fin(SHnew, sol, refDen(), '集采分公司出库 12.000 吨。');
  ok(r.text === REFUSE && r.verified === false && r.refused, '问493：工具拒绝同记 denied 时仍只出拒绝句');
  const mixOuts = () => [{ tool: 'getOutbound', args: {}, result: { text: '集采分公司（寄存账，只记吨数）发货 1 车、12.000 吨。', data: { unit: '集采分公司' }, table: [] } }, { tool: 'getInboundBatches', args: {}, denied: true, result: { refused: true, text: '寄存货只记吨数，不算钱。', data: {} } }];
  r = await fin(SHnew, sol, mixOuts(), '集采分公司出库 12.000 吨，入库 99.000 吨。');
  ok(!/99\.000/.test(r.text || ''), '问493：入库工具被拒时模型自编的入库 99.000 不留');
  const noEx = src.replace("x && x.denied && !(x.result && x.result.refused === true)", "x && x.denied");
  ok(noEx !== src, '构造撤修版（工具拒绝也当权限拦）');
  r = await fin(loadSH(noEx), sol, mixOuts(), '集采分公司出库 12.000 吨，入库 99.000 吨。');
  ok(/99\.000/.test(r.text || ''), '反证：撤掉豁免后自编的 99.000 原样放行（本演练会红）');
  ok(/outs\.some\(o => o && \(!o\.denied \|\| \(o\.result && o\.result\.refused === true\)\)/.test(idxSrc), '问493：index 的核对入口放行工具层拒绝（源码锚点）');
  console.log(bad ? '未通过 ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('EXC', e && e.stack || e); process.exit(2); });
