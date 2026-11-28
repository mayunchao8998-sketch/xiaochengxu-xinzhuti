// d3613 · 2026-10-24 最终审四处修复（审核裁定）：
//   ① 高 shareGet 分享快照按「看的人」逐条脱敏（复用 histx.scrubShare，同 histShare 路）：进价、额度、毛利、单价对无权岗位剥掉，吨数照留；公司领导（含贸易分公司）、运维原样
//   ② 中 口径库按单位隔：单位领导（data.unitScope 非空）只能列、只能批本单位提交的，旧数据没单位的按范围外；公司领导、运维照旧全公司；提交时 baseOf 补存提交人单位
//   ③ 低 scrubShare 键名含 价／差／利／费／额／元／钱／款／成本／毛 的，不因含 吨／件／天／车 放行（「每吨差」「吨利」整格遮）
//   ④ 中 ai 云函数接共同停写闸：入口权限判完、业务前 WG.stopped(db(), 'ai', action)；aiAct／histShare 全停或单停时回维护中且零写入，读／安全类照放；镜像由 gen_shared.py 生成
// 反证：撤掉任一处（脱敏、单位口径、提交补单位、批准单位核、AMT_KEY、停写闸），对应断言变红。
// 问1085／1081-45-22：国贸分公司、华东分公司已撤销（其领导按没填单位算），夹具单位改在册的集采分公司、物资贸易总部
const L = require('./lib_d313x');
L.mutate({
  share: ['cloudfunctions/ai/x088_g2.js', "const v = HX.scrubShare(me, { q: String((t && t.q) || ''), text: String((t && t.text) || '') });", "const v = t;"],
  unit: ['cloudfunctions/ai/x088_g2.js', "const unitOf = me => {", "const unitOf = me => { return ''; "],
  decide: ['cloudfunctions/ai/x088_g2.js', "if (me.role !== 'admin' && unitOf(me) && String(x.orgUnit || '') !== unitOf(me)) return fail('这条不在你的范围内');", ''],
  stamp: ['cloudfunctions/ai/x088_g2.js', "orgUnit: String(me.orgUnit || ''), name: me.name || ''", "name: me.name || ''"],
  amt: ['cloudfunctions/ai/histx.js', "MONEY_ANY.test(k) || AMT_KEY.test(k) ?", "MONEY_ANY.test(k) ?"],
  gate: ['cloudfunctions/ai/index.js', "if (await WG.stopped(db(), 'ai', action)) return fail(WG.MSG, { paused: true });", ""]
});
const path = require('path'), cp = require('child_process');
const { S, reset, caller } = require('./_d326x.js');
const { load } = require('./load');
const G = require('../cloudfunctions/ai/x088_g2.js'), HX = require('../cloudfunctions/ai/histx.js'), HIST = require('../cloudfunctions/ai/history.js');
const M = '系统维护中，稍后再试';
function coll() {
  const rows = []; let n = 0;
  const match = (r, w) => Object.keys(w).every(k => r[k] === w[k]);
  return { rows,
    where: w => ({ limit: () => ({ get: async () => ({ data: rows.filter(r => match(r, w)).map(r => Object.assign({}, r)) }) }) }),
    add: async ({ data }) => { const r = Object.assign({ _id: 'i' + (++n) }, data); rows.push(r); return { _id: r._id }; },
    doc: id => ({ update: async ({ data }) => { Object.assign(rows.find(r => r._id === id), data); }, remove: async () => {} }) };
}
const me = (role, id, unit) => ({ _id: id, _openid: 'o' + id, role, company: 'A', name: id, orgUnit: unit });
(async () => {
  // ---------- ① shareGet 脱敏 ----------
  console.log('== ① shareGet 按看的人脱敏 ==');
  {
    const mem = coll(), hist = coll(), C = { mem, hist };
    const s1 = me('sales', 's1', '集采分公司'), s2 = me('sales', 's2', '集采分公司'), bTop = me('boss', 'bt', '公司领导'), bTrade = me('boss', 'bx', '贸易分公司'), bU = me('boss', 'bu', '集采分公司'), adm = me('admin', 'ad', '公司领导');
    const Q = '螺纹进价多少，额度还剩多少', T = '进价 3,100.00 元，额度 50 万元，毛利 12.500 万元，单价 3,560.00 元，在库 86.400 吨。';
    hist.rows.push({ _id: 'h1', openid: s1._openid, scope: HIST.scopeOf(s1), sid: 'sid12345678', turns: [{ q: Q, text: T, ok: true }] });
    const mk = await G.act(s1, { op: 'shareMake', sid: 'sid12345678' }, C);
    L.ok(mk.ok && /^[0-9a-f]{18}$/.test(mk.data.token), '1 分享快照生成');
    const tk = mk.data.token;
    L.ok(/3,100/.test(mem.rows[0].snap[0].text), '2 库里快照仍存原文（脱敏只在打开时按看的人做）');
    const leak = r => /3,100|50 万|12\.500|3,560/.test(JSON.stringify(r.data.turns));
    for (const [nm, v] of [['业务经理同事', s2], ['单位领导', bU], ['分享人本人', s1]]) {
      const r = await G.act(v, { op: 'shareGet', token: tk }, C);
      L.ok(r.ok && !leak(r) && /86\.400 吨/.test(r.data.turns[0].text) && r.data.turns.length === 1, '3 ' + nm + ' 打开：进价、额度、毛利、单价剥掉，吨数照留 ' + JSON.stringify(r.data && r.data.turns[0].text));
    }
    for (const [nm, v] of [['公司领导', bTop], ['贸易分公司领导', bTrade], ['运维', adm]]) {
      const r = await G.act(v, { op: 'shareGet', token: tk }, C);
      L.ok(r.ok && r.data.turns[0].text === T && r.data.turns[0].q === Q, '4 ' + nm + ' 打开：原样');
    }
    const rr = await G.act(s2, { op: 'shareGet', token: tk }, C);
    L.ok(Object.keys(rr.data.turns[0]).sort().join() === 'q,text' && rr.data.n === 1 && rr.data.from === 's1', '5 返回结构不变（q、text、n、from）');
  }
  // ---------- ② 口径库按单位 ----------
  console.log('== ② 口径库按单位隔 ==');
  {
    const mem = coll(), hist = coll(), C = { mem, hist };
    const s1 = me('sales', 's1', '集采分公司'), s2 = me('sales', 's2', '物资贸易总部');
    // 2026-11-03 问499 全量新红：贸易分公司领导无 bookAll 只看贸易自营账（审核已裁），本项测「全看」，夹具加 bookAll:true
    const bU1 = me('boss', 'b1', '集采分公司'), bU2 = me('boss', 'b2', '物资贸易总部'), bTop = me('boss', 'bt', '公司领导'), bTrade = Object.assign(me('boss', 'bx', '贸易分公司'), { bookAll: true }), adm = me('admin', 'ad', '公司领导');
    const cells = [{ k: '在库', v: '86.400', u: '吨' }];
    const c1 = await G.act(s1, { op: 'calibAdd', title: '甲口径', mk: 'k1', cells }, C), c2 = await G.act(s2, { op: 'calibAdd', title: '乙口径', mk: 'k2', cells }, C);
    mem.rows.push({ _id: 'old1', kind: 'act', type: 'calib', state: 'pending', openid: 'oold', userId: 'old', company: 'A', name: '旧', title: '旧数据没单位', mk: 'k0', cells, ts: 1 });
    L.ok(c1.ok && c2.ok, '6 两个单位各交一条');
    L.ok(mem.rows.find(r => r._id === c1.data.id).orgUnit === '集采分公司' && mem.rows.find(r => r._id === c2.data.id).orgUnit === '物资贸易总部', '7 提交时补存提交人单位');
    const ids = r => r.data.pend.map(x => x.id).sort().join();
    const l1 = await G.act(bU1, { op: 'calibList' }, C), l2 = await G.act(bU2, { op: 'calibList' }, C);
    L.ok(l1.ok && ids(l1) === c1.data.id, '8 国贸单位领导只列本单位那条（看不到华东、也看不到没单位的旧数据）');
    L.ok(l2.ok && ids(l2) === c2.data.id, '9 华东单位领导只列本单位那条');
    for (const [nm, v] of [['公司领导', bTop], ['贸易分公司领导', bTrade], ['运维', adm]]) { const l = await G.act(v, { op: 'calibList' }, C); L.ok(l.ok && l.data.pend.length === 3, '10 ' + nm + ' 照旧看全公司 3 条'); }
    const x1 = await G.act(bU1, { op: 'calibDecide', id: c2.data.id, ok: true }, C);
    L.ok(!x1.ok && /不在你的范围内/.test(x1.msg) && mem.rows.find(r => r._id === c2.data.id).state === 'pending', '11 国贸单位领导批华东的：被拒、状态不变');
    const x2 = await G.act(bU1, { op: 'calibDecide', id: 'old1', ok: true }, C);
    L.ok(!x2.ok && /不在你的范围内/.test(x2.msg) && mem.rows.find(r => r._id === 'old1').state === 'pending', '12 旧数据没单位的，单位领导批不了（更严）');
    const x3 = await G.act(bU1, { op: 'calibDecide', id: c1.data.id, ok: true }, C);
    L.ok(x3.ok && x3.data.state === 'live', '13 批本单位的：通过');
    const x4 = await G.act(bTop, { op: 'calibDecide', id: c2.data.id, ok: true }, C), x5 = await G.act(bTrade, { op: 'calibDecide', id: 'old1', ok: false }, C);
    L.ok(x4.ok && x4.data.state === 'live' && x5.ok && x5.data.state === 'rejected', '14 公司领导、贸易分公司领导照旧能批别的单位和旧数据');
  }
  // ---------- ③ scrubShare 金额键 ----------
  console.log('== ③ scrubShare 金额键名 ==');
  {
    const s = me('sales', 's1', '集采分公司'), top = me('boss', 'bt', '公司领导');
    const cells = [{ k: '每吨差', v: '103' }, { k: '吨利', v: '45' }, { k: '吨成本', v: '3100' }, { k: '运费吨价', v: '93' }, { k: '在库吨数', v: '86.4' }, { k: '待提车数', v: '3' }];
    const o = HX.scrubShare(s, { q: 'q', text: 't', cells }), by = k => o.cells.find(c => c.k === k).v;
    L.ok(by('每吨差') === '***' && by('吨利') === '***' && by('吨成本') === '***' && by('运费吨价') === '***', '15 键名含 差／利／成本／价 的整格遮，不因含「吨」放行');
    L.ok(by('在库吨数') === '86.4' && by('待提车数') === '3', '16 纯数量键（在库吨数、待提车数）照留');
    L.ok(HX.scrubShare(top, { q: 'q', text: 't', cells }).cells.find(c => c.k === '每吨差').v === '103', '17 公司领导原样');
  }
  // ---------- ④ 停写闸 ----------
  console.log('== ④ ai 接共同停写闸 ==');
  {
    const WG = require('../shared/writegate.js');
    L.ok(WG.classOf('ai', 'aiAct') === 'ai' && WG.classOf('ai', 'histShare') === 'ai' && WG.sensitive('ai', 'aiAct') && !WG.sensitive('ai', 'histList') && !WG.sensitive('ai', 'markBad'), '18 动作表：aiAct、histShare 归 ai（敏感）；读、安全类不敏感');
    const idx = L.src('cloudfunctions/ai/index.js');
    const i1 = idx.indexOf("roles.indexOf(me.role) < 0) return fail('无权进行此操作。');"), i2 = idx.indexOf("WG.stopped(db(), 'ai', action)"), i3 = idx.indexOf('const cfg = await aiCfg();', i1), i4 = idx.indexOf('slot = await reserveSlot(me, action, Object.assign(', i1);   // 10-25 本机审查第 4 条：占位多带 eid／retryOf，钉点跟新写法
    L.ok(i1 > 0 && i2 > i1 && i2 < i3 && i2 < i4, '19 位置：权限判完之后、读配置／占额度／留痕之前');
    const mir = L.fs.readFileSync(path.join(L.ROOT, 'cloudfunctions/ai/writegate.js'), 'utf8'), src = L.fs.readFileSync(path.join(L.ROOT, 'shared/writegate.js'), 'utf8');
    L.ok(mir.endsWith(src) && /^\/\/ 生成文件，禁止手改：正本 shared\/writegate\.js/.test(mir), '20 镜像＝生成头＋正本逐字');
    const gs = cp.spawnSync('python3', ['tools/gen_shared.py', '--check'], { cwd: L.ROOT, encoding: 'utf8' });
    L.ok(gs.status === 0, '21 gen_shared.py --check 通过：' + String(gs.stdout).trim().split('\n').pop());
    reset();
    const rep = process.env.MUT === 'gate' ? [{ from: "if (await WG.stopped(db(), 'ai', action)) return fail(WG.MSG, { paused: true });", to: '' }] : [];
    const ai = load('cloudfunctions/ai/index.js', { replace: rep });
    const call = caller(ai);
    const wrote = () => (S.ai_memory || []).length;
    S.switches = [{ _id: 'entry', paused: true }];
    const n0 = wrote();
    let r = await call('s', 'aiAct', { op: 'task', title: '停写测试' });
    L.ok(!r.ok && r.msg === M && wrote() === n0 && !(S.ailogs || []).length, '22 全停：aiAct 回维护中，零写入、不占额度留痕 ' + JSON.stringify(r).slice(0, 80));
    const share = await call('s', 'histShare', { sid: 'sidxxxxxxxx', to: 's2', mode: 'view' });
    L.ok(!share.ok && share.msg === M, '23 全停：histShare 回维护中');
    r = await call('s', 'histList', {});
    L.ok(r.ok, '24 全停：读（histList）照放');
    r = await call('s', 'markBad', {});
    L.ok(r.msg !== M, '25 全停：安全类（markBad）不被闸拦（业务上的拒绝另说）');
    S.switches = [{ _id: 'entry', pause: { aiAct: true } }];
    r = await call('s', 'aiAct', { op: 'task', title: '单停' });
    const sh2 = await call('s', 'histShare', { sid: 'sidxxxxxxxx', to: 's2', mode: 'view' });
    L.ok(!r.ok && r.msg === M && sh2.msg !== M, '26 单停 aiAct：只停它，histShare 不受影响');
    S.switches = [];
    r = await call('s', 'aiAct', { op: 'task', title: '没停' });
    L.ok(r.ok && wrote() === n0 + 1, '27 没停：aiAct 正常写入');
    S.switches = [{ _id: 'entry', paused: true }];
    S.__throwOn = { switches: 'database request timeout' };
    r = await call('s', 'aiAct', { op: 'task', title: '读不到' });
    const rd = await call('s', 'histList', {});
    delete S.__throwOn;
    L.ok(!r.ok && r.msg === M && rd.ok, '28 开关读不到：写按停、读照放');
  }
  L.done(__filename, { share: 1, unit: 1, decide: 1, stamp: 1, amt: 1, gate: 1 });
})().catch(e => { console.error(e); process.exit(1); });
