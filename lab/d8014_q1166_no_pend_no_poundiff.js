// -*- coding: utf-8 -*-
// d8014 · 问1166-03：AI 自有文件（cloudfunctions/ai 自有、aitrade 自有）送给模型／用户的文字里不出「待核」「磅差」。
// 用户 11-17 原话：以后任何单据不要出现待核，磅差也不准体现，闻喜库出库是多少就写多少。
// 例外只两处：outfmt1031 的 PEND_RE、claimcheck 的 STATUS 是「检测模型原话里有没有这个词」的探针，留着只会更严。
// 镜像文件（共用 runtime 拷贝，归代码问1166-02）不在本演练范围。
// 反证：往 assistant.js 注入一句「待核」、往 toolsel 注入磅差工具词，演练必红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const OWN_AI = ['coildiff', 'assistant', 'core', 'index', 'toolsel', 'bizexport', 'briefdoc', 'reportinsight', 'tools2', 'metrics', 'report187', 'longdraft', 'guide', 'skills', 'nightbatch', 'scopeview'];
const OWN_TRADE = ['explain', 'view', 'order_scan', 'remind_scan'];
const files = OWN_AI.map(f => 'cloudfunctions/ai/' + f + '.js').concat(OWN_TRADE.map(f => 'cloudfunctions/aitrade/' + f + '.js'));
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|[^:'"\\])\/\/.*$/, '$1')).join('\n');
const WORD = /待核|磅差/;
function scan(read) {
  const hits = [];
  files.forEach(f => { if (!fs.existsSync(path.join(ROOT, f))) return; strip(read(f)).split('\n').forEach((l, i) => { if (WORD.test(l)) hits.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 80)); }); });
  return hits;
}
const real = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const base = scan(real);
// coilNotes 的磅差口径行已随 core.js 去掉；coildiff.js 自身若仅算磅差，留作代码探针不进工具列表，故豁免该文件的内部字段名
const hits = base.filter(h => !/^cloudfunctions\/ai\/coildiff\.js/.test(h));
ok(hits.length === 0, '自有文件文字不含待核／磅差：' + hits.slice(0, 5).join(' | '));
// 工具列表与选工具词表
const toolselSrc = real('cloudfunctions/ai/toolsel.js'), asstSrc = real('cloudfunctions/ai/assistant.js');
ok(!/getCoilDiff/.test(strip(toolselSrc)) && !/getCoilDiff\s*:/.test(strip(asstSrc)), '磅差工具不进工具列表、选工具词表无磅差');
ok(!/r\.coilNotes\s*=/.test(strip(real('cloudfunctions/ai/core.js'))), 'core 不再往给模型的结果里塞磅差说明');
// 反证
const mut = f => scan(g => g === f ? real(g) + "\nconst x = '缺成本核算结果，待核';\n" : real(g)).filter(h => !/coildiff/.test(h));
ok(mut('cloudfunctions/ai/assistant.js').length > 0, '反证：assistant 注入「待核」后扫描必红');
ok(scan(g => g === 'cloudfunctions/aitrade/view.js' ? real(g) + "\nconst y = '资料待核';\n" : real(g)).length > 0, '反证：aitrade/view 注入「待核」后扫描必红');
ok(scan(g => g === 'cloudfunctions/ai/index.js' ? real(g) + "\nconst z = '盘螺磅差 1 吨';\n" : real(g)).length > 0, '反证：index 注入「磅差」后扫描必红');
console.log(bad ? 'd8014 ❌ ' + bad + ' 项不过（共 ' + n + ' 项）' : 'd8014 ✅ 全过（' + n + ' 项）');
process.exitCode = bad ? 1 : 0;
