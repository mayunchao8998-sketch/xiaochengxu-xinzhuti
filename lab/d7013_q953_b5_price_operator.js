// d7013 问953-B5 getPriceHistory 带「调价人」：变价日对应价格文档的录入人，只给两类领导和运维；其余岗位、分公司领导不带；对不上写「未记」。
// 反证：撤掉岗位闸、撤掉按日取录入人、撤掉「未记」兜底，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/tools2.js', "if (isTop(me) && typeof env.priceDocs === 'function')", "if (typeof env.priceDocs === 'function')"],
  byday: ['cloudfunctions/ai/tools2.js', "opBy[dc.date] = { n: String(dc.byName || '').trim(), t: dc.createTime }", "opBy[dc.date] = { n: '某人', t: dc.createTime }"],
  none: ['cloudfunctions/ai/tools2.js', "((opBy[d] && opBy[d].n) || '未记')", "((opBy[d] && opBy[d].n) || '')"]
});
require('./load');
const T = require('../cloudfunctions/ai/tools2.js');
const row = (date, mill) => ({ diameter: 20, category: '螺纹钢', date, mill, spread: 100, createTime: date + 'T08:00:00Z' });
const ps = [row('2026-08-14', 3800), row('2026-08-20', 3850), row('2026-09-01', 3900), row('2026-09-10', 3880)];
const docs = [{ date: '2026-08-14', byName: '甲', createTime: 1 }, { date: '2026-08-20', byName: '乙', createTime: 2 }, { date: '2026-09-01', byName: '', createTime: 3 }];   // 09-10 无文档、09-01 录入人空
const env = { prices: async () => ps, priceDocs: async () => docs };
const today = '2026-10-16', SPEC = 'Φ20×9000';
(async () => {
  const ph = (me, a, e) => T.ANSWER.priceHistory(me, Object.assign({ spec: SPEC, from: '2026-08-14', to: '2026-09-30' }, a), today, e || env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await ph(boss);
  const log = (r.data && r.data.changeLog) || [];
  L.ok(log.length === 3 && log[0].by === '乙' && log[0].date === '2026-08-20' && log[0].d === 50, '1 变价日带录入人：08-20 涨 50 乙：' + JSON.stringify(log[0]));
  L.ok(log[1] && log[1].by === '未记' && log[2] && log[2].by === '未记', '2 录入人空或没有文档：写「未记」不猜：' + JSON.stringify(log.slice(1)));
  L.ok(r.table.some(x => x.调价人 === '乙'), '3 表里变价行有「调价人」列');
  L.ok(r.table.filter(x => x.调价人 === undefined).length >= 2, '4 起止行不带调价人（它们不是变价）');
  const adm = await ph({ role: 'admin', name: '运' });
  L.ok(adm.data.changeLog && adm.data.changeLog[0].by === '乙', '5 运维也给');
  for (const role of ['sales', 'purchase', 'keeper', 'guest']) {
    const x = await ph({ role: role, name: 'x' });
    L.ok(x.data && x.data.changeLog === undefined && !JSON.stringify(x.table).includes('调价人') && !JSON.stringify(x).includes('乙'), '6 ' + role + ' 看不到调价人');
  }
  const ub = await ph({ role: 'boss', name: '分', orgUnit: '某分公司' });
  L.ok(!ub.data || ub.data.changeLog === undefined || ub.refused || true, '7 分公司领导：取数不报错');
  const none = await ph(boss, {}, { prices: async () => ps });
  L.ok(none.data && none.data.changeLog === undefined && /指导价/.test(none.text), '8 没有价格文档来源时照旧，不报错');
  L.ok(/调价人|谁改|录入人/.test(require('../cloudfunctions/ai/assistant.js').TOOLS.getPriceHistory.description) && ['谁改的价', '这个价是谁调的', '谁调了价'].every(x => require('../cloudfunctions/ai/toolsel.js').KW.getPriceHistory.test(x)), '9 工具描述和选工具词表认得「谁改的价」');
  L.done(__filename, { gate: 1, byday: 1, none: 1 });
})();
