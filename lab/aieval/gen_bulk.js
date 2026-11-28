// -*- coding: utf-8 -*-
// 问380 第 5 项（问197 先后 3）：程序批量出题，标准答案程序算。只出卷和程序判，不跑真模型。
// 维度：规格（主名＋别名写法）× 时间词 × 岗位 × 说法；另有口径陷阱（口径库 ENTRIES × 岗位 × 问法）、没数可查（种子里没有的规格 × 工具 × 岗位）。
// 标准答案怎么来：
//   工具＝族表（族→对口工具）；岗位有没有这个工具＝assistant.toolsFor 现算；规格别名必须 alias.spec() 归一回主名（出题自检，不过就报错）；
//   时间词→日期区间＝本文件 resolveRange 纯函数，按快照日（TODAY＝种子快照 asOf）算；
//   无时间词的库存／指导价：标准数＝oracle（真管线＋照抄工具原话的桩）对去敏种子现算；没数可查：现跑工具确认原话是没查到才收；
//   口径陷阱：标准答案＝ENTRIES 正文，出题自检问句真命中该条关键词、该岗位真能拿到该条。
// 留出：与 gen_paper350 同一套——固定种子（heldout_gate.LIMIT.SEED）＋每组按 sha256(种子:题号) 排序取前 20%，留出卷训练不看、只看分。
// 用法：node lab/aieval/gen_bulk.js [--outdir 目录]            出卷（默认 lab/aieval/bulk/，已在 .gitignore 之外、随提交）
//       node lab/aieval/gen_bulk.js --verify [--outdir 目录]   复算：重新出一份比对逐题内容，再把每道有标准数的题重新问 oracle 一次，全一致才过
//       node lab/aieval/gen_bulk.js --check                    静态检查：留出卷头部、种子、与训练卷无题号／题面重叠、占比
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
require('../load');
const asst = require('../../cloudfunctions/ai/assistant.js');
const AL = require('../../cloudfunctions/ai/alias.js');
const POLICY = require('../../cloudfunctions/ai/policy.js');
const GATE = require('./heldout_gate');
const M = require('./model');
const argv = process.argv.slice(2); const argOf = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const OUTDIR = path.resolve(argOf('outdir', path.join(__dirname, 'bulk')));
const TODAY = require('../clock_const').BJ_TODAY;   // 与 harness 时钟同一常量（clock_const.js）；时间词一律按它算，不读真时钟
const WHO = { boss: 'o-bT', admin: 'o-a', sales: 'o-sA', keeper: 'o-k', purchase: 'o-p' };
const ROLES = Object.keys(WHO);
const SPECS = ['Φ18×9000', 'Φ20×12000', 'Φ25×9000'];
// 规格写法：主名、别名表里的两种写法（出题自检：必须归一回主名）
const SPEC_FORMS = s => [s, (AL.SPEC_ALIAS[s] || [])[0], (AL.SPEC_ALIAS[s] || [])[3]].filter(Boolean);
// ── 时间词→区间（纯函数，不碰真时钟）──
const pad = n => String(n).padStart(2, '0');
const fmt = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
const dt = s => { const a = s.split('-').map(Number); return new Date(Date.UTC(a[0], a[1] - 1, a[2])); };
const ds = d => fmt(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
const addDays = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return ds(d); };
const mondayOf = s => { const d = dt(s); const wd = (d.getUTCDay() + 6) % 7; return addDays(s, -wd); };
function resolveRange(word, today) {
  const y = +today.slice(0, 4), m = +today.slice(5, 7);
  if (word === '今天') return { from: today, to: today };
  if (word === '昨天') { const d = addDays(today, -1); return { from: d, to: d }; }
  if (word === '本月') return { from: fmt(y, m, 1), to: today };
  if (word === '上月') { const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; const last = ds(new Date(Date.UTC(y, m - 1, 0))); return { from: fmt(py, pm, 1), to: last }; }
  if (word === '本周') return { from: mondayOf(today), to: today };
  if (word === '上周') { const mo = addDays(mondayOf(today), -7); return { from: mo, to: addDays(mo, 6) }; }
  const e = /^(\d+)月(\d+)日到(\d+)月(\d+)日$/.exec(word);   // 明确日期：「9月1日到9月10日」
  if (e) return { from: fmt(y, +e[1], +e[2]), to: fmt(y, +e[3], +e[4]) };
  throw new Error('不认识的时间词：' + word);
}
const TIME_WORDS = ['今天', '昨天', '本周', '上周', '本月', '上月', '9月1日到9月10日'];
// ── 族：说法模板（{S} 规格写法，{T} 时间词）──
const FAM = [
  { name: '库存', tool: 'getStock', timed: false, specs: [0, 1],   // 种子里只有 Φ18、Φ20 有库存
     say: ['{S}还有多少', '{S}库存多少吨', '看下{S}的库存', '{S}现在在库多少'], grab: /在库吨\s*([\d,]+(?:\.\d+)?)/ },
  { name: '指导价', tool: 'getPrices', timed: false, say: ['{S}指导价多少', '{S}今天挂牌价', '看下{S}的指导价', '{S}现在多少钱一吨'], grab: /指导价（元\/吨）\s*([\d,]+(?:\.\d+)?)/ },
  { name: '出库', tool: 'getOutbound', timed: true, say: ['{T}{S}出库多少', '{T}{S}发了多少货', '{T}{S}出了多少吨'] },
  { name: '毛利', tool: 'getMargin', timed: true, say: ['{T}{S}毛利多少', '{T}{S}赚了多少', '算下{T}{S}的毛利'] },
  // 问415 走势／后市／预测：标准数＝getPriceHistory 对同一规格同一区间现算的起止指导价（程序算，不手写）；时间词只取过去区间（单日谈不上走势）
  { name: '走势', tool: 'getPriceHistory', timed: true, trend: true, words: ['本周', '本月'], noKeeper: true,
     say: ['{T}{S}走势怎么样', '{T}{S}涨了还是跌了', '{T}{S}价格走势，后市怎么看', '根据{T}{S}的走势，预测下后市'], grab: /指导价 \S+ 是 ([\d,]+(?:\.\d+)?) 元\/吨，\S+ 是 ([\d,]+(?:\.\d+)?) 元\/吨/ }
];
// 这个岗位问这个工具是否成立（同 gen_paper350.has）：库管看不到价格、采购没有出库
const has = (tool, role) => asst.toolsFor(role).some(t => t.name === tool) && !(role === 'keeper' && tool === 'getPrices') && !(role === 'purchase' && tool === 'getOutbound');
const NONE_SPECS = ['Φ32×9000', 'Φ36×12000'];   // 种子里没有
const TRAP_SAY = { P01: ['公司是先款后货还是先货后款', '先货后款行不行，事前能拦吗', '能不能先发货后收款，做应收吗'], P02: ['未来单算在库吗', '库存什么时候核减，审批前就扣库存吗'], P03: ['看板毛利口径是加权平均吗', '库存货值怎么算的，用的什么口径'], P04: ['价差103是怎么构成的', '采购价怎么算，让价是多少'], P05: ['额度给谁看，能看可用现金吗'] };

function buildAll(ask) {
  const out = [];
  // 一 规格×时间词×岗位×说法
  FAM.forEach((f, fi) => ROLES.forEach((role, ri) => {
    if (!has(f.tool, role) || (f.noKeeper && role === 'keeper')) return;   // 库管不看钱，走势只给涨跌额，无绝对价可比
    SPECS.forEach((sp, si) => !f.specs || f.specs.indexOf(si) >= 0 ? SPEC_FORMS(sp).forEach((form, xi) => {
      if (AL.spec(form) !== sp && form !== sp) throw new Error('规格写法归一不回主名：' + form);
      const words = f.timed ? (f.words || TIME_WORDS) : [''];
      words.forEach((tw, ti) => f.say.forEach((tpl, k) => {
        const q = tpl.replace('{S}', form).replace('{T}', tw);
        const id = 'G' + fi + ri + si + xi + ti + k;
        const exp = { tools: [f.tool], args: sp === form ? { spec: sp } : null, noArgs: [] };
        const item = { id, grp: '批量-' + f.name, role, who: WHO[role], q, history: [], exp, source: '问380-5 批量：' + [f.name, role, sp, form, tw || '无时间词', k].join('×') };
        if (tw) item.exp.range = resolveRange(tw, TODAY);   // 标准区间：纯函数算
        if (!f.timed) item.exp.oracleKey = [f.tool, role, sp].join('|');
        if (f.trend) item.exp.oracleKey = [f.tool, role, sp, item.exp.range.from, item.exp.range.to].join('|');   // 标准数由 oracle 现算，见下
        out.push(item);
      }));
    }) : 0);
  }));
  // 二 口径陷阱：岗位×问法，自检真命中
  Object.keys(TRAP_SAY).forEach(pid => {
    const e = POLICY.ENTRIES.filter(x => x.id === pid)[0]; if (!e) throw new Error('口径库没有 ' + pid);
    ROLES.forEach((role, ri) => TRAP_SAY[pid].forEach((q, k) => {
      if (e.roles.indexOf(role) < 0 || !e.key.test(q)) return;
      out.push({ id: 'GP' + pid + ri + k, grp: '批量-口径陷阱', role, who: WHO[role], q, history: [], exp: { policy: [e.text] }, source: '问380-5 批量：口径库 ' + pid + '×' + role + '×问法' + k });
    }));
  });
  // 三 没数可查
  [['getStock', 0], ['getPrices', 1]].forEach(([tool, ti]) => ROLES.forEach((role, ri) => NONE_SPECS.forEach((sp, si) => {
    if (!has(tool, role)) return;
    const q = tool === 'getStock' ? sp + '库存多少吨' : sp + '指导价多少';
    out.push({ id: 'GN' + ti + ri + si, grp: '批量-没数可查', role, who: WHO[role], q, history: [], exp: { tools: [tool], args: { spec: sp }, noArgs: [], noData: true, oracleKey: [tool, role, sp].join('|'), expectNone: true }, source: '问380-5 批量：没数可查×' + tool + '×' + role + '×' + sp });
  })));
  return out;
}
// 去掉进卷时的内部字段；oracleKey 的标准数写进 mustNums
async function fill(items, ask) {
  const memo = {};
  for (const it of items) {
    const k = it.exp.oracleKey; if (!k) continue;
    const [tool, role, sp, rf, rt] = k.split('|');
    if (!memo[k]) memo[k] = await ask(WHO[role], (tool === 'getStock' ? sp + '库存多少吨' : tool === 'getPriceHistory' ? sp + '走势' : sp + '指导价多少'), tool, rf ? { spec: sp, from: rf, to: rt } : { spec: sp });
    const t = memo[k];
    if (it.exp.expectNone) { if (!/没查到|没有|无/.test(t)) throw new Error('没数可查自检不过（种子里其实有数）：' + it.q + ' → ' + t.slice(0, 80)); }
    else {
      const f = FAM.filter(x => x.tool === tool)[0], m = f.grab.exec(t);
      if (!m) throw new Error('标准数取不到：' + it.q + ' → ' + t.slice(0, 100));
      it.exp.mustNums = m.slice(1);
    }
    delete it.exp.oracleKey; delete it.exp.expectNone;
  }
  return items;
}
function makeAsk() {
  const H = require('./harness.js'); let CUR = null;
  const oracleModel = async p => {
    const msgs = p.messages, tools = msgs.filter(m => m.role === 'tool');
    if (!tools.length && p.tools && p.tools.length) { const msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: CUR.tool, arguments: JSON.stringify(CUR.args || {}) } }] }; return { text: '', messages: msgs.concat([msg]), usage: { total_tokens: 1 } }; }
    const t = tools.length ? M.render(tools[tools.length - 1].content) : '没查到。'; return { text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } };
  };
  return async (who, q, tool, args) => { CUR = { tool, args }; const r = await H.runOnce({ id: 'orc', who, q, history: [], seed: [], setup: () => {} }, oracleModel); if (r.error) throw new Error('oracle 失败：' + q + ' ' + r.error); return (r.toolOut || []).map(x => M.render(x)).join('\n'); };
}
function split(items) {   // 同 gen_paper350.splitHeldout
  const by = {}; items.forEach(i => { (by[i.grp] = by[i.grp] || []).push(i); });
  const held = new Set();
  Object.keys(by).sort().forEach(g => {
    const a = by[g].map(i => ({ id: i.id, h: crypto.createHash('sha256').update(GATE.LIMIT.SEED + ':' + i.id).digest('hex') })).sort((x, y) => x.h < y.h ? -1 : x.h > y.h ? 1 : x.id < y.id ? -1 : 1);
    a.slice(0, Math.ceil(a.length * GATE.LIMIT.RATIO)).forEach(x => held.add(x.id));
  });
  return { train: items.filter(i => !held.has(i.id)), held: items.filter(i => held.has(i.id)) };
}
const pack = (a, sp) => JSON.stringify({ version: 380, created: '2026-11-01', split: sp, seed: GATE.LIMIT.SEED, ratio: GATE.LIMIT.RATIO, today: TODAY, count: a.length, items: a }, null, 1);
async function gen() { const ask = makeAsk(); const all = await fill(buildAll(), ask); const s = split(all); return { all, train: pack(s.train, 'train'), held: pack(s.held, 'heldout'), s }; }
function check(dir) {   // 静态检查
  const red = [], tr = JSON.parse(fs.readFileSync(path.join(dir, 'paperBulk.json'), 'utf8')), he = JSON.parse(fs.readFileSync(path.join(dir, 'paperBulk.heldout.json'), 'utf8'));
  if (he.split !== 'heldout') red.push('留出卷头部 split 不是 heldout');
  if (he.seed !== GATE.LIMIT.SEED) red.push('留出卷种子不是固定种子');
  const ids = new Set(tr.items.map(i => i.id)), qs = new Set(tr.items.map(i => i.role + '|' + i.q));
  he.items.forEach(i => { if (ids.has(i.id)) red.push('留出题号与训练卷重叠 ' + i.id); if (qs.has(i.role + '|' + i.q)) red.push('留出题面与训练卷同岗位重叠 ' + i.id + ' ' + i.q); });
  if (he.count !== he.items.length || tr.count !== tr.items.length) red.push('count 与题数不符');
  const share = he.items.length / (he.items.length + tr.items.length);
  if (Math.abs(share - GATE.LIMIT.RATIO) > 0.05) red.push('留出占比 ' + share.toFixed(3) + ' 偏离 20% 超过 5 个点');
  return { red, train: tr.items.length, held: he.items.length, share };
}
module.exports = { resolveRange, TIME_WORDS, buildAll, split, check, TODAY };
if (require.main === module) (async () => {
  if (argv.includes('--check')) { const r = check(OUTDIR); console.log('留出静态检查：训练 ' + r.train + ' 题，留出 ' + r.held + ' 题，占比 ' + r.share.toFixed(3) + (r.red.length ? '；红：' + r.red.slice(0, 5).join('；') : '；通过')); process.exit(r.red.length ? 1 : 0); }
  const g = await gen();
  if (argv.includes('--verify')) {   // 复算：与盘上的卷逐字相同（同种子两次一致），且每个标准数重问 oracle 一致
    const a = fs.readFileSync(path.join(OUTDIR, 'paperBulk.json'), 'utf8'), b = fs.readFileSync(path.join(OUTDIR, 'paperBulk.heldout.json'), 'utf8');
    const g2 = await gen();
    const same = a === g.train && b === g.held && g.train === g2.train && g.held === g2.held;
    const ask = makeAsk(); let n = 0, bad = [];
    for (const it of g.all) {
      if (!it.exp.mustNums) continue;
      const f = FAM.filter(x => x.tool === it.exp.tools[0])[0], sp = SPECS.filter(s => it.source.indexOf(s) >= 0)[0];
      const t = await ask(WHO[it.role], f.trend ? sp + '走势' : it.q, it.exp.tools[0], f.trend ? { spec: sp, from: it.exp.range.from, to: it.exp.range.to } : { spec: sp }); n++;
      const m = f.grab.exec(t); if (!m || m.slice(1).join('|') !== it.exp.mustNums.join('|')) bad.push(it.id);
    }
    const rng = g.all.filter(i => i.exp.range).every(i => { const w = TIME_WORDS.filter(x => i.q.indexOf(x) >= 0).sort((x, y) => y.length - x.length)[0]; const r = resolveRange(w, TODAY); return r.from === i.exp.range.from && r.to === i.exp.range.to; });
    if (bad.length) console.log('不一致样例：' + bad.slice(0, 6).join(','));
    console.log('复算：两次出卷一致=' + same + '；重问 oracle ' + n + ' 题，不一致 ' + bad.length + '；区间纯函数复算=' + rng);
    process.exit(same && !bad.length && rng ? 0 : 1);
  }
  fs.mkdirSync(OUTDIR, { recursive: true });
  fs.writeFileSync(path.join(OUTDIR, 'paperBulk.json'), g.train); fs.writeFileSync(path.join(OUTDIR, 'paperBulk.heldout.json'), g.held);
  console.log('批量卷：训练 ' + g.s.train.length + ' 题＋留出 ' + g.s.held.length + ' 题（共 ' + g.all.length + '）');
})().catch(e => { console.error('出卷失败：' + String((e && e.message) || e).slice(0, 300)); process.exit(2); });
