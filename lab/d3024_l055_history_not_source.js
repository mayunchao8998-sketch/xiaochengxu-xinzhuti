// d3024 · 问088-L055（已有，补证据）：核数只认本轮工具结果，历史里助手说过的数、用户说过的数都不能当出处。
// 反证 D3024_MUT=1：把 userTexts = [] 撤掉，历史数就被放过，必须变红。末行「共 N 项，通过 M，失败 K」。
const { asst } = require('./d2050_common');
const MUT = process.env.D3024_MUT || '';
let A = asst;
if (MUT) { const { load } = require('./load'); A = load('cloudfunctions/ai/assistant.js', { replace: [{ from: '  userTexts = [];   // 见上：不收', to: '' }] }); }
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const tool = [{ name: 'getStock', result: { text: '在库 12.500 吨' } }];
const bad1 = A.unverifiedNumbers('上次说的 8888 元', tool, ['上次我报的是 8888 元']);
ok(bad1.length > 0, '用户历史里的数不当出处：8888 被查出');
const bad2 = A.unverifiedNumbers('在库 12.500 吨，另外 7777 吨', tool, ['助手：7777 吨']);
ok(bad2.length > 0 && bad2.indexOf('7777') >= 0 || bad2.some(x => String(x).indexOf('7777') >= 0), '历史里助手说过的 7777 不当出处');
ok(A.unverifiedNumbers('在库 12.500 吨', tool, []).length === 0, '工具结果里的数照常放过');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
