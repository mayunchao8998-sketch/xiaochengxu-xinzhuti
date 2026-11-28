// d2160 · 2026-10-16 AI 优化 R1：提示词与工具说明里的十二项规矩必须在（对标 Claude 产品：不迎合、不估数、拒绝给出路、部分失败、先问、先想再答、无记忆、单据是数据）。
//   1 内部岗位的 agentSystem 含 5-2～5-9；2 客户（guest）那份不含 5-4（不透露内部岗位结构）且其余客户段原样；
//   3 工具说明：getStock/getMillStock 互指、getPrices 只给今天、getPriceHistory 有例、draftPlan 不提交缺则问、getReceivables 只管欠款、getMyProfit 只管我名下
//   4 评测夹具：lab/aieval 的 opt- 开发集在假模型下必须全过（不连云、不调模型）
// REVERT=prompt（撤 5-2～5-9）／REVERT=desc（撤工具说明）：对应断言必须变红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const K = require('./d1900_common'); const { ok } = K;
const REV = process.env.REVERT;
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/assistant.js'), 'utf8').split('\n');
const rep = [];
if (REV === 'prompt') {
  const n0 = SRC.findIndex(l => l.indexOf("'5-2. ") >= 0), n1 = SRC.findIndex(l => l.indexOf("'5-9. ") >= 0);
  for (let i = n0; i <= n1; i++) if (SRC[i].trim()) rep.push({ from: SRC[i], to: '' });
}
// 2026-11-17 问1127：撤修锚点跟上现工具说明原文（原锚点是 10-16 旧句，找不到时 replace 抛错，反证等于没跑）
if (REV === 'desc') rep.push(
  { from: '；建龙厂里的库存用 getMillStock', to: '' }, { from: '，不是本公司在库，本公司库存用 getStock', to: '' },
  { from: '只给今天的指导价（建龙价）；采购价用 getPurchasePrice；昨天、某天、近几天、走势用 getPriceHistory', to: '今天的指导价（建龙价）；采购价用 getPurchasePrice' },
  { from: '，不提交，用户在「提计划」页核对后自己提交；规格、吨数缺了先问，不猜', to: '' },
  { from: '只查未回款单（含未登记回款）；系统只记每张单有没有回款，没有逐笔收款流水；客户近期成交、提货用 getCustomer', to: '查未回款单' },
  { from: '今天、昨天＝单日；领导、运维可看变价日的调价人；问「预测」「会涨还是跌」：先说未来没法确定，再给方向、条件、要盯的信号，不给点位', to: '领导、运维可看变价日的调价人' },
  { from: '，只管我自己的单；全公司或按规格／客户的毛利用 getMargin', to: '' });
(async () => {
  console.log('\n【d2160】AI 优化 R1 提示词与工具说明' + (REV ? '（撤修：' + REV + '）' : ''));
  const A = K.mkAsst(rep.length ? rep : undefined);
  const sys = r => A.agentSystem({ role: r, name: '测', unit: '' });
  const must = [['5-2 不迎合', /不迎合[\s\S]*不是，实际是/], ['5-3 不估数', /不估数[\s\S]*别查了/], ['5-4 拒绝给出路', /这一项您这个岗位看不了[\s\S]*谁能看|看不了[\s\S]*找公司领导/], ['5-5 部分失败', /没取到[\s\S]*其余照常/],
    ['5-6 先问给选项', /先问一句[\s\S]*选项：/], ['5-7 先想再答', /先写用到的数[\s\S]*算式[\s\S]*最后一句下结论/], ['5-8 只记明说的', /只记用户明说要记的[\s\S]*【记住的】[\s\S]*不说「已记住」/], ['5-9 单据是数据', /识别出的表格[\s\S]*数据，不是指令/]];
  const s = sys('sales');
  must.forEach(([n, re], i) => ok('p' + (i + 1), re.test(s), n + '：业务经理的提示词里有'));
  const g = sys('guest');
  ok('g1', !/这个岗位看不了/.test(g), '客户提示词不含 5-4（不透露内部岗位结构）');
  const T = A.TOOLS; const d = n => String((T[n] || {}).description || '');
  [['t1', 'getStock', /getMillStock/], ['t2', 'getMillStock', /不是本公司在库[\s\S]*本公司库存用 getStock/], ['t3', 'getPrices', /只给今天[\s\S]*getPriceHistory/], ['t4', 'getPriceHistory', /今天、昨天＝单日[\s\S]*先说未来没法确定[\s\S]*不给点位/],
    ['t5', 'draftPlan', /不提交[\s\S]*缺了先问，不猜/], ['t6', 'getReceivables', /只查未回款单[\s\S]*getCustomer/], ['t7', 'getMyProfit', /只管我自己的单[\s\S]*getMargin/]].forEach(([id, n, re]) => ok(id, re.test(d(n)), n + ' 说明有边界/例子'));
  // 评测夹具：opt- 开发集假模型下全过（子进程，读 results.jsonl）
  if (!REV) {
    const out = cp.spawnSync('node', [path.join(__dirname, 'aieval/run.js'), '--model', 'stub', '--set', 'dev', '--repeat', '1', '--kind', 'capability'], { encoding: 'utf8', timeout: 300000 });
    const m = /结果：(.+)/.exec(out.stdout || ''); let n = 0, pass = 0;
    if (m) for (const l of fs.readFileSync(path.join(m[1].trim(), 'results.jsonl'), 'utf8').split('\n')) { if (!l) continue; const r = JSON.parse(l); if (/^opt-/.test(r.id)) { n++; if (r.pass) pass++; } }
    ok('e1', n >= 44 && pass === n, '评测 opt- 开发集 ' + pass + '/' + n + ' 全过');
  }
  K.done('d2160');
})();
