// d3231 · 问088 L120：短答调用（表类型 sheetKind、规格归一 specNorm）带较低输出上限；被截断的 JSON 有解析兜底，兜底不了按「没结果」走、不编数。
// 车牌识别走 OCR 不走模型，不在范围。长答（问答）不设上限。反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), crypto = require('crypto');
const L = require('./lib_d313x');
const MUTS = {
  noRepair: ['cloudfunctions/ai/llm.js', "return truncated ? repairCut(text) : null;", "return null;"],
  repairGuess: ['cloudfunctions/ai/llm.js', "try { return JSON.parse(body.slice(i, cut) + stack[0]); }", "try { return JSON.parse(body.slice(i, cut) + ',{\"spec\":\"Φ16×9000\"}' + stack[0]); }"],
};
const IDX = {
  noCapKind: ['maxTokens: llm.SHORT_TOK.sheetKind', 'maxTokens: undefined'],
  noCapNorm: ['maxTokens: llm.specNormTok(items.length', 'maxTokens: undefined'],
  noCutKind: ['llm.pickJsonCut(r.text, r.truncated) || {}', 'llm.pickJson(r.text) || {}'],
  noCutNorm: ['llm.pickJsonCut(r.text, r.truncated), items)', 'llm.pickJson(r.text), items)'],
  cascadeModel: ['SXg.actionGateCascade(name, a, q0);', "SXg.actionGateCascade(name, a, q0, await ask(ctx, { system: '动作复核员', user: q0 }));"],
  longCap: ['user: OT.prompt(f) }', 'user: OT.prompt(f), maxTokens: 200 }']
};
const M = process.env.MUT || '';
if (MUTS[M]) L.mutate({ [M]: MUTS[M] });
else if (M && !IDX[M]) { console.log('没有这个反证 ' + M); process.exit(3); }
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as, envHost } = require('./load');
const { seed } = require('./aieval/seed');
const stub = require('./stubs/wx-server-sdk.js');
const ai = load('cloudfunctions/ai/index.js', IDX[M] ? { replace: [{ from: IDX[M][0], to: IDX[M][1] }] } : undefined);
const llm = require('../cloudfunctions/ai/llm.js');
const seg = o => crypto.createHash('sha256').update(o).digest('hex').slice(0, 12);
let SAY = null, SEEN = null;
llm._setModel(async p => { SEEN = p; return { text: SAY.text, usage: { total_tokens: 5 }, finish_reason: SAY.finish || 'stop' }; });
stub.downloadFile = async ({ fileID }) => {
  const XLSX = require('xlsx'); const wb = XLSX.utils.book_new();
  const aoa = /lookup/.test(fileID) ? [['12的螺纹'], ['16的9米'], ['盘螺8个'], ['25的12米']] : [['标题'], ['序号', '日期', '规格', '件数', '重量'], [1, '9-17', '12的螺纹', '', 20]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'S');
  return { fileContent: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) };
};
const call = async (who, body) => { as(who); return ai.main(body); };
(async () => {
  seed(S);
  const H = envHost();
  const kindF = H + 'ship/' + seg('o-k') + '/1.xlsx', normF = H + 'lookup/' + seg('o-k') + '/1.xlsx';
  // 1 上限值与传递
  L.ok(llm.SHORT_TOK.sheetKind > 0 && llm.SHORT_TOK.sheetKind <= 500, '1 表类型的上限较低（' + llm.SHORT_TOK.sheetKind + '）');
  L.ok(llm.specNormTok(4) < llm.specNormTok(30) && llm.specNormTok(30) <= 2200, '2 规格归一的上限随条数涨、有封顶（4 条 ' + llm.specNormTok(4) + '，30 条 ' + llm.specNormTok(30) + '）');
  SAY = { text: '{"kind":"shipment","headerRow":1,"columns":{"spec":2,"weight":4},"confidence":0.9}' };
  let r = await call('o-k', { action: 'sheetKind', fileID: kindF });
  L.ok(r.ok && r.data.kind === 'shipment' && (SEEN || {}).maxTokens === llm.SHORT_TOK.sheetKind, '3 sheetKind 调模型带上限，完整输出照常解析（上限 ' + (SEEN || {}).maxTokens + '）');
  SAY = { text: '[{"input":"12的螺纹","spec":"Φ12×9000","weight":0,"pieces":0,"confidence":0.8,"note":""},{"input":"16的9米","spec":"Φ16×9000","weight":0,"pieces":0,"confidence":0.9,"note":""},{"input":"盘螺8个","spec":"盘螺Φ8","weight":0,"pieces":0,"confidence":0.9,"note":""},{"input":"25的12米","spec":"Φ25×12000","weight":0,"pieces":0,"confidence":0.9,"note":""}]' };
  r = await call('o-k', { action: 'specNorm', fileID: normF });
  L.ok(r.ok && r.data.items.length === 4 && r.data.items[3].spec === 'Φ25×12000' && (SEEN || {}).maxTokens === llm.specNormTok(4), '4 specNorm 调模型带按条数的上限，完整输出照常解析（上限 ' + (SEEN || {}).maxTokens + '）');
  // 5 被截断：留完整的、缺的不编
  SAY = { finish: 'length', text: '[{"input":"12的螺纹","spec":"Φ12×9000","weight":0,"pieces":0,"confidence":0.8,"note":""},{"input":"16的9米","spec":"Φ16×9000","weight":0,"pieces":0,"confidence":0.9,"note":""},{"input":"盘螺8个","spec":"盘螺' };
  r = await call('o-k', { action: 'specNorm', fileID: normF });
  const it = r.data && r.data.items || [];
  L.ok(r.ok && it.length === 4 && it[0].spec === 'Φ12×9000' && it[1].spec === 'Φ16×9000' && it[2].spec === null && it[3].spec === null && it[2].confidence === 0, '5 specNorm 被截断：前两条完整的保留，被截的第 3 条和没出的第 4 条 spec=null、置信 0，不编');
  SAY = { finish: 'length', text: '[{"input":"12的螺纹","spec":"Φ12×9000","weig' };
  r = await call('o-k', { action: 'specNorm', fileID: normF });
  L.ok(r.ok && (r.data.items || []).every(x => x.spec === null && x.weight === 0), '6 specNorm 一个完整成员都没有：全部走没结果，不编数');
  SAY = { finish: 'length', text: '{"kind":"shipment","headerRow":1,"columns":{"spec":2,"wei' };
  r = await call('o-k', { action: 'sheetKind', fileID: kindF });
  L.ok(r.ok && r.data.kind === 'shipment' && r.data.headerRow === 1 && Object.keys(r.data.columns || {}).length === 0, '7 sheetKind 被截断：写完整的 kind、headerRow 保留，半截的 columns 整个丢掉');
  SAY = { finish: 'length', text: '{"ki' };
  r = await call('o-k', { action: 'sheetKind', fileID: kindF });
  L.ok(r.ok && r.data.kind === 'unknown' && r.data.headerRow === null, '8 sheetKind 截得一个完整成员都没有：按原来没结果的路径走（unknown）');
  // 9 没截断但文本坏：不走兜底
  SAY = { finish: 'stop', text: '[{"input":"12的螺纹","spec":"Φ12×9000"},{"input":"x","sp' };
  r = await call('o-k', { action: 'specNorm', fileID: normF });
  L.ok(r.ok && (r.data.items || []).every(x => x.spec === null), '9 没被截断的坏 JSON 不走兜底（避免把乱文本当数）');
  // 10 兜底函数本身
  L.ok(JSON.stringify(llm.repairCut('[{"a":"x,y"},{"b":1,"c":"q')) === '[{"a":"x,y"}]', '10 repairCut 字符串里的逗号不当边界');
  L.ok(llm.repairCut('abc') === null && llm.repairCut('{"k":"v') === null && llm.repairCut('[1,2}') === null, '11 repairCut 无成员、括号对不上都返回 null');
  // 12 车牌不走模型、问答不设上限（静态）
  L.ok(!/maxTokens/.test(L.src('cloudfunctions/ai/ocr.js')), '12 车牌识别（OCR）没有输出上限这回事，不在范围');
  const ix = L.fs.readFileSync(path.join(L.ROOT, 'cloudfunctions/ai/index.js'), 'utf8');
  // 问1196-07 ①：原「三处 maxTokens」前提随 H10 删复判（原 maxTokens: 16）不成立。改成逐处枚举——
  //   index.js 里每个调模型的口子（ask／askChecked／askSoft 的调用）都登记：短答两处必须带指定 maxTokens；长答各处必须没有（长答不设上限，守住 L120）；
  //   口子多一处、少一处、短答少带上限、长答偷加上限都红。
  const ixM = IDX[M] ? ix.replace(IDX[M][0], IDX[M][1]) : ix;
  const siteRe = /\b(askChecked|askSoft|ask)\(ctx,\s*(?:\{|p\))/g;
  const sites = []; let sm;
  while ((sm = siteRe.exec(ixM))) {
    const ls = ixM.lastIndexOf('\n', sm.index) + 1, ln = ixM.slice(ls, ixM.indexOf('\n', sm.index));
    if (/^async function ask(?:Soft|Checked)?\(/.test(ln)) continue;   // 两个包装函数的定义行不算调用
    if (/^async function askChecked/.test(ln) || /^\s*const text = await askSoft\(ctx, p\)/.test(ln)) continue;   // askChecked 内部转调 askSoft，也不算
    sites.push({ at: sm.index, fn: sm[1] });
  }
  sites.forEach((x, i) => {
    const seg2 = ixM.slice(x.at, i + 1 < sites.length ? sites[i + 1].at : x.at + 3000);
    const mt = seg2.match(/maxTokens:\s*[^,}\s)]+(?:\([^)]*\))?/);
    x.cap = mt ? mt[0].replace(/\s+/g, ' ') : null;
    x.sig = x.fn + (seg2.match(/system:\s*'([^']{0,8})/) || ['', ''])[1];
  });
  // 逐处枚举：调用名＋提示词开头 → 上限表达式（null＝长答不设）
  const siteWant = [
    ['ask', null], ['ask', null],                                        // 单据识别、重读（长答）
    ['ask', 'maxTokens: llm.SHORT_TOK.sheetKind'], ['ask', 'maxTokens: llm.specNormTok(items.length'],   // L120 两处短答
    ['askChecked', null], ['askSoft', null],                             // 问答 S、看板理由（长答）
    ['askSoft', null],                                                   // 文件浓缩（ragsrc 回调，长答）
    ['ask', null]                                                        // 报告润色（长答）
  ];
  const got = sites.map(x => [x.fn, x.cap]);
  L.ok(JSON.stringify(got) === JSON.stringify(siteWant), '13 index.js 每个调模型口子逐处枚举（共 ' + siteWant.length + ' 处）：短答两处带指定上限、其余长答不设；多一处少一处都红（实得 ' + JSON.stringify(got) + '）');
  // 14 问1196 H10 改成程序句的那处：接线行及其前后三行、secx.js 的 cascade 函数体，不许出现任何模型调用（加回就红）
  const wi = ixM.indexOf('SXg.actionGateCascade(');
  const wire = wi < 0 ? null : ixM.slice(Math.max(0, ixM.lastIndexOf('\n', ixM.lastIndexOf('\n', wi) - 1) - 200), ixM.indexOf('\n', ixM.indexOf('\n', wi) + 1) + 200).replace(/\/\*[^*]*\*\//g, '');
  const MODEL_CALL = /\b(?:ask|askSoft|askChecked)\(|llm\.chat\(|judge|maxTokens/;
  L.ok(wire !== null && !MODEL_CALL.test(wire), '14 动作复判接线处（actionGateCascade 附近）没有任何模型调用，也没有 judge／maxTokens');
  const sxs = L.fs.readFileSync(path.join(L.ROOT, 'cloudfunctions/ai/secx.js'), 'utf8').replace(/\/\/[^\n]*/g, '');
  const cs = sxs.slice(sxs.indexOf('async function cascade('), sxs.indexOf('module.exports'));
  L.ok(cs.length > 50 && !/\b(?:ask|askSoft|askChecked)\(|llm\b|judge|chat\(/.test(cs), '15 secx.js 的 cascade／actionGateCascade 函数体没有任何模型调用');
  L.done(__filename, { noRepair: 1, repairGuess: 1, noCapKind: 1, noCapNorm: 1, noCutKind: 1, noCutNorm: 1, cascadeModel: 1, longCap: 1 });
})().catch(e => { console.log('失败 抛错 ' + e.stack); process.exit(1); });
