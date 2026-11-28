// d3253 · 问088 G2 云端：L334 交任务／设提醒、L358 存入口径库（领导确认才生效）、L359 分享快照、L365 放到后台、L345 会话截断、L373 小图表只取程序数据
// 反证：撤掉任一处（访客闸、自批闸、同公司闸、撤回闸、截断按文对位、图表点数下限、岗位闸），对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  guest: ['cloudfunctions/ai/x088_g2.js', "me.role === 'guest' || me.role === 'wenxi') return fail", "me.role === 'wenxi') return fail"],
  self: ['cloudfunctions/ai/x088_g2.js', "if (x.openid === me._openid) return fail('自己提交的不能自己确认');", ''],
  leader: ['cloudfunctions/ai/x088_g2.js', "if (!isLeader(me)) return fail('只有领导和运维能确认口径');", ''],
  revoke: ['cloudfunctions/ai/x088_g2.js', "x.token !== tk || x.state !== 'on') return fail", "x.token !== tk) return fail"],
  company: ['cloudfunctions/ai/x088_g2.js', "if (me.role !== 'admin' && (x.company || '') !== (me.company || '')) return fail('这条分享不在你的范围内');", ''],
  at: ['cloudfunctions/ai/x088_g2.js', "=== e.at) { keep = i + 1; break; }", "=== e.at) { break; }"],
  pts: ['cloudfunctions/ai/x088_g2.js', "pts.length < 3", "pts.length < 0"],
  past: ['cloudfunctions/ai/x088_g2.js', "if (!(t > now + 60000) || t > now + 366 * 86400000) return null;", ""]
});
require('./load');
const G = require('../cloudfunctions/ai/x088_g2.js'), HIST = require('../cloudfunctions/ai/history.js');
function coll() {
  const rows = []; let n = 0;
  const match = (r, w) => Object.keys(w).every(k => r[k] === w[k]);
  return { rows,
    where: w => ({ limit: () => ({ get: async () => ({ data: rows.filter(r => match(r, w)).map(r => Object.assign({}, r)) }) }) }),
    add: async ({ data }) => { const r = Object.assign({ _id: 'i' + (++n) }, data); rows.push(r); return { _id: r._id }; },
    doc: id => ({ update: async ({ data }) => { Object.assign(rows.find(r => r._id === id), data); }, remove: async () => {} }) };
}
// 2026-11-03 问499 全量新红：没填单位的领导新口径空范围，领导夹具改填公司领导单位，仍测同公司领导看到待确认
const me = (role, id, co) => ({ _id: id, _openid: 'o' + id, role, company: co || 'A', name: id, orgUnit: role === 'boss' ? '公司领导' : undefined });
(async () => {
  const mem = coll(), hist = coll(), C = { mem, hist };
  const sales = me('sales', 's1'), boss = me('boss', 'b1'), boss2 = me('boss', 'b2', 'B');
  // 任务
  const t1 = await G.act(sales, { op: 'task', title: '三级螺纹 25 还剩几吨' }, C);
  L.ok(t1.ok && /^RW-\d{4}-01$/.test(t1.data.no) && t1.data.label === '待办', '1 交任务中心：编号 RW-MMDD-01、状态待办 ' + JSON.stringify(t1.data));
  const t2 = await G.act(sales, { op: 'task', title: '第二条' }, C);
  L.ok(t2.ok && /-02$/.test(t2.data.no), '2 同日第二条编号 -02');
  const g = await G.act(me('guest', 'g1'), { op: 'task', title: 'x' }, C);
  L.ok(!g.ok, '3 访客不能交任务');
  // 提醒
  const now = Date.now();
  const r1 = await G.act(sales, { op: 'remind', title: '回头看库存', when: 'am830' }, C);
  L.ok(r1.ok && r1.data.label === '明早 8:30' && r1.data.at > now, '4 明早 8:30 提醒');
  const r2 = await G.act(sales, { op: 'remind', title: '过去', when: 'at', at: now - 3600000 }, C);
  L.ok(!r2.ok, '5 自选过去的时刻拒');
  const r3 = await G.act(sales, { op: 'remind', title: '一天后', when: 'at', at: now + 86400000 }, C);
  L.ok(r3.ok && /^\d\d-\d\d \d\d:\d\d$/.test(r3.data.label), '6 自选未来时刻收');
  // 口径库
  const cells = [{ k: '在库', v: '86.400', u: '吨' }, { k: '待出库', v: '28.000', u: '吨' }];
  const c1 = await G.act(sales, { op: 'calibAdd', title: '三级螺纹 25 口径', mk: 'k1', cells }, C);
  L.ok(c1.ok && c1.data.state === 'pending', '7 存入口径库先是待确认 ' + JSON.stringify(c1.data));
  const c1b = await G.act(sales, { op: 'calibAdd', title: '三级螺纹 25 口径', mk: 'k1', cells }, C);
  L.ok(c1b.ok && mem.rows.filter(r => r.type === 'calib').length === 1, '8 同一条不重复存');
  const ls = await G.act(sales, { op: 'calibList' }, C);
  L.ok(ls.ok && ls.data.pend.length === 0, '9 业务岗看不到待确认清单');
  const lb = await G.act(boss, { op: 'calibList' }, C);
  L.ok(lb.ok && lb.data.pend.length === 1 && lb.data.pend[0].cells.length === 2, '10 同公司领导看到 1 条待确认');
  const lb2 = await G.act(boss2, { op: 'calibList' }, C);
  L.ok(lb2.ok && lb2.data.pend.length === 0, '11 别公司领导看不到');
  const d0 = await G.act(me('sales', 's3'), { op: 'calibDecide', id: lb.data.pend[0].id, ok: true }, C);
  L.ok(!d0.ok, '12 业务岗不能确认');
  const dSelf = await G.act(me('boss', 's1'), { op: 'calibDecide', id: lb.data.pend[0].id, ok: true }, C);
  L.ok(!dSelf.ok, '13 自己提交的领导也不能自批');
  const d1 = await G.act(boss, { op: 'calibDecide', id: lb.data.pend[0].id, ok: true }, C);
  L.ok(d1.ok && d1.data.state === 'live' && mem.rows.find(r => r.type === 'calib').state === 'live', '14 领导确认后才生效');
  // 会话与分享
  const sid = 'sid12345678', sc = HIST.scopeOf(sales);
  hist.rows.push({ _id: 'h1', openid: sales._openid, scope: sc, sid, turns: [1, 2, 3, 4].map(i => ({ q: '问' + i, text: '答' + i + '　' + 'x'.repeat(i), ok: true })) });
  const s1 = await G.act(sales, { op: 'shareMake', sid }, C);
  L.ok(s1.ok && /^[0-9a-f]{18}$/.test(s1.data.token) && s1.data.n === 4 && s1.data.added === 0, '15 生成快照 4 条 ' + JSON.stringify(s1.data));
  hist.rows[0].turns.push({ q: '问5', text: '答5', ok: true });
  const s2 = await G.act(sales, { op: 'shareState', sid }, C);
  L.ok(s2.ok && s2.data.added === 1 && s2.data.n === 4, '16 新增不自动公开：快照仍 4，新增 1 ' + JSON.stringify(s2.data));
  const gt = await G.act(boss, { op: 'shareGet', token: s1.data.token }, C);
  L.ok(gt.ok && gt.data.turns.length === 4, '17 同公司同事打开只看到快照 4 条');
  const gt2 = await G.act(boss2, { op: 'shareGet', token: s1.data.token }, C);
  L.ok(!gt2.ok, '18 别公司打不开');
  const up = await G.act(sales, { op: 'shareUpdate', sid }, C);
  L.ok(up.ok && up.data.n === 5 && up.data.added === 0, '19 更新分享后 5 条');
  await G.act(sales, { op: 'shareRevoke', sid }, C);
  const gt3 = await G.act(boss, { op: 'shareGet', token: s1.data.token }, C);
  L.ok(!gt3.ok, '20 撤回后打不开');
  // 后台
  const b1 = await G.act(sales, { op: 'bgAdd', title: '多单比对' }, C);
  L.ok(b1.ok && b1.data.id, '21 放到后台登记');
  const bd = await G.act(sales, { op: 'bgDone', id: b1.data.id }, C);
  L.ok(bd.ok && bd.data.status === 'done', '22 完成后状态 done');
  // 回退只回退对话（会话截断，不碰计划与单据）
  const before = mem.rows.length;
  const tr = await G.act(sales, { op: 'trunc', sid, keep: 1, at: '答2　' + 'xx' }, C);
  L.ok(tr.ok && tr.data.cut && tr.data.kept === 2 && hist.rows[0].turns.length === 2, '23 回退按文字对位：保留到第 2 条 ' + JSON.stringify(tr.data));
  L.ok(mem.rows.length === before, '24 回退只动对话，不增删别的记录');
  const tr2 = await G.act(me('sales', 's2'), { op: 'trunc', sid, keep: 1 }, C);
  L.ok(tr2.ok && !tr2.data.cut && hist.rows[0].turns.length === 2, '25 别人的会话截不动');
  // 小图表
  const pts = [10, 11, 12, 13].map((v, i) => ({ d: '2026-10-1' + i, v: 3000 + v }));
  const ch = G.chartOf(boss, [{ result: { data: { chart: { title: '三级螺纹 25 指导价', unit: '元/吨', pts } } } }]);
  L.ok(ch && ch.pts.length === 4 && ch.hi === 3013 && ch.lo === 3010 && ch.last === 3013, '26 小图表：最高／最低／今日取自程序点数 ' + JSON.stringify(ch && [ch.hi, ch.lo, ch.last]));
  L.ok(!G.chartOf(boss, [{ result: { data: { chart: { title: 't', unit: '元/吨', pts: pts.slice(0, 2) } } } }]), '27 点数不足 3 个不出图');
  L.ok(!G.chartOf(me('keeper', 'k1'), [{ result: { data: { chart: { title: 't', unit: '元/吨', pts } } } }]), '28 库管看不到价格图');
  L.done(__filename, { guest: 1, self: 1, leader: 1, revoke: 1, company: 1, at: 1, pts: 1, past: 1 });
})();
