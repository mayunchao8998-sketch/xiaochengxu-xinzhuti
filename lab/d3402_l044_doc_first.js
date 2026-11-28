// -*- coding: utf-8 -*-
// d3402 · 问088 L044：长资料放在问句上方，问句放末尾（只调顺序，不加字）。混元是否更准须真模型复考，本演练只证顺序。
const L = require('./lib_d313x');
L.mutate({
  no_min: ['cloudfunctions/ai/ragsrc.js', 'f.length < LONG_MIN || ', ''],
  no_hook: ['cloudfunctions/ai/index.js', "fileInUser ? require('./ragsrc.js').userOf(qModel, fileBlock) : qModel;", "fileInUser ? qModel + fileBlock : qModel;"]
});
const R = require('../cloudfunctions/ai/ragsrc.js');
const big = '\n\n【用户上传的文件《a》，共 3 页。】\n' + '行'.repeat(2100);
const u = R.userOf('本月甲客户多少吨', big);
L.ok(u.indexOf('【用户上传的文件') === 0 && /【用户的问题】本月甲客户多少吨$/.test(u), '1 长资料在上、问句在末');
L.ok(u.length === big.replace(/^\s+/, '').length + '\n\n【用户的问题】本月甲客户多少吨'.length, '2 只调顺序：除前导空白和一个「问题」标签外一个字不加');
L.ok(R.userOf('问', '\n\n短资料') === '问\n\n短资料', '3 资料不够长：原样 问句＋资料');
L.ok(R.userOf('问', '') === '问', '4 没资料：只有问句');
process.env.AI_DOC_FIRST = '0';
L.ok(R.userOf('问', big) === '问' + big, '5 AI_DOC_FIRST=0 一键退回原顺序');
delete process.env.AI_DOC_FIRST;
const idx = L.src('cloudfunctions/ai/index.js');
// 合并后文件正文默认走 readFile 工具结果（fileTool），退回老写法（AI_FILE_IN_USER=1）时拼进问句：拼装统一在 userQ 一处走 userOf，八处调模型都只引 userQ
L.ok(idx.indexOf("const userQ0 = fileInUser ? require('./ragsrc.js').userOf(qModel, fileBlock) : qModel;") > 0 && idx.indexOf('const userQ = userQ0 + ') > 0 && (idx.match(/user: userQ \+ longTalk\(history, ctx\.m23\)/g) || []).length === 7 && idx.indexOf('q + fileBlock + longTalk(history') < 0 && idx.indexOf('user: q + longTalk(') < 0, '6 index.js 七处调模型的拼装（问1196-01 H05 金额双跑去掉第二次混元后由八处降为七处，问1305-157）都走 userOf（经 userQ 一处），无直拼（问197-3 3d49fc7e 预取成文一轮新增第 7 处 r9、问197 394e4c0cb 起问句先过错字表 qModel 共 8 处，同样只引 userQ；2026-10-24 问088 L342 3a61c44e：userQ ＝ userQ0 + 指定类型尾注，userOf 仍只在 userQ0 一处）');
L.done(__filename, { no_min: 1, no_hook: 1 });
