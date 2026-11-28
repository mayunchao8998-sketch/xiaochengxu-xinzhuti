// d3092 · 2026-10-19 问088 L159 技能包三层（平时只带元数据一行）／L176 摘要在回答返回后顺带写／L177 对话只带单号简称／L180 会话存档可重放
// 撤修反证：元数据缺一行、不写摘要、历史带原文、不抠单号、重放带随机量，套件必须变红
const K = require('./d3090_common');
const { ok } = K;
const fake = require('./_n15_fake.js');
async function suite(rep) {
  const SK = K.load('cloudfunctions/ai/skills.js', rep && rep.skills ? { replace: rep.skills } : undefined);
  const H = K.load('cloudfunctions/ai/history.js', rep && rep.hist ? { replace: rep.hist } : undefined);
  const boss = { _openid: 'oA', role: 'boss' }, sales = { _openid: 'oS', role: 'sales' };
  // L159
  const m = SK.meta(boss);
  ok('1', m.length === 2 && m.every(x => x.desc && x.desc.length <= 24 && x.desc.indexOf('\n') < 0), '159-1 领导可见 ' + m.map(x => x.id).join('、') + '，每个只有一行元数据（≤24 字）');
  ok('2', SK.meta(sales).map(x => x.id).join() === 'planDraft' && JSON.stringify(SK.meta(boss)).indexOf('一、') < 0, '159-2 按岗位给目录且不带规则正文');
  ok('3', SK.load(boss, {}).skip === 'none' && SK.load(boss, { skill: 'weekly' }).text.indexOf('一、') > 0, '159-3 没点名不加载，点名才给正文');
  // L176 / L177 / L180
  const c = fake();
  const d = i => ({ text: '第' + i + '次：单 TH-100' + i + ' 已核对，另见 SJTH-7。\n明细略', steps: [{ tool: 'getOutbound', denied: false, n: 2 }], fups: [{ t: '看明细', q: '明细' }], readAt: '09:40' });
  for (let i = 1; i <= 8; i++) await H.save(c, boss, 'sidA00001', '第' + i + '个问题关于三级螺纹还剩多少吨请回答', d(i));
  const sum = await H.sumGet(c, boss, 'sidA00001');
  ok('4', sum && sum.n === 8 && sum.block.indexOf('早前对话摘要') === 1 && sum.dropped > 0, '176-1 回答存档时顺带写好摘要：n=' + (sum && sum.n) + ' dropped=' + (sum && sum.dropped));
  ok('5', (await H.sumGet(c, sales, 'sidA00001')) === null && !('sum' in (await H.get(c, boss, 'sidA00001'))), '176-2 摘要按账号隔离，histGet 返回里不多出字段');
  const sess = await H.get(c, boss, 'sidA00001');
  ok('6', sess.turns[0].refs.join() === 'TH-1001,SJTH-7', '177-1 每轮存下单号简称：' + sess.turns[0].refs.join());
  const lite = H.liteHistory(sess.turns);
  ok('7', lite.length === 12 && lite.every(x => x.role === 'user' || (x.content.indexOf('已核对') < 0 && x.content.indexOf('明细略') < 0)) && lite[1].content.indexOf('TH-1003') > 0, '177-2 轻量历史只带单号简称不带回答原文（' + JSON.stringify(lite).length + ' 字 vs 原文 ' + JSON.stringify(sess.turns).length + '）');
  const r1 = H.replay(sess), r2 = H.replay(JSON.parse(JSON.stringify(sess)));
  ok('8', r1.digest === r2.digest && r1.items.length === 16 && r1.items[1].tools.join() === 'getOutbound', '180-1 同一份存档重放两次指纹一致：' + r1.digest);
  const sess2 = JSON.parse(JSON.stringify(sess)); sess2.turns[3].text += '改';
  ok('9', H.replay(sess2).digest !== r1.digest, '180-2 存档内容变了重放指纹跟着变');
}
(async () => {
  console.log('\n【d3092】L159 技能元数据／L176 后台摘要／L177 单号简称／L180 存档重放');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('元数据缺 desc', suite, { skills: [{ from: "desc: '对账：只讲差异，动作由用户点按钮', ", to: '' }] });
  await K.rev('不写摘要', suite, { hist: [{ from: "turns, sum: sumOf(turns), concl:", to: "turns, concl:" }] });
  await K.rev('轻量历史带原文', suite, { hist: [{ from: "'（上一轮答过，涉及单号：' + refs.join('、') + '；要看内容请重新查）'", to: "clip(t && t.text, 4000)" }] });
  await K.rev('不抠单号', suite, { hist: [{ from: "refs: refsOf(d && d.text),   // L177", to: "refs: []," }] });
  await K.rev('重放带随机量', suite, { hist: [{ from: "const digest = require('crypto').createHash('sha256').update(JSON.stringify(items))", to: "const digest = require('crypto').createHash('sha256').update(JSON.stringify(items) + Math.random())" }] });
  K.done('d3092');
})();
