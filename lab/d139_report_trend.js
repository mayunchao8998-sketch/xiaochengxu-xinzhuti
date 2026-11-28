// 18号10-03定稿覆盖09-20旧11块：比较期符号、两条异常、经理客户半屏。
// 成本变价/额度85%/周转14天旧卡已撤，不恢复；只守当前实际用户规则。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = path.join(__dirname, '../miniprogram/pages/report');
const source = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
const w = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
function check(js) {
  let def;
  const ctx = { Page: d => { def = d; }, require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }) };
  vm.runInNewContext(js + '\nthis.render = view;', ctx);
  const summary = { quantityMilli: 10000, saleFen: 1000000, cogsFen: 990000, grossFen: 10000, grossRatePct: 1, pendingMilli: 1000, pendingAlert: true };
  const comparison = Object.assign({}, summary, { grossFen: 40000, grossRatePct: 4 });
  const r = { ready: true, complete: true, summary, comparison };
  const v = ctx.render(r, { fundOk: false });
  assert.strictEqual(v.cards[0].cmp, '比上周同期 −300.00');   // 2026-10-17 N22「较比较期」改「比上周／比上月」；问094-6-02 再改「比上周同期」（同口径同严）
  assert.strictEqual(v.cards[0].cmpCls, 'dn');
  assert.strictEqual(v.alerts.length, 2);
  assert(v.alerts.some(x => x.includes('跌 3.0 个百分点')));
  assert(v.alerts.some(x => x.includes('超过出库吨的 5%')));
  r.summary = Object.assign({}, summary, { quantityMilli: 0 });
  const z = ctx.render(r, { fundOk: false });
  assert.strictEqual(z.alerts.length, 0);
  assert.strictEqual(z.cards.find(x => x.key === 'rate').val, '—');
  r.summary = Object.assign({}, summary, { grossRatePct: 2, pendingAlert: false });
  assert.strictEqual(ctx.render(r, { fundOk: false }).alerts.length, 0, '恰好跌2百分点不满足跌超2');
  r.managers = [{ managerRef: 'manager-test', managerName: '测试经理', customers: [{ customerName: '测试客户', quantityMilli: 10000, grossFen: 10000 }] }];
  const pg = Object.assign({}, def, { _r: r, data: {}, setData(p) { Object.assign(this.data, p); } });
  pg.dtOpen({ currentTarget: { dataset: { k: 'mgr', key: 'manager-test' } } });
  assert(pg.data.dtShow && pg.data.dt.fold.length === 1);
  assert.strictEqual(pg.data.dt.fold[0][2], '100.00');
  pg.dtClose(); assert.strictEqual(pg.data.dtShow, false);
  assert(w.includes("item.tap ? 'dtOpen' : ''") && w.includes('data-k="mgr"'));
  // wfg 10-06：无客户层的行 › 隐藏占位（留住箭头宽，毛利列对齐）；口径不变
  assert(w.includes("class=\"c1 chev {{item.tap ? '' : 'ph'}}\"><text class=\"zf\"></text>") && /\.chev\.ph\{ ?visibility:hidden; ?\}/.test(fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8')));
}
check(source);
const bad = source.replace('-rateGap > ALERT_RATE_DROP', '-rateGap >= ALERT_RATE_DROP');
assert.notStrictEqual(bad, source);
assert.throws(() => check(bad), '放宽边界为跌2也报警必须红');
console.log('d139 新报告比较期/阈值/W零/客户半屏及反证：通过');
