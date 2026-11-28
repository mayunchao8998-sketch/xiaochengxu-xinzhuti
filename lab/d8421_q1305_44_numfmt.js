// -*- coding: utf-8 -*-
// d8421 · 问1305-44：AI 日报／研判里的数按界面规矩写——元 2 位＋千分位，吨、万元 3 位（末尾 0 不被吞）。
//   1 审批研判 ai/core.approveRisk：额度、未回款金额 → 「14,097.64 元」「1,234,567.50 元」；缺货吨 → 「100.000 吨」；报价、保本价 → 元 2 位千分位
//   2 日报 dailyExportMail/brief.buildBrief：可用额度 0.1 万元 → 「0.100 万元」（原来 round 成数字，末尾 0 被吞成「0.1」）
//   3 凌晨写稿 gate（briefDesk/gate.js）：万元写 1 位／2 位小数判不过，3 位过
//   4 副本同步：briefDesk／marketBrief 的 runtime/core.js 与正本 ai/core.js 一致（tools/build_*_runtime.py --check）
//   5 Claude／Muse 稿判分 draftjudge 的 fmt 条见 d8090（fmtTon／fmtWan／fmtYuan 三类坏稿＋撤掉 fmt 反证）
// 反证 D8421_MUT=core（ai/core.js 的金额格式化改回裸拼）→ 1 红；D8421_MUT=brief（brief.js 改回 round）→ 2 红；D8421_MUT=gate（去掉万元判）→ 3 红。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d8421_q1305_44_numfmt.js
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const CF = path.join(__dirname, '..', 'cloudfunctions');
const MUT = process.env.D8421_MUT || '';
const MUTS = {
  core: [path.join(CF, 'ai', 'core.js'), "const fmtYuan = n => {", "const fmtYuan = n => String(n); const _unusedYuan = n => {"],
  brief: [path.join(CF, 'dailyExportMail', 'brief.js'), "可用 ' + fmtWan(FL - used)", "可用 ' + round((FL - used) / 10000, 3)"],
  gate: [path.join(CF, 'briefDesk', 'gate.js'), "if (/^万元/.test(after) &&", "if (false &&"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('未知反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r);
    if (String(f) !== m[0] || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('反证锚点不在：' + MUT); process.exit(3); }
    hit = true; return t.split(m[1]).join(m[2]); };
  const Mod = require('module'), js = Mod._extensions['.js'];
  Mod._extensions['.js'] = function (mod, fn) { if (fn !== m[0]) return js(mod, fn); const t = rd.call(fs, fn, 'utf8').split(m[1]); if (t.length < 2) { console.log('反证锚点不在：' + MUT); process.exit(3); } hit = true; mod._compile(t.join(m[2]), fn); };
  process.on('exit', () => { if (!hit) console.log('反证没生效'); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const core = require(path.join(CF, 'ai', 'core.js'));
const BRIEF = require(path.join(CF, 'dailyExportMail', 'brief.js'));
const G = require(path.join(CF, 'briefDesk', 'gate.js'));

// 1 研判句
const hs = core.approveRisk({ rows: [{ spec: 'Φ12×9000', weight: 100, quotePrice: 3450.5 }], stock: { [require(path.join(CF, 'ai', 'price.js')).specKey('Φ12×9000')]: { bal: 12.5, fifoEven: 3500.25 } }, fundLimit: 0, fundUsed: 14097.64, unpaid: { n: 2, amount: 1234567.5 }, uninvoiced: null }).map(h => h.text).join('｜');
ok(/预付额度 0\.00 元，已用 14,097\.64 元/.test(hs), '1a 额度、已用 元 2 位千分位 ← ' + hs.slice(0, 80));
ok(/合计 1,234,567\.50 元/.test(hs), '1b 未回款合计 1,234,567.50 元');
ok(/计划 100\.000 吨，在库只有 12\.500 吨/.test(hs), '1c 缺货吨 3 位');
ok(/报价 3,450\.50 低于保本价 3,500\.25（每吨少 49\.75）/.test(hs), '1d 报价、保本价、差额 元 2 位千分位');

// 2 日报：可用额度 0.1 万元
const ORD = [{ _id: 'in1', code: 'RK-in1', mode: 'in', date: '2026-10-07', items: [{ spec: 'Φ12×9000', weight: 30, settled: true, costAmount: 5769832.24, costPrice: 5769832.24 / 30 }] },
  { _id: 'dr1', code: 'ZF-dr1', mode: 'direct', date: '2026-10-08', items: [{ spec: 'Φ14×9000', weight: 10, settled: true, costAmount: 1000000, costPrice: 100000 }] }];
const br = BRIEF.buildBrief(ORD, [], { fundLimit: 6769832.24 + 1000 }, '2026-10-08');
const al = (br.alerts || []).join('｜');
ok(/可用 0\.100 万元/.test(al), '2 可用额度 0.1 万元写成 0.100 万元 ← ' + (al.match(/可用 [\d.,]+ 万元/) || [''])[0]);

// 3 gate：万元 3 位
const fake = (txt) => G.check({ type: 'daily', books: ['自营'], numbers: { 毛利: 0.1 } }, { title: '日报', body: txt, books: ['自营'] });
const r1 = fake('毛利 0.1 万元。'), r3 = fake('毛利 0.100 万元。');
const fmtBad = r => (r.reasons || []).some(x => (x.code || x.rule || '') === 'format' || /万元要写 3 位/.test(x.msg || x.why || x));
ok(fmtBad(r1), '3a 万元写 1 位判格式不过 ← ' + JSON.stringify(r1.reasons || r1).slice(0, 120));
ok(!fmtBad(r3), '3b 万元写 3 位不报格式');

// 4 副本同步
let syncOk = true, out = '';
['build_briefdesk_runtime.py', 'build_marketbrief_runtime.py'].forEach(s => { const r = cp.spawnSync('python3', [path.join(__dirname, '..', 'tools', s), '--check'], { encoding: 'utf8' }); out += (r.stdout || '') + (r.stderr || ''); if (r.status !== 0) syncOk = false; });
ok(syncOk, '4 briefDesk／marketBrief 运行副本与正本一致 ← ' + out.trim().split('\n').pop());
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
