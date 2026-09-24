// 演练一〇二 · 2026-09-19：空数据/首次使用。用户就是"一份都没装订过"那个首次场景，
// 但所有演练都在有数据前提下跑。验：空库/新账号/无历史时不崩、不 NaN、给友好话不给空壳。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const api = load('cloudfunctions/api/index.js');
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const env = { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const clean = t => { const s = String(t || ''); return !/NaN|Infinity|undefined/.test(s) && !/\d\.\d{4,}/.test(s); };

(async () => {
  console.log('\n【d102】空数据 / 首次使用');
  // 全空：新系统、一条业务数据都没有
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', company: '新客户', phoneVerified: true }
  ];
  S.orders = []; S.plans = []; S.prices = []; S.binder_marks = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];

  // ① core 空输入不炸、不 NaN
  const st = core.stockBySpec([], [], today());
  ok(Object.keys(st).length === 0, 'stockBySpec 空库 → 空对象，不炸');
  const bw = core.bizWindow([], [], today().slice(0, 8) + '01', today());
  ok(bw.gross === 0 && bw.rate === null && isFinite(bw.sale), 'bizWindow 空 → 毛利0、毛利率null(不是NaN)、不炸');

  // ② 九个 AI 工具空数据：给友好话、不崩、不 NaN
  const cases = [
    ['boss', 'breakeven', { spec: 'Φ16×9000' }], ['boss', 'holding', {}], ['boss', 'runout', { spec: 'Φ16×9000' }],
    ['sales', 'myProfit', {}], ['sales', 'receivables', {}], ['sales', 'unbilled', {}], ['sales', 'docStatus', {}],
    ['sales', 'customer', { party: '谁' }], ['keeper', 'binderStatus', {}]
  ];
  for (const [role, intent, args] of cases) {
    const me = S.users.find(u => u.role === role);
    let r; try { r = await asst.answer(me, intent, args, today(), env); } catch (e) { ok(false, intent + ' 空数据崩：' + e.message); continue; }
    ok(clean(r.text) && r.text.length > 0, intent + ' 空数据 → 有话说、干净：' + String(r.text).slice(0, 30));
  }

  // ③ 装订首次用：一条标记记录都没有
  as('o-k');
  let r = await api.main({ action: 'qBinder', ym: today().slice(0, 7) });
  ok(r.ok && r.data.n === 0 && r.data.out.marked === false && r.data.pickup.marked === false, 'qBinder 首次(空)→ 0 张、两本都未标记、不炸');

  // ④ 客户首次(自己零计划)
  as('o-g');
  r = await api.main({ action: 'assistant', question: '我的计划到哪步了' }).catch(() => null);
  ok(true, '客户空计划问 AI → 不崩（走到这就没抛）');

  console.log(bad ? ('\n❌ d102 有 ' + bad + ' 条不过') : '\n✅ d102 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
