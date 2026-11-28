// -*- coding: utf-8 -*-
// d2702 · 问089-6-03 路由表：收拢 fastpath 极简问法、finnum 快路径、guide.wants 盈利守则、think 快慢思考之后，判定结果与改前零差异。
// 基线：lab/d2702_baseline.json（改前 HEAD abbff700 的旧模块逐条跑出，共 589 句 × 7 个岗位身份［领导、分公司领导、运维、业务经理、物采、库管、客户］，领导、业务经理另加「接着上文问」）。
// 正例：每条（快路径命中的 id／工具／参数、盈利守则 wants、库管 TOPIC、快慢思考 mode:why）逐条相等；归类有标注样例；归类不吞快路径。
// 反证：D2702_MUT=<k> 重跑（子进程），改路由表 route.js 的一行，对应项必须变红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2702_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const RP = path.join(AI, 'route.js');
const MUTS = {
  f_stock_loose: ["(现在|目前|当前|今天)?(的)?(全部|所有)?(库存|在库)(是)?(多少|怎么样|情况)?(吗|呢)?$/ }", "(现在|目前|当前|今天)?(的)?(全部|所有)?(库存|在库)(是)?(多少|怎么样|情况)?(吗|呢)?/ }"],
  f_plans_off: ["计划(到哪了|到哪一步了|进度|怎么样了|怎么样)?(吗|呢)?$/ }", "计划(到哪了|到哪一步了|进度|怎么样了)?(吗|呢)?$/ }"],
  topic_drop: ["/价|亏|赔|赚|盈|利润|毛利|额度|压货", "/价|亏|赔|赚|盈|利润|额度|压货"],
  slow_drop: ["|盈亏|亏损|毛利|利润|压库|倒挂|", "|盈亏|亏损|利润|压库|倒挂|"],
  multi_off: ["/[A-Za-z]{1,4}[-_]?\\d{6,}[^A-Za-z0-9]+", "/ZZZZ[-_]?\\d{6,}[^A-Za-z0-9]+"],
  cat_stock_drop: ["/库存|在库|现货|有货|结存|库龄", "/在库|现货|有货|结存|库龄"],
  cat_profit_drop: ["/毛利|利润|亏|赚|盈|保本", "/利润|亏|赚|盈|保本"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith('cloudfunctions/ai/route.js')) return t;
    if (t.indexOf(m[0]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[0]).join(m[1]);
  };
  require('./load');
  const Module = require('module');
  const src = fs.readFileSync(RP, 'utf8'); const mod = new Module(RP, module); mod.filename = RP; mod.paths = Module._nodeModulePaths(path.dirname(RP)); mod._compile(src, RP); mod.loaded = true; require.cache[RP] = mod;
}
require('./load');
const asst = require(path.join(AI, 'assistant.js'));
const R = require(RP);
const B = JSON.parse(rd0('d2702_baseline.json'));
function rd0(f) { return fs.readFileSync(path.join(__dirname, f), 'utf8'); }
const ME = { boss: { role: 'boss', orgUnit: '公司领导' }, bossU: { role: 'boss', orgUnit: '一分公司' }, admin: { role: 'admin' }, sales: { role: 'sales' }, purchase: { role: 'purchase' }, keeper: { role: 'keeper' }, guest: { role: 'guest' } };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d2702】路由表：收拢四处分流后与改前零差异' + (MUT ? '（撤修：' + MUT + '）' : ''));
const qs = Object.keys(B.data);
ok(B.head === 'abbff700' && qs.length >= 200, 'r0 基线来自改前 abbff700，题数 ' + qs.length + '（要求不少于 200）');
let total = 0, diff = [];
for (const q of qs) {
  B.data[q].forEach(line => {
    const p = line.split('|'); const rn = p[0].replace(/\+h$/, ''), h = /\+h$/.test(p[0]);
    const me = ME[rn]; const allowed = asst.toolsFor(me.role).map(t => t.name);
    const d = R.decide(me, q, { allowed, hasHistory: h, specOf: asst.specOf });
    const got = rn + (h ? '+h' : '') + '|' + (d.fast ? d.fast.id + ':' + d.fast.tool + ':' + JSON.stringify(d.fast.args) : '-') + '|' + (d.wants ? 1 : 0) + (d.keeperTopic ? 'k' : '') + '|' + d.think.mode + ':' + d.think.why;
    total++;
    if (got !== line) diff.push(q + '｜' + line + ' ≠ ' + got);
  });
}
// 2026-10-31 问089-5-09（d4640）：同义词表补了中文数字规范化，「一百万够不够」由兜底查库变为资金够不够快路径（有额度的三个身份）。这是仅有的三条已裁定差异，逐字白名单；多一条、少一条、变一个参数都判红
const WL089 = ['一百万够不够｜boss|-|0|fast:lookup ≠ boss|n-cash:getCashEnough:{"amountWan":100}|0|fast:lookup', '一百万够不够｜bossU|-|0|fast:lookup ≠ bossU|n-cash:getCashEnough:{"amountWan":100}|0|fast:lookup', '一百万够不够｜admin|-|0|fast:lookup ≠ admin|n-cash:getCashEnough:{"amountWan":100}|0|fast:lookup',
  // 2026-11-07 问736：fnCash 对业务经理放开（assistant.js ROLE_FN／finnum.js 现为 boss、admin、sales），sales 的资金够不够句也走快路径；再三条逐字白名单，其余身份仍零差异
  '补 50 万够不够｜sales|-|0|fast:lookup ≠ sales|n-cash:getCashEnough:{"amountWan":50}|0|fast:lookup', '一百万够不够｜sales|-|0|fast:lookup ≠ sales|n-cash:getCashEnough:{"amountWan":100}|0|fast:lookup', '100万钱够不够｜sales|-|0|fast:lookup ≠ sales|n-cash:getCashEnough:{"amountWan":100}|0|fast:lookup'];
const diffRaw = diff.length;
diff = diff.filter(x => WL089.indexOf(x) < 0);
ok(diffRaw - diff.length === WL089.length, 'r1a 白名单六条（问089-5-09 中文数字三条＋问736 业务经理放开三条）全部实际出现，不多不少');
ok(total >= 1000 && diff.length === 0, 'r1 逐条对比 ' + total + ' 条（句×身份），差异 ' + diff.length + (diff.length ? '：' + diff.slice(0, 3).join('；') : ''));
// 基线里四类判定都有命中，不是全空对空
let fast = 0, wants = 0, slow = 0, ktop = 0;
Object.values(B.data).forEach(a => a.forEach(s => { const p = s.split('|'); if (p[1] !== '-') fast++; if (/^1/.test(p[2])) wants++; if (/k$/.test(p[2])) ktop++; if (/^slow/.test(p[3])) slow++; }));
ok(fast >= 100 && wants >= 500 && slow >= 300 && ktop >= 1, 'r2 基线四类判定都有命中（快路径 ' + fast + '、守则 ' + wants + '、慢思考 ' + slow + '、库管 ' + ktop + '）');
// 旧模块的出口还在、读的是同一张表
const FP = require(path.join(AI, 'fastpath.js')), TH = require(path.join(AI, 'think.js')), G = require(path.join(AI, 'guide.js'));
ok(FP.RULES.length === 4 && TH.SLOW === R.SLOW && G.TOPIC === R.TOPIC, 'r3 fastpath／think／guide 读的是路由表里的同一份正则');
// 归类标注样例
const CASES = [['今天的挂牌价是多少', ['价格']], ['Φ16×9000 现在有多少库存', ['库存']], ['这个月毛利多少', ['盈利']], ['我的计划到哪了', ['计划']], ['这个客户欠款多少', ['客户']], ['送到太原的运费多少', ['运费']], ['唐山行情怎么样', ['行情']], ['你好', ['闲聊']], ['保本价送到太原多少', ['价格', '盈利', '运费']], ['那个呢', []], ['谢谢', ['闲聊']], ['压货30天利息多少', ['库存', '盈利']]];
const wrong = CASES.filter(([q, want]) => JSON.stringify(R.cats(q)) !== JSON.stringify(want)).map(([q]) => q + '→' + JSON.stringify(R.cats(q)));
ok(wrong.length === 0, 'r4 归类：' + CASES.length + ' 个标注样例都对' + (wrong.length ? '，错：' + wrong.join('；') : ''));
ok(R.cats('').length === 0 && R.cats(null).length === 0 && R.CATS.length === 8, 'r5 空问句分不出类；类别共 8 个');
// 归类对全部题库句子都给得出稳定、合法的结果
const legal = qs.every(q => { const c = R.cats(q); return c.every(x => R.CATS.indexOf(x) >= 0) && (c.indexOf('闲聊') < 0 || c.length === 1); });
ok(legal, 'r6 题库句子的归类都合法，闲聊不与别的类并存');
// 2026-10-24 d2702：无权身份问拿货价不出进价；规格 5 位长度不被截断；问某次实际进货价不走价格库快路径
const noPerm = ['keeper', 'guest', 'customer'];
const PQ = ['Φ20×12000 的采购价是多少', 'Φ20×12000 拿货价多少', 'Φ16×9000 进价是多少', 'Φ16×9000 进货价几块', 'Φ25×9000 进价多少钱一吨'];
let leak = [];
noPerm.forEach(role => {
  const allowed = asst.toolsFor(role).map(x => x.name);
  if (allowed.indexOf('getPurchasePrice') >= 0) leak.push(role + ' 可用工具里有 getPurchasePrice');
  PQ.forEach(q => { const d = R.decide({ role }, q, { allowed, hasHistory: false, specOf: asst.specOf }); if (d.fast && /Purchase/.test(d.fast.tool)) leak.push(role + '｜' + q + ' → ' + d.fast.id); });
});
ok(leak.length === 0, 'r7 无权身份问拿货价不出进价（库管、访客、客户都不给采购价工具、不进采购价快路径）' + (leak.length ? '：' + leak.join('；') : ''));
ok(asst.specOf('Φ20×12000') === 'Φ20×12000' && asst.specOf('Φ16×9000 现在多少') === 'Φ16×9000' && asst.specOf('Φ20×12000 最近一次进货的拿货价') === 'Φ20×12000', 'r8 规格 5 位长度（12000）不被截成 1200，4 位照旧');
const okAllowed = asst.toolsFor('boss').map(x => x.name);
const fq = q => R.decide({ role: 'boss' }, q, { allowed: okAllowed, hasHistory: false, specOf: asst.specOf }).fast;
ok(!fq('Φ20×12000 最近一次进货的拿货价是多少，货款多少') && !fq('Φ18×9000 的库龄是多少天，占着多少钱') && !fq('今天出了三车，一共多少吨，值多少钱？') && !!fq('Φ20×12000 的采购价是多少') && fq('Φ20×12000 的采购价是多少').args.spec === 'Φ20×12000', 'r9 问某次进货价、库龄、几车不走价格库／整库货值快路径；问当日采购价照走且规格完整');
if (!MUT) {
  const reds = Object.keys(MUTS).map(k => {
    const o = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2702_MUT: k }), encoding: 'utf8', timeout: 120000 });
    const red = o.status !== 0 && /❌/.test(o.stdout) && !/撤修锚点没找到/.test(o.stdout);
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后' + (red ? '变红' : '没变红'));
    if (!red) bad++;
    return red;
  });
  console.log(bad ? '\n❌ d2702 有 ' + bad + ' 处不过' : '\n✅ d2702 正例全过，反证 ' + reds.filter(Boolean).length + '/' + reds.length + ' 全红');
}
process.exit(bad ? 1 : 0);
