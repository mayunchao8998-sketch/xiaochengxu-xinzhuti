// d1994 · G20 缺货丢单（只估算错过的毛利，取不到写暂不可用）
const { F, ok, run, day } = require('./remind_h');
const S = 'Φ18×9000';
const iq = o => [Object.assign({ spec: S, n: 3, milli: 45000, availableMilli: 0, avgMarginFenPerTon: 4000 }, o || {})];
const suite = async R => {
  const g = R.build({ inquiries: iq() }, 'boss').items.filter(x => x.id === 'G20')[0];
  ok(g && g.title === S + ' 缺货，有询价没接住' && !/笔/.test(g.title) && g.grid.map(c => c.v).join() === '3,45,1,800.00' && g.grid.map(c => c.label).join() === '询价（笔）,缺口（吨）,错过毛利（元）' && g.grid[2].tag === '估算', '1 3 笔询价缺口 45 吨，按均毛利 40/吨错过 1,800（估算）（实得 ' + (g && g.grid.map(c => c.v)) + '）');
  ok(g && g.source === '询价 3 笔 × 近 30 天同规格均毛利 40/吨', '2 出处（实得 ' + (g && g.source) + '）');
  const gc = R.build({ inquiries: iq({ code: 'XJ-0914' }) }, 'boss').items[0], pc = R.build({ inquiries: iq({ code: 'XJ-0914' }) }, 'purchase').items[0];
  ok(gc && gc.source === '询价 XJ-0914 起 × 近 30 天同规格均毛利 40/吨' && pc && pc.source === '询价 XJ-0914 起 · 缺口 45 吨 · 可用库存不足', '2b 出处带询价单号：「询价 XJ-0914 起 × …」（实得 ' + (gc && gc.source) + '）');
  ok(gc.advice === '去补货' && gc.action === 'restock' && !/看测算/.test(JSON.stringify(gc)) && gc.srcShort === '补货缺口 45 吨 × 近 30 天均毛利 40/吨', '2c 公司领导看到的按钮也是「去补货」（不保留「看测算」），精简卡出处「补货缺口 45 吨 × 近 30 天均毛利 40/吨」（实得 ' + gc.advice + '；' + gc.srcShort + '）');
  const lq = R.liveInquiries(F.orders(), [F.plan('P9', 'pending', 200, 950, 5), F.plan('P8', 'pending', 50, 950, 0)], F.prices(), '2026-10-15', day('2026-10-15'));
  ok(lq && lq.length === 1 && lq[0].code === 'FA-P8' && lq[0].n === 2, '2d 实时询价取该规格最早一张待审计划的方案号（P8 比 P9 早）作询价单号（实得 ' + (lq && lq[0] && lq[0].code) + '）');
  const na = R.build({ inquiries: iq({ avgMarginFenPerTon: null }) }, 'boss').items[0];
  ok(na && na.grid[2].v === '暂不可用' && na.missFen === null && !na.grid[2].tag, '3 取不到均毛利写「暂不可用」，不编（实得 ' + (na && na.grid[2].v) + '）');
  ok(R.build({ inquiries: iq({ availableMilli: 52000, milli: 45000 }) }, 'boss').items.length === 0, '4 库存够（可用 52 吨）不提醒');
  const p = R.build({ inquiries: iq() }, 'purchase').items[0];
  ok(p && p.grid.map(c => c.label).join() === '询价（笔）,缺口（吨）' && p.action === 'restock' && p.advice === '去补货' && !/毛利/.test(JSON.stringify(p)), '5 采购岗只见询价/缺口、建议去补货，没有毛利金额（实得 ' + (p && p.grid.map(c => c.label)) + '）');
  ok(R.build({ inquiries: iq() }, 'sales').items.length === 0, '6 业务经理不看');
  ok(R.build({}, 'boss').na.indexOf('G20') >= 0 && R.build({}, 'purchase').na.indexOf('G20') >= 0 && R.build({ inquiries: [] }, 'boss').na.indexOf('G20') < 0, '7 询价事实没取到：整项写暂不可用；取到了但没缺口：不写');
};
run('d1994 G20', suite, [
  ['公司领导按钮不是去补货', "advice: '去补货', action: 'restock', restockSpec", "advice: '看测算', action: 'calc', restockSpec"],
  ['询价单号取最晚', 'at < w.codeAt', 'at > w.codeAt'],
  ['缺口为 0 也提醒', 'if (gap <= 0) return;', ''],
  ['取不到毛利也编数', 'const mg = isI(q.avgMarginFenPerTon) ? q.avgMarginFenPerTon : null;', 'const mg = isI(q.avgMarginFenPerTon) ? q.avgMarginFenPerTon : 4000;'],
  ['没取到也不标暂不可用', "&& !Array.isArray(inp.inquiries)) res.na.push('G20');", '&& false) res.na.push(\'G20\');'],
  ['采购岗看到毛利', "const money_ = role === 'purchase' ? null :", 'const money_ ='],
]);
