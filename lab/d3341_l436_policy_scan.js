// d3341 · 问088 L436 制度偏离扫描：近 7 天出库单对照制度，只列不改，不调模型
// 反证：先款后货判定放宽、窗口放宽、转给运维改了单据、客户端键被信、闸放给分公司领导、页面不挂，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  prepay: ['cloudfunctions/api/policyscan.js', "o.payMode !== 'credit' && o.payTerm !== 'credit' && o.payStatus !== 'paid'", "o.payStatus !== 'paid'"],
  days: ['cloudfunctions/api/policyscan.js', 'const DAYS = 7;', 'const DAYS = 30;'],
  gate: ['cloudfunctions/api/index.js', 'function polOk(me) { return !!me && isActive(me) && isBoss(me) && (!unitScope(me) || me._bookView === true); }', 'function polOk(me) { return !!me && isActive(me); }'],
  trust: ['cloudfunctions/api/index.js', "return y.key === key; })[0];   // 只认服务端现算出来的偏离项", "return true; })[0];   // 只认服务端现算出来的偏离项"],
  page: ['miniprogram/pages/opsfix/patrol.js', "api.call('qPolicyScan', {})", "api.call('qOpsHealth', {})"],
  mine: ['miniprogram/pages/mine/index.js', "p === 'patrol' ? !this.data.isBoss", "p === 'patrol' ? false"]
});
const S = require('../cloudfunctions/api/policyscan.js');
const V = require('../miniprogram/pages/opsfix/patrolview.js');
const od = (id, extra) => Object.assign({ _id: id, showCode: 'JH-' + id, mode: 'out', date: '2026-10-22', party: '某某钢构', payMode: 'prepay', payStatus: 'paid', items: [{ spec: 'x', weight: 40, salePrice: 4000 }] }, extra || {});
const orders = [
  od('a', { payStatus: 'unpaid', opTime: '14:05' }),
  od('b', { logs: [{ act: '批准修改', note: '吨数：40.000→38.000' }] }),
  od('c', { payMode: 'credit', payStatus: 'unpaid' }),
  od('d', { payStatus: 'unpaid', voided: true }),
  od('e', { payStatus: 'unpaid', mode: 'in' }),
  od('f', { payStatus: 'unpaid', date: '2026-10-10' }),
  od('g', { logs: [{ act: '批准修改', note: '车牌号：A→B' }] })];
const r = S.scan(orders, { today: '2026-10-23', handled: { pol_b_qty: 'seen' } });
L.ok(r.rows.map(x => x.key).join() === 'pol_a_prepay,pol_b_qty', '1 只列近 7 天出库单的偏离：先款后货未收款、审批后改数量；授信、作废、入库、7 天前、改车牌都不进：' + r.rows.map(x => x.key));
L.ok(r.rows[0].level === 'high' && r.rows[1].level === 'mid' && r.cells.high === 1 && r.cells.mid === 1 && r.cells.low === 0, '2 高排前中在后，分级计数');
L.ok(r.cells.todo === 1 && r.cells.done === 1 && r.rows[1].state === 'seen', '3 待处理＝没标记的，已处理＝标记已看或转运维的');
L.ok(r.rows[0].milli === 40000 && r.rows[0].fen === 16000000 && r.rows[0].recvFen === 0, '4 吨按毫吨、货款按分整数，未回款已收为 0');
L.ok(S.scan([od('h', { payStatus: 'paid' })], { today: '2026-10-23' }).rows.length === 0 && S.scan(null, {}).cells.todo === 0, '5 已回款不是偏离；空输入不炸');
const v = V.view({ days: 7, cells: r.cells, rows: r.rows });
L.ok(v.top.map(c => c.k + c.v).join() === '待处理（项）1,已处理（项）1' && v.cells.map(c => c.k).join() === '高（项）,中（项）,低（项）' && v.rows[0].sub === 'JH-a　某某钢构　10-22' && v.rows[0].lv === '高' && !v.none, '6 页面数格标签带单位、行副标题不用「·」');
const sh = V.sheetOf({ rows: r.rows }, 'pol_a_prepay');
L.ok(sh.rule === '先款后货' && sh.act === '10-22 14:05　出库　某某钢构' && sh.cells.map(c => c.k + '=' + c.v).join('|') === '出库（吨）=40.000|已收款（元）=0.00|货款（元）=160,000.00', '7 半屏：制度、操作、三数格（吨 3 位、元 2 位加千分位）：' + sh.cells.map(c => c.v));
L.ok(V.view({ cells: {}, rows: [] }).none === true && V.sheetOf({ rows: [] }, 'x') === null && V.yuan(-123456) === '-1,234.56', '8 无偏离给「无偏离」；找不到的键给 null；负数元');
const ix = L.src('cloudfunctions/api/index.js');
const seg = ix.slice(ix.indexOf('const POLSCAN'), ix.indexOf('// 2026-10-23 问088 L437'));
L.ok(/function polOk\(me\) \{ return !!me && isActive\(me\) && isBoss\(me\) && \(!unitScope\(me\) \|\| me\._bookView === true\); \}/.test(seg), '9 只运维和公司领导（分公司领导不给；问1300-05 起切账视图才放行，问1305-155）');
L.ok(/return y\.key === key; \}\)\[0\];/.test(seg) && /只认服务端现算/.test(seg), '10 标记只认服务端现算的偏离项');
L.ok(!/collection\(ORDERS\)|\.update\(|callAI|hunyuan|agentSystem/i.test(seg) && /collection\('recon_exceptions'\)\.doc\(key\)\.set/.test(seg) && /status: 'logged'/.test(seg), '11 只写 recon_exceptions（logged，不进待办），不碰单据、不调模型、没有自动纠正');
L.ok(/case 'qPolicyScan':/.test(ix) && /case 'markPolicy':/.test(ix) && /markPolicy: 'safe'/.test(L.src('shared/writegate.js')) && /"patrol"/.test(L.src('miniprogram/app.json')), '12 动作和页面已登记');
const js = L.src('miniprogram/pages/opsfix/patrol.js'), wx = L.src('miniprogram/pages/opsfix/patrol.wxml'), css = L.src('miniprogram/pages/opsfix/patrol.wxss').split('问088 L436')[1] || '';
L.ok(/guardPage\(\['admin', 'boss'\]\)/.test(js) && /api\.call\('qPolicyScan'/.test(js) && /markPolicy/.test(js) && /p === 'patrol' \? !this\.data\.isBoss/.test(L.src('miniprogram/pages/mine/index.js')) && /data-p="patrol"/.test(L.src('miniprogram/pages/mine/index.wxml')), '13 页面守卫、两接口、「我的」入口（运维与领导）');
L.ok(/标记已看/.test(wx) && /转给运维/.test(wx) && !/自动纠正|一键处理/.test(wx) && /制度偏离扫描/.test(wx) && /<sheet neutral="\{\{true\}\}" show="\{\{shShow\}\}"/.test(wx), '14 半屏只有「标记已看」「转给运维」，没有自动纠正');
L.ok(!/·/.test(wx) && /\.lite \.pl-b/.test(css) && /\.lite \.pl-b\.ce/.test(css) && /min-height:104rpx/.test(css), '15 不用「·」串数；.lite 降级帧；行热区 ≥88rpx');
const sp = (css.match(/(?:margin|padding|min-height|gap|width)\s*:[^;}]*/g) || []).join(' ').match(/(\d+)rpx/g) || [];
L.ok(sp.length >= 6 && sp.every(x => parseInt(x, 10) % 8 === 0), '16 间距 8 的倍数：' + sp.join());
L.done(__filename, { prepay: 1, days: 1, gate: 1, trust: 1, page: 1, mine: 1 });
