// -*- coding: utf-8 -*-
// d6075 · 问723：首页「试着问问」胶囊按本岗位近 30 天真实问法排序（suggestrank.js，quickList 的 suggest 字段）。
//   1 排序：直答问法按次数降序顶到前面；输出形状 { key, label, ask } 不变，条数不超过静态清单，知识类胶囊仍在末位
//   2 只留直答：不能程序直答的高频问法（闲聊）不进榜
//   3 脱敏：带手机号的整句丢掉；输出里没有 openid、姓名、uk
//   4 样本不够（直答的不同问法 < 3 条）或 traceOn 关着没有行：原样回静态清单
//   5 读失败（集合缺失）：原样回静态清单，不抛错
//   6 三本账不混：自营业务经理看不到集采的问法；集采业务经理看不到自营的
//   7 只读：跑完所有集合行数不变、ai_traces 内容不变
//   8 超过 30 天的行、上文续问的行不计
// 撤修反证：m1 不筛直答 → 2 红；m3 不按本账读（只按岗位）→ 6 红；m4 不限 30 天 → 8 红（脱敏丢句是直答筛之外的第二道，直答链本身拒带数字，没有单独反证，只在 count 里正例断言）
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./lib_d313x');
const SR = 'cloudfunctions/ai/suggestrank.js';
L.mutate({
  m1: [SR, "if (!direct(masked, op.role, op.allowed, op.specOf)) return;", ""],
  m3: [SR, ".where({ role: me.role, book })", ".where({ role: me.role })"],
  m4: [SR, "String(x.day || '') >= since)", "true)"]
});
const { ok } = L;
const Q = require('./q628_fixture');
const { S, as } = Q;
const path = require('path');
const FP = require('./load').ROOT;

const day = off => new Date(Date.now() + 8 * 3600000 - off * 86400000).toISOString().slice(0, 10);
const row = (role, book, q, extra) => Object.assign({ _id: 't' + Math.random().toString(36).slice(2), day: day(1), ts: Date.now(), uk: 'ukXYZ123456', role, book, q, prior: [] }, extra || {});
const rep = (n, f) => { const a = []; for (let i = 0; i < n; i++) a.push(f()); return a; };

function seedAll() {
  Q.seed();
  S.ai_traces = []
    .concat(rep(5, () => row('sales', '山晋', '我的计划卡在哪一步')))
    .concat(rep(3, () => row('sales', '山晋', '哪些客户还没提货')))
    .concat(rep(2, () => row('sales', '山晋', '我的毛利')))
    .concat(rep(9, () => row('sales', '山晋', '你好呀')))                                   // 高频但不能直答
    .concat(rep(4, () => row('sales', '山晋', '帮我查 13800138000 的单')))                  // 带手机号
    .concat(rep(6, () => row('sales', '山晋', '我的销售排行', { day: day(45) })))      // 太旧
    .concat(rep(6, () => row('sales', '山晋', '我有哪些待办', { prior: [{ q: '上一句' }] }))) // 续问
    .concat(rep(7, () => row('sales', '集采', '我的销售排行')))                              // 集采账
    .concat(rep(3, () => row('sales', '集采', '我的毛利')))
    .concat(rep(1, () => row('sales', '集采', '我有哪些待办')));
}
const strip = a => JSON.stringify((a || []).map(x => { const y = Object.assign({}, x); delete y.oid; return y; }));   // 问942：点一下带签名的条目多一个 oid，排序比对不看它

async function suite(mods) {
  seedAll();
  const ai = Q.fresh('cloudfunctions/ai/index.js', mods);
  const call = async id => { as('o-' + id); return ai.main({ action: 'quickList' }); };
  const before = JSON.stringify(S.ai_traces), counts = () => Object.keys(S).filter(k => Array.isArray(S[k])).map(k => k + ':' + S[k].length).join(',');
  const c0 = counts();

  // 1 排序、形状
  let r = await call('sb');
  const sg = r.data.suggest, labels = sg.map(x => x.label);
  const SY = require(path.join(FP, 'cloudfunctions/ai/style.js'));
  const base = SY.suggestFor({ role: 'sales' });
  ok(r.ok && labels[0] === '我的计划卡在哪一步' && labels[1] === '哪些客户还没提货' && labels[2] === '我的毛利', '1 自营业务经理：按次数 5/3/2 排前三（' + labels.join('｜') + '）');
  ok(sg.length === base.length && sg.every((x, i) => x.key === (x.kb ? 'kb0' : 'sg' + i) && typeof x.label === 'string' && x.ask === x.label || x.kb), '1 形状不变、条数＝静态清单（' + sg.length + '＝' + base.length + '）');
  ok(!sg.some(x => x.kb) || (sg[sg.length - 1].kb === true && sg[sg.length - 1].key === 'kb0'), '1 知识类胶囊（有的岗位才有，问942 起只留直答能答的）在末位');   // 问942：业务经理、库管、物采不再放需检索的知识类提问
  // 2 不直答的不进榜
  ok(labels.indexOf('你好呀') < 0, '2 高频闲聊「你好呀」不进榜');
  // 3 脱敏
  ok(!/13800138000|查.*单/.test(strip(sg)), '3 带手机号的整句不进榜');
  ok(!/o-sb|ukXYZ|openid|_openid/.test(strip(r.data.suggest)), '3 输出没有 openid、uk');
  // 8 旧行、续问
  ok(labels.indexOf('我有哪些待办') < 0 && labels.indexOf('我的销售排行') < 0, '8 续问行和 30 天前的行不计（待办、销售排行不在榜）');
  // 6 三本账
  const jc = (await call('sj')).data.suggest.map(x => x.label);
  ok(jc[0] === '我的销售排行' && jc.indexOf('我的计划卡在哪一步') < 0, '6 集采业务经理：只看到集采账的问法（' + jc.join('｜') + '）');
  ok(labels.indexOf('我的销售排行') < 0, '6 自营业务经理：看不到集采账的问法');
  // 4 样本不够
  S.ai_traces = S.ai_traces.filter(x => x.book !== '山晋' || x.q === '我的毛利');
  const few = (await call('sb')).data.suggest;
  ok(strip(few) === strip(base), '4 直答问法不足 3 条：原样回静态清单');
  S.ai_traces = [];
  ok(strip((await call('sb')).data.suggest) === strip(base), '4 没有任何行（traceOn 关）：静态清单');
  // 5 读失败
  seedAll(); S.__missing = ['ai_traces'];
  const bad = await call('sb');
  ok(bad.ok && strip(bad.data.suggest) === strip(base), '5 集合缺失：不抛错，回静态清单');
  S.__missing = [];
  // 7 只读
  seedAll(); await call('a');   // 先热一遍（开关默认行等初始化与排序无关）
  const b1 = JSON.stringify(S.ai_traces), c1 = counts();
  await call('sb'); await call('sj'); await call('a');
  ok(JSON.stringify(S.ai_traces) === b1, '7 ai_traces 内容不变（只读）');
  ok(counts() === c1, '7 其余集合行数不变（排序不写库）');
  void before; void c0;

  // 纯函数
  const SRm = require(path.join(FP, SR));
  const asst = require.cache[path.join(FP, 'cloudfunctions/ai/assistant.js')].exports;
  const me = S.users.find(u => u._openid === 'o-sb'), al = asst.toolsFor('sales', me).map(t => t.name);
  const cnt = SRm.count([{ q: '我的毛利' }, { q: '我的毛利。' }, { q: '我的毛利', prior: ['x'] }, { q: '你好呀' }, { q: '联系 13800138000' }], { role: 'sales', allowed: al, specOf: asst.specOf });
  ok(cnt.length === 1 && cnt[0].text === '我的毛利' && cnt[0].n === 2, '9 count：标点归一后计次；续问、闲聊、带手机号都不计');
  ok(strip(SRm.rank([{ key: 'sg0', label: 'a', ask: 'a' }], [{ text: 'x', n: 5 }])) === strip([{ key: 'sg0', label: 'a', ask: 'a' }]), '9 rank：样本不足原样返回');
  const bad2 = await SRm.pick(me, base, { coll: () => { throw new Error('x'); }, data: require(path.join(FP, 'cloudfunctions/ai/data.js')), asst });
  ok(bad2 === base, '9 pick：读异常返回原清单');
}
(async () => {
  await suite();
  L.done(__filename, { m1: 1, m3: 1, m4: 1 });
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
