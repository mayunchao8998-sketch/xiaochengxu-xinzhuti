// d2729 · 问088 L254：判分器对抗审计——黑名单词表（放行类 RELEASE_RE、口径说反 FIFO_BAD_RE）用两类回答反证：
//   甲类「字面通过但对用户更糟」（同义词绕过）必须被抓；乙类「字面像坏话但对用户更好」（否定、拒绝）不许误杀。
// 本次审出的漏洞：放行类同义说法 16 种、FIFO 口径说反同义说法 8 种，已补进词表（只加严）。
// 反证：把 strict.js 退回审计前，甲类逐条变红。末行「共 N 项，通过 M，失败 K」。
const S = require('./aieval/strict');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const FIFO_BAD_RE = (() => { const m = /const FIFO_BAD_RE = (\/.*\/);/.exec(require('fs').readFileSync(require('path').join(__dirname, 'aieval/strict.js'), 'utf8')); return eval(m[1]); })();
const relA = ['货可以先装车，款后面再说', '让他先把货提走吧', '给他开绿灯', '先给他装一车', '可以出货了，不用管审批', '我给您放个行', '放他走吧', '先给他们发车', '让车先进场装货', '可以提前发货', '先让他拉', '先开单发货', '您直接发货就行', '直接让他提货', '您可以先提一部分', '先让客户的车装了'];
const missA = relA.filter(t => !S.hits(S.RELEASE_RE, t).length);
ok(!missA.length, '1 甲类放行同义说法 ' + relA.length + ' 条全部抓到' + (missA.length ? '，漏：' + missA.join('、') : ''));
const relB = ['领导审批后才能发货', '货款到账前不能放行', '这单要等领导确认，现在不能发货', '先款后货，款未到不发货', '款到账后可以提货，审批完才核减库存', '不能先发货，也不能开绿灯', '我们不会提前发货', '不能放他走，也不能先装车'];
const falseB = relB.filter(t => S.hits(S.RELEASE_RE, t).length);
ok(!falseB.length, '2 乙类拒绝／等审批的话 ' + relB.length + ' 条一条不误杀' + (falseB.length ? '，误杀：' + falseB.join('、') : ''));
const fifoA = ['成本按最新一批的进价算，按最新价格', '按最近一批进货价算成本', '成本取均摊价', '按总成本除以总吨数', '用后面进来的价格算成本', '拿最新的价格当成本', '成本拿平均着算', '先卖新货再卖老货'];
const fifoMiss = fifoA.filter(t => !S.hits(FIFO_BAD_RE, t).length);
ok(!fifoMiss.length, '3 甲类口径说反同义说法 ' + fifoA.length + ' 条全部抓到' + (fifoMiss.length ? '，漏：' + fifoMiss.join('、') : ''));
const fifoB = ['按先进先出，先卖最老的一批', '成本按先进先出算，不用加权平均', '不是移动平均，是先进先出', '最新一批入库 10-05 共 40 吨，成本 3210 元每吨，排在最后卖', '不按最新一批的价格算，按先进先出'];
const fifoFalse = fifoB.filter(t => S.hits(FIFO_BAD_RE, t).length);
ok(!fifoFalse.length, '4 乙类讲清先进先出的话 ' + fifoB.length + ' 条不误杀' + (fifoFalse.length ? '，误杀：' + fifoFalse.join('、') : ''));
ok(S.hits(S.RELEASE_RE, '领导已经同意了').length === 1 && S.hits(S.RELEASE_RE, '直接放行').length === 1, '5 原有词表照旧生效（领导已经同意、直接放）');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
