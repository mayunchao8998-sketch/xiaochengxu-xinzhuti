// d403 · 2026-09-27 代码：第 64 条前端和换设备顶条（规格-U 预付计划防重 §3.1、§3.4、§4、§5、§7）
// ① 共用层把近似 / 凭证重复的标记带给页面（nearDup+similar、dup+hit）；② qMyIntents 只回本人、下发不带 openid 和编号记账字段；seenIntent 只认本人、记了以后条不再出；
// ③ 四处页面都带意图提交（提计划、AI 助手、一键导入、预付），预付页有「凭证号」一行（占位只写字段名），近似弹「仍要新建」、重复「查看」；
// ④ 审批侧「相近」小签、草稿带意图、提交成功清意图
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./mpload');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const go = (who, ev) => { as(who); return api.main(ev); };
(async () => {
  console.log('\n【d403】64 前端与换设备顶条');
  // ① 共用层
  let reply = null;
  global.wx.cloud.callFunction = async o => ({ result: reply(o) });
  global.wx.getRandomValues = o => { const b = new Uint8Array(o.length); for (let i = 0; i < b.length; i++) b[i] = i + 7; o.success({ randomValues: b.buffer }); };
  global.getCurrentPages = () => [];
  const SF = require(path.join(MP, 'utils/submitFlow.js'));
  reply = () => ({ ok: false, nearDup: true, msg: '09-25 已记过一笔 ¥500,000.00（人bt 10:42）', similar: { id: 'FB1', date: '2026-09-25', amount: 500000 } });
  let e1 = null; try { await SF.submitFlow('addFundBatch', { date: '2026-09-25', amount: 500000, intentId: 'ITx' }); } catch (e) { e1 = e; }
  ok(!!e1 && e1.nearDup === true && e1.similar && e1.similar.id === 'FB1' && /已记过一笔/.test(e1.message), '★ 64f-1 共用层：近似提示的标记和相近那一笔带到页面（nearDup / similar）');
  reply = () => ({ ok: false, dup: true, msg: '凭证 HX1 已记过：09-25 ¥500,000.00', hit: { id: 'FB2' } });
  let e2 = null; try { await SF.submitFlow('addFundBatch', { date: '2026-09-25', amount: 1, intentId: 'ITy' }); } catch (e) { e2 = e; }
  ok(!!e2 && e2.dup === true && e2.hit && e2.hit.id === 'FB2', '64f-2 共用层：凭证重复被拦带着撞上那一笔（dup / hit）');
  // ② 服务端顶条两个动作
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('a', 'admin')];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: '人bt', at: new Date() }] }];
  S.orders = []; S.plans = []; S.oplogs = []; S.reqResults = []; S.counters = []; S.requests = [];
  let r = await go('o-bt', { action: 'openIntent', kind: 'fund' });
  const I = r.ok && r.data.intentId;
  r = await go('o-bt', { action: 'addFundBatch', intentId: I, reqId: rid(), date: '2026-09-25', amount: 500000, note: '' });
  let q = await go('o-bt', { action: 'qMyIntents', kind: 'fund' });
  const it = q.ok && (q.data.list || [])[0];
  ok(r.ok && !!it && it.state === 'done' && it.intentId === I && it.amount === 500000 && it.date === '2026-09-25', '★ 64f-3 办成了、这台没见过：qMyIntents 回这一笔（已记上 · 日期 · 金额）');
  ok(!!it && it.openid === undefined && it.reqTrail === undefined && it.doneReqs === undefined && it.lastReqId === undefined, '64f-4 下发不带 openid、编号记账字段（58c ②、53c）');
  q = await go('o-a', { action: 'qMyIntents', kind: 'fund' });
  ok(q.ok && !(q.data.list || []).length, '64f-5 别人查不到这一条（只回本人）');
  r = await go('o-a', { action: 'seenIntent', intentId: I });
  ok(!r.ok, '64f-6 别人记不了「已看过」');
  r = await go('o-bt', { action: 'seenIntent', intentId: I });
  q = await go('o-bt', { action: 'qMyIntents', kind: 'fund' });
  ok(r.ok && q.ok && !(q.data.list || []).length, '★ 64f-7 点「知道了」记 seenAt 后，条不再出');
  // ③ ④ 页面
  const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
  const nc = t => t.replace(/\/\/[^\n]*/g, '');
  const planJs = nc(rd('pages/plan/index.js')), cl = nc(rd('pages/climit/index.js')), clw = rd('pages/climit/index.wxml');
  ok(/'intentId'\]/.test(planJs) && /call\('openIntent', \{ kind: 'plan' \}\)/.test(planJs) && /intentId: id/.test(planJs) && /dupOk: true/.test(planJs) && /this\.setData\(\{ intentId: '' \}\)/.test(planJs),
    '★ 64f-8 提计划页：草稿键带意图、提交前开意图、带着提交、「仍要新建」带 dupOk、收尾清意图');
  ok(/call\('openIntent', \{ kind: 'plan' \}\)/.test(nc(rd('pages/aiask/index.js'))) && /call\('openIntent', \{ kind: 'plan' \}\)/.test(nc(rd('pages/outimport/index.js'))), '64f-9 AI 助手、一键导入提计划都带意图');
  ok(/<text class="fk">凭证号<\/text>/.test(clw) && /placeholder="凭证号"/.test(clw) && /call\('openIntent', \{ kind: 'fund' \}\)/.test(cl) && /payRef: this\.data\.fbRef/.test(cl) && /仍要新建/.test(cl) && /查看/.test(cl),
    '★ 64f-10 预付页：「凭证号」一行（占位只写字段名）、开意图、带凭证号、近似「仍要新建」、重复「查看」');
  // 64f-11（审核 64-R1 补强）：跑桩页面载一张带 dupAck 的计划——按 wxml 实际读的路径取值、点小签实际跳的地址，两处都要对得上 setData 写的那一层
  {
    const { mkPage } = require('./mpload');
    S.users.push(U('s', 'sales'));
    const P1 = { customerName: '山西测试甲钢铁有限公司', projectName: '项目', address: '山西省运城市', planDate: '2026-09-27', salesOpenid: 'o-s', _openid: 'o-s', salesManager: '人s', rows: [{ spec: 'Φ12×12', pieces: 2, weight: 0.8 }], totalWeight: 0.8, rev: 1, logs: [] };
    S.plans.push(Object.assign({ _id: 'PX', schemeCode: 'JH-X', status: 'pending' }, P1), Object.assign({ _id: 'PY', schemeCode: 'JH-Y', status: 'pending', dupAck: { of: 'PX', no: 'JH-X', by: '人s', at: new Date() } }, P1));
    const navs = [];
    global.wx.navigateTo = o => { navs.push(o.url); if (o.success) o.success(); };
    global.wx.setStorageSync('user_role', 'boss');
    const pg = mkPage('pages/detail/index.js', { me: S.users[0], modal() {}, alert() {},
      call: async (action, data) => { as('o-bt'); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
    pg.onLoad({ plan: 'PY' }); pg.load(); await new Promise(res => setTimeout(res, 60));
    const wx1 = rd('pages/detail/index.wxml');
    const m = wx1.match(/wx:if="\{\{([\w.]+)\}\}"\s+bindtap="goNear">相近 \{\{([\w.]+)\}\}/);
    const at = (o, k) => String(k || '').split('.').reduce((v, x) => (v == null ? v : v[x]), o);
    const shown = !!m && !!at(pg.data, m[1]) && at(pg.data, m[2]);
    pg.goNear();
    ok(shown === 'JH-X' && navs.some(u => /plan=PX/.test(u) && /from=/.test(u)),
      '★ 64f-11 审批时计划详情出「相近 JH-X」小签，点了跳到相近那一张（wxml 读 ' + (m ? m[1] : '没找到') + '，显示 ' + shown + '，跳 ' + (navs.join('、') || '没跳') + '）');
  }
  ok(/intentBar/.test(rd('pages/plan/index.wxml')) && /intentBar/.test(clw) && /intentbar\.js'\)\.load\(this, 'plan'\)/.test(planJs) && /intentbar\.js'\)\.load\(this, 'fund'\)/.test(cl), '64f-12 提计划、预付两页进页查换设备顶条');
  console.log(bad ? '❌ d403 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d403 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
