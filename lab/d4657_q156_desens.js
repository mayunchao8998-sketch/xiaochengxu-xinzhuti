// -*- coding: utf-8 -*-
// d4657 · 问156 去敏样本库：cloudfunctions/ai/desens.js 的去敏、别名一致、字段白名单、JSONL 导出，每类残留都带撤修反证。
// 判什么：①电话、证件号、车牌、openid、邮箱、银行卡、统一社会信用代码整串去掉，不留片段；②人名／客户／单位换代号，同一条里同名同号、不同名不同号；
//   ③金额（元、万元）换档位，元/吨单价与吨数保留；④样本只留白名单字段（不带 openid、user、_id）；⑤residue 对干净样本为空、对脏样本报出；
//   ⑥JSONL 只导判对／部分对且有人工答案、非留出卷、无残留的，不含模型原答；⑦反证：撤掉任一类去敏，residue 必须报出对应残留。末行「共 N 项，通过 M，失败 K」。
'use strict';
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const CF = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const rq = m => m.charAt(0) === '.' ? require(path.join(CF, m)) : require(m);
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, rq); return m.exports; };
const src = fs.readFileSync(path.join(CF, 'desens.js'), 'utf8');
const D = load(src);
const names = { person: ['张三', '李四'], customer: ['太原鑫达建材'], unit: ['建投物贸公司'] };
const OPEN = 'oAbCdEfGhIjKlMnOpQrStUvWxYz1';
const log = {
  q: '张三问：太原鑫达建材晋A12345 司机 13812345678，身份证 140102199001011234，邮箱 zs@example.com，信用代码 91140100MA0ABCDE1X，卡 6222021234567890123，账号 ' + OPEN + '，欠款 85,000 元，螺纹25 共 30.500 吨，单价 3,250 元/吨，建投物贸公司',
  role: 'sales', openid: OPEN, user: '张三', _id: 'x1',
  tools: [{ name: 'pages/stock/q', args: { c: '太原鑫达建材', who: '李四' } }],
  modelAnswer: '李四：太原鑫达建材合计 320 万元', humanAnswer: '合计 320 万元，余 12.000 吨，李四经手', verdict: '对', tags: ['库存'], day: '2026-10-31', guardVer: 'v7', model: 'hunyuan'
};
const S = D.toSample(log, names), js = JSON.stringify(S);
ok(D.residue(S, names).length === 0, '1 综合样本去敏后 residue 为空：' + D.residue(S, names).join('、'));
ok(!/13812345678|140102199001011234|zs@example|91140100MA0|6222021234567890123|晋A12345|oAbCdEf/.test(js), '2 电话、证件号、邮箱、信用代码、卡号、车牌、openid 整串不留');
ok(S.q.indexOf('〔电话〕') >= 0 && S.q.indexOf('〔车牌〕') >= 0 && S.q.indexOf('〔卡号〕') >= 0, '3 换成占位词（电话、车牌、卡号）');
ok(S.q.indexOf('〔人员A〕') >= 0 && S.humanAnswer.indexOf('〔人员B〕') >= 0 && S.q.indexOf('〔客户甲〕') >= 0 && S.tools[0].args.c === '〔客户甲〕' && S.tools[0].args.who === '〔人员B〕', '4 同名同号、异名异号（问句、答案、工具参数一致）');
ok(S.q.indexOf('30.500 吨') >= 0 && S.q.indexOf('3,250 元/吨') >= 0 && S.humanAnswer.indexOf('12.000 吨') >= 0, '5 吨数与元/吨单价保留');
ok(/1～10 万元/.test(S.q) && /100～1000 万元/.test(S.humanAnswer) && !/85,000|320 万元/.test(js), '6 金额换档位，不留精确数');
ok(!/openid|"user"|_id|pages/.test(js) && S.tools[0].name === 'q', '7 样本只带白名单字段，工具名只留最后一段（不带页面路径）');
ok(!('openid' in S) && !('user' in S) && !('_id' in S), '7b 不带 openid、user、_id');
const dirty = { q: '电话 13812345678 车牌 晋A12345 欠 85,000 元 张三', humanAnswer: '' };
const hit = D.residue(dirty, names);
ok(['电话', '车牌', '精确金额', '名字:person'].every(x => hit.indexOf(x) >= 0), '8 residue 对脏样本报出：' + hit.join('、'));
const good = D.toSample(Object.assign({}, log), names), bad1 = D.toSample(Object.assign({}, log, { verdict: '错' }), names), ho = D.toSample(Object.assign({}, log, { holdout: true }), names), noH = D.toSample(Object.assign({}, log, { humanAnswer: '' }), names);
const jl = D.toJsonl([good, bad1, ho, noH], '守则').split('\n').filter(Boolean);
ok(jl.length === 1 && !jl[0].indexOf('modelAnswer') >= 0 && jl[0].indexOf('320 万元') < 0, '9 JSONL 只导判对且有人工答案的非留出卷，不含模型原答');
ok(JSON.parse(jl[0]).messages.length === 3 && JSON.parse(jl[0]).messages[2].content === good.humanAnswer, '9b 每行三条消息，assistant 是人工答案');
ok(D.toJsonl([Object.assign({}, good, { q: '电话 13812345678' })], '').length === 0, '10 带残留的样本不导出');
const cases = [
  ['电话', ".replace(PHONE, '〔电话〕')", '电话'], ['车牌', ".replace(PLATE, '〔车牌〕')", '车牌'], ['证件号', ".replace(IDCARD, '〔证件号〕')", '〔证件号〕'],
  ['openid', ".replace(OPENID, '〔账号〕')", '半截打码'], ['邮箱', ".replace(EMAIL, '〔邮箱〕')", '半截打码'], ['金额档位', ".replace(MONEY, (m, n, u) =>", '精确金额']
];
cases.forEach(c => {
  let m = src;
  if (c[0] === '金额档位') m = src.replace("t = t.replace(MONEY, (m, n, u) => {", "t = t.replace(/(?!x)x/, (m, n, u) => {");
  else m = src.replace(c[1], '');
  const R = load(m); const s2 = R.toSample(log, names); const h = R.residue(s2, names);
  ok(m !== src && (c[2].charAt(0) === '〔' ? s2.q.indexOf(c[2]) < 0 && S.q.indexOf(c[2]) >= 0 : h.indexOf(c[2]) >= 0), '11 撤修反证：撤掉「' + c[0] + '」去敏后 ' + (c[2].charAt(0) === '〔' ? '占位词 ' + c[2] + ' 消失（身份证号仍被卡号规则兜住）' : 'residue 报出 ' + c[2]));
});
{
  const m = src.replace("t = replaceNames(t, names, alias);", ""), R = load(m), h = R.residue(R.toSample(log, names), names);
  ok(m !== src && h.some(x => x.indexOf('名字') === 0), '11 撤修反证：撤掉人名／客户替换后 residue 报出名字');
}
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
