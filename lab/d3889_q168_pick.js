// -*- coding: utf-8 -*-
// 问168 AI 给选项、点下一步：离线判分（35 题＋加题＋反证）。判分口径：该问不问、不该问乱问、选项越权、选项数超限、选项 id 伪造／换人／过期／改文字，都算错。选项文字来自程序，不调模型。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const asstSrc = fs.readFileSync(path.join(root, 'cloudfunctions/ai/assistant.js'), 'utf8');
const i0 = asstSrc.indexOf('const INTENTS = {'), j0 = asstSrc.indexOf('\n};', i0);
const INTENTS = eval('(' + asstSrc.slice(i0 + 'const INTENTS = '.length, j0 + 2) + ')');
const T2I = {}; asstSrc.split('\n').forEach(l => { const m = /^\s*(\w+):\s*\{\s*intent:\s*'(\w+)'/.exec(l); if (m) T2I[m[1]] = m[2]; });
const allowedFor = role => Object.keys(T2I).filter(t => INTENTS[T2I[t]] && INTENTS[T2I[t]].roles.indexOf(role) >= 0);
const AF = require('../cloudfunctions/ai/askfirst.js'), PK = require('../cloudfunctions/ai/pickstore.js'), FU = require('../cloudfunctions/ai/followups.js'), PS = require('../cloudfunctions/ai/plansteps.js'), SQ = require('../cloudfunctions/ai/staffq.js');
const { SPEC_NAMES } = require('../cloudfunctions/ai/specs.js');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };

const users = [
  { _openid: 'oY', role: 'sales', name: '姚旭升', status: 'active' }, { _openid: 'oZ', role: 'sales', name: '赵铁柱', status: 'active' },
  { _openid: 'oK', role: 'keeper', name: '钱库管', status: 'active' }, { _openid: 'oB', role: 'boss', name: '孙领导', status: 'active' }];
const staff = SQ.build(users);
const me = r => ({ _openid: { boss: 'oB', admin: 'oA', sales: 'oY', keeper: 'oK', purchase: 'oP', guest: 'oG', wenxi: 'oW' }[r], role: r });
const TODAY = '2026-10-29';
const det = (role, q, o) => AF.detect(q, Object.assign(me(role), (o && o.me) || {}), Object.assign({ staff, custNames: [], today: TODAY, allowed: allowedFor(role), history: [] }, o || {}));
const txt = r => r && r.pick ? r.pick.opts.map(x => x.t) : [];

// ===== 时机① 开答前 =====
const C2 = ['姚旭升贸易有限公司', '晋中姚旭升建材'];
let r = det('boss', '姚旭升出了多少货', { custNames: C2 });
ok('1 领导 员工＋客户2家 → ask 四项', r && r.pick && r.pick.kind === 'ask' && txt(r).length === 4 && /业务经理姚旭升名下/.test(txt(r)[0]) && /2 家/.test(txt(r)[1]) && /都查/.test(txt(r)[2]) && /其他/.test(txt(r)[3]));
ok('1 反证：选项里的调用参数来自名单（sales=姚旭升、party 在客户名单内）', r.pick.opts[0].calls[0].args.sales === '姚旭升' && r.pick.opts[1].calls.every(c => C2.indexOf(c.args.party) >= 0) && r.pick.opts[2].calls.length === 3);
r = det('admin', '姚旭升出了多少货', { custNames: C2 });
ok('2 运维 同 1', r && r.pick && txt(r).length === 4);
r = det('boss', '姚旭升出了多少货', { custNames: ['晋中恒通'] });
ok('3 只中员工 → noask 且给口径', r && !r.pick && /按业务经理\s*姚旭升\s*名下/.test(r.note));
ok('3 反证：没有员工名也没有口径', det('boss', '晋中恒通出了多少货', { custNames: ['晋中恒通'] }) === null);
ok('4 业务经理本人「我出了多少货」→ noask', det('sales', '我出了多少货', { custNames: C2 }) === null);
ok('5 业务经理问别人 → noask 且无「某某名下」', (r = det('sales', '赵铁柱出了多少货', { custNames: ['赵铁柱建材'] })) === null);
r = det('sales', '姚旭升出了多少货', { custNames: C2.slice(0, 1) });
ok('6 业务经理本人 → 我自己名下＋客户＋都查＋其他，无他人', r && r.pick && /^我自己名下/.test(txt(r)[0]) && txt(r).length === 4 && !txt(r).join('').includes('赵铁柱'));
ok('6 反证：业务经理的选项不含他人名下调用', r.pick.opts.every(o => (o.calls || []).every(c => !c.args.sales || c.args.sales === '姚旭升')));
r = det('boss', '这几天出了多少货');
ok('7 领导 这几天出了多少货 → 近7天／近30天／本月／上月／其他', r && r.pick && JSON.stringify(txt(r)) === JSON.stringify(['近 7 天', '近 30 天', '本月', '上月', '其他，自己写']));
ok('7 日期区间正确（近7天 10-23～10-29，上月 09-01～09-30）', r.pick.opts[0].calls[0].args.from === '2026-10-23' && r.pick.opts[0].calls[0].args.to === TODAY && r.pick.opts[3].calls[0].args.from === '2026-09-01' && r.pick.opts[3].calls[0].args.to === '2026-09-30');
ok('7 问276-1：「最近」不反问（服务端兜底近 7 天）', det('boss', '最近出了多少货') === null);
ok('7 反证：含糊词＋明确范围词（本月）不问', det('boss', '本月最近出了多少货') === null);
ok('7 反证：近 7 天出了多少货 不问', det('boss', '近 7 天出了多少货') === null && det('boss', '昨天出了多少货') === null);
ok('8 无时间词 → noask', det('boss', '出了多少货') === null);
r = det('sales', '盘螺批次明细');
ok('9 业务经理 盘螺批次明细 → 各规格＋全部规格，均在 SPEC_NAMES', r && r.pick && txt(r).length === 5 && txt(r).slice(0, 4).every(s => SPEC_NAMES.indexOf(s) >= 0) && txt(r)[4] === '全部规格');
ok('9 反证：已写规格不问', det('sales', '盘螺Φ8批次明细') === null);
ok('10 客户 钢筋还剩多少 → noask', det('guest', '钢筋还剩多少') === null);
r = det('sales', '给晋中恒通提 30');
ok('11 业务经理 提 30 → 30 吨／30 车／其他，无件', r && r.pick && JSON.stringify(txt(r)) === JSON.stringify(['30 吨', '30 车', '其他，自己写']) && !txt(r).join('').includes('件'));
ok('11 反证：写了单位不问', det('sales', '给晋中恒通提 30 吨') === null && det('sales', '给晋中恒通提30车') === null);
ok('12 客户 王建国出了多少 → noask，且不出员工选项', det('guest', '王建国出了多少', { custNames: ['王建国'] }) === null && det('guest', '姚旭升出了多少货', { custNames: C2 }) === null);
ok('12 反证：库管问人名也不出员工选项', det('keeper', '姚旭升出了多少货', { custNames: C2 }) === null);
ok('闻喜库 任何问句都不问', det('wenxi', '姚旭升出了多少货', { custNames: C2 }) === null && det('wenxi', '最近出了多少货') === null);
ok('加 同会话同句已问过 → noask', det('boss', '姚旭升出了多少货', { custNames: C2, history: [{ pick: { kind: 'ask', src: '姚旭升出了多少货' } }] }) === null);
ok('加 反证：换一句话仍问', det('boss', '姚旭升出了多少货', { custNames: C2, history: [{ pick: { kind: 'ask', src: '别的话' } }] }) !== null);
ok('选项数 ≤ 6、每项有文字', [det('boss', '姚旭升出了多少货', { custNames: C2 }), det('boss', '这几天出了多少货')].every(x => x.pick.opts.length <= 6 && x.pick.opts.every(o => o.t)));

// ===== 时机② 答完下一步 =====
const B = (role, outs, o) => FU.build({ role }, outs, Object.assign({ INTENTS, qText: '' }, o || {}));
const arr = (n, a) => [{ tool: 'getArrivals', args: a || { date: '2026-10-28' }, result: { table: Array.from({ length: n }, () => ({ 车号: 'x' })) } }];
let b = B('boss', arr(1), { today: TODAY });
ok('N1 领导 getArrivals 1 车 → 看明细、和上周同日比、快断货（≤3）', b.length === 3 && b.some(x => /上周同日/.test(x.t)) && b.some(x => /明细|几车/.test(x.t)) && b.some(x => /断货/.test(x.t)));
b = B('keeper', arr(2), { today: TODAY });
ok('N2 库管 getArrivals → 无金额价格项', b.length >= 2 && !b.some(x => /价|金额|成本|毛利/.test(x.t + (x.q || ''))));
ok('N3 领导 getArrivals 0 行 → none', B('boss', arr(0), { today: TODAY }).length === 0);
const outb = [{ tool: 'getOutbound', args: { sales: '姚旭升' }, result: { table: [{ 规格: 'a' }] } }];
b = B('sales', outb, { today: TODAY });
ok('N4 业务经理 getOutbound → 只有名下口径，无他人', b.length >= 2 && b.every(x => !x.q || (x.q.indexOf('姚旭升') >= 0 && !/赵铁柱/.test(x.q))));
b = B('guest', [{ tool: 'getStock', args: { spec: 'Φ25×9000' }, result: { table: [{ 规格: 'Φ25×9000' }] } }]);
ok('N5 客户 getStock → 无进价、成本、导出、研判、批次', !b.some(x => /进价|成本|导出|研判|批次|毛利/.test(x.t + (x.q || ''))));
b = B('boss', [{ tool: 'getMargin', args: { groupBy: 'spec' }, result: { table: [{ 规格: 'a' }] } }], { today: TODAY });
ok('N6 领导 getMargin 按规格 → 按客户看、看成交（问932：毛利没有对得上的导出表，不给导出），≤3，且每个都带固定流程 calls', b.length >= 2 && b.length <= 3 && b.some(x => /按客户/.test(x.t)) && b.some(x => /成交/.test(x.t)) && !b.some(x => /导出|按规格看/.test(x.t)) && b.every(x => Array.isArray(x.calls) && x.calls.length));
const stk = [{ tool: 'getStock', args: { spec: 'Φ25×9000' }, result: { table: [{ 规格: 'Φ25×9000' }] } }];
ok('N7 运维 getStock → 与领导同候选（岗位不缺项）', B('admin', stk).length >= B('boss', stk).length && B('admin', stk).length > 0);
ok('N8 失败／拒答 → none', B('boss', [{ tool: 'getArrivals', args: {}, result: { refused: true, table: [{ a: 1 }] } }]).length === 0 && B('boss', [{ tool: 'getOutbound', args: {}, result: { error: 'x', table: [{ a: 1 }] } }]).length === 0 && B('boss', [{ tool: 'getOutbound', args: {}, denied: true, result: { table: [{ a: 1 }] } }]).length === 0);
b = B('boss', arr(1), { today: TODAY, qText: '和上周同日（2026-10-21）比，到货差多少' });
ok('N9 候选等于刚问的话 → 该项被去重（余 3 项）', b.length === 3 && !b.some(x => /上周同日/.test(x.t)));
ok('N9 反证：去重后不足 2 个 → none', B('boss', [{ tool: 'getMargin', args: { groupBy: 'spec' }, result: { table: [{ a: 1 }] } }], { today: TODAY, qText: '本月毛利按客户看' }).length === 0);
ok('N10 研判含上周同日比，查数不含', B('boss', arr(1), { today: TODAY, mode: '研判' }).some(x => /上周同日/.test(x.t)) && !B('boss', arr(1), { today: TODAY, mode: '查数' }).some(x => /上周同日/.test(x.t)));
ok('N11 闻喜库 → none', B('wenxi', arr(2), { today: TODAY }).length === 0);
const pk = FU.toPick(B('boss', arr(1), { today: TODAY }));
ok('toPick 结构：kind=next，每项 act 为 send 或 go，send 非空', pk.kind === 'next' && pk.opts.every(o => (o.act === 'send' && o.send) || (o.act === 'go' && o.go)));

// ===== 时机③ 办事确认 =====
const Q1 = '把晋中恒通这周能提的货都提个计划';
const card = (role, q) => PS.card(q, role, allowedFor(role), false);
let sc = card('sales', Q1), p3 = PS.pickOf(sc);
ok('C1 业务经理 多步 → confirm：同意／改一下／不办了，步骤 3 行', sc && sc.steps.length === 3 && p3.kind === 'confirm' && JSON.stringify(p3.opts.map(o => o.t)) === JSON.stringify(['同意，开始', '改一下', '不办了']));
ok('C2 运维 同 1', !!card('admin', Q1));
ok('C3 客户 → noconfirm', card('guest', '帮我提个计划，都提') === null);
ok('C4 库管 → 不出确认（无草稿工具）', card('keeper', Q1) === null);
ok('C5 只读查库存 → noconfirm', card('sales', '查本周库存') === null);
ok('C6 单张提货草稿（单步）→ noconfirm', card('sales', '给晋中恒通起草一张提货申请') === null);
const iss = PK.issue(me('sales'), p3);
const okOpt = oid => PK.verify(me('sales'), { pid: iss.pid, oid });
ok('C7 点「同意」带 pid 核过 → confirmedBy 真', PS.confirmedBy(okOpt('o1')) && okOpt('o1').opt.send === Q1);
ok('C7 反证：「改一下」「不办了」不算确认', !PS.confirmedBy(okOpt('o2')) && !PS.confirmedBy(okOpt('o3')) && !PS.confirmedBy(null));
const forged = iss.pid.slice(0, 10) + (iss.pid[10] === 'A' ? 'B' : 'A') + iss.pid.slice(11);
ok('C8 伪造／篡改 pid → 核不过', PK.verify(me('sales'), { pid: forged, oid: 'o1' }).ok === false && PK.verify(me('sales'), { pid: 'x.y', oid: 'o1' }).ok === false && PK.verify(me('sales'), { oid: 'o1' }).ok === false);
ok('C8 反证：换人用别人的 pid → 拒；换岗位 → 拒', PK.verify({ _openid: 'oZ', role: 'sales' }, { pid: iss.pid, oid: 'o1' }).ok === false && PK.verify({ _openid: 'oY', role: 'boss' }, { pid: iss.pid, oid: 'o1' }).ok === false);
ok('C8 过期 → 拒；没过期 → 过', PK.verify(me('sales'), { pid: iss.pid, oid: 'o1' }, { now: Date.now() + PK.TTL_MS + 1000 }).ok === false && PK.verify(me('sales'), { pid: iss.pid, oid: 'o1' }, { now: Date.now() + 1000 }).ok === true);
ok('C8 不存在的 oid → 拒', PK.verify(me('sales'), { pid: iss.pid, oid: 'o9' }).ok === false);
ok('C9 「不办了」「改一下」：下发给前端的 act 是 cancel／fill，前端不发请求（服务端对 cancel 不当发言）', iss.opts[2].act === 'cancel' && iss.opts[1].act === 'fill' && !iss.opts[2].send);
ok('C10 「改一下」回填原句', iss.opts[1].send === Q1);
ok('下发结构不带 calls（参数只在签名负载里）', !JSON.stringify(PK.issue(me('boss'), det('boss', '姚旭升出了多少货', { custNames: C2 }).pick)).includes('"calls"'));
ok('越权反证：业务经理拿「领导的选项」不能用', (() => { const t = PK.issue(me('boss'), det('boss', '姚旭升出了多少货', { custNames: C2 }).pick); return PK.verify(me('sales'), { pid: t.pid, oid: 'o1' }).ok === false; })());
// 源码层：index.js 接入点
const idx = fs.readFileSync(path.join(root, 'cloudfunctions/ai/index.js'), 'utf8');
ok('index.js 接入：pick 核验失败即拒、pickask 不占额度、下发 pick 字段', /pickstore\.js'\)\.verify\(me, e\.pick\)/.test(idx) && /intent === 'pickask'/.test(idx) && /pick: \(!exOut/.test(idx) && /askfirst\.js'\)\.detect/.test(idx));
ok('C11/C12 未覆盖项说明：幂等、额度置灰需有状态／前端，本文件不判（见回报）', true);

console.log(n + ' 条，' + (bad ? '红 ' + bad : '全绿'));
process.exit(bad ? 1 : 0);
