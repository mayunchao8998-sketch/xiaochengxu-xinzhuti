// d4057 · 问205-15/16 问162-02 报告核数（纯函数）：抽数、期间、系统值、四舍五入同位比、写反检测、业务经理无权核、程序句与混元回文数字闸。
// 样本：~/Downloads/闻喜厂边库10月份运营情况报告.docx（只读，没有就跳过样本几项并在末行前注明）。
// 反证：Q162_UNDO=<k> 重跑，撤掉对应修复必须有断言变红（k：round／rev／noauth／digit／none）。末行「结果：…」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const UNDO = process.env.Q162_UNDO || '';
let src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/p162.js'), 'utf8');
const MUT = {
  round: [["const sv = r1(s.v, it.dp), d = r1(it.said - sv, it.dp);", "const sv = s.v, d = it.said - sv;"]],
  rev: [["const bad = (sysDir && sysDir !== sn.word) || (!sysDir && repDir !== sn.word);", "const bad = false;"]],
  noauth: [["if (role === 'sales' && SALES_SEE.indexOf(s.key) < 0)", "if (false)"]],
  digit: [["for (const x of tokens(t)) if (!ok.has(x)) return null;", ""]],
  none: [["if (!s) return Object.assign(base, { state: 'none'", "if (!s) return Object.assign(base, { state: 'ok'"]]
};
if (MUT[UNDO]) MUT[UNDO].forEach(a => { if (src.indexOf(a[0]) < 0) { console.log('撤修锚点没找到：' + UNDO); process.exit(2); } src = src.replace(a[0], a[1]); });
const tmp = path.join(__dirname, '..', 'cloudfunctions/ai/_d4057_p162.js');
fs.writeFileSync(tmp, src);
const P = require(tmp);
fs.unlinkSync(tmp);
let n = 0, bad = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// ---- 1 期间 ----
ok(JSON.stringify(P.periodOf('统计期间：2026年10月1日—10月30日，数据截至10月27日')) === '{"start":"2026-10-01","end":"2026-10-27"}', '1 期间：数据截至早于期末，取截至日');
ok(JSON.stringify(P.periodOf('统计期间：2026年10月5日—10月11日')) === '{"start":"2026-10-05","end":"2026-10-11"}', '1 期间：没有「数据截至」取期末');
ok(P.periodOf('2026年10月份运营报告') === null && P.periodOf('') === null, '1 报告里没写统计期间：返回 null，不替他猜');
ok(P.periodOf('统计期间：2026年10月11日—10月5日') === null, '1 倒置期间：返回 null');

// ---- 2 抽取（合成）----
const T = [
  '表1  经营概览',
  '项目  数值  项目  数值',
  '销售量（吨）  10.000  期末库存（吨）  145.000',
  '期末规格数（个）  3  毛利润（万元）  -0.050',
  '入库车数（车）  11  库存货值（万元）  14.010',
  '表2  按品类',
  '品类  销量（吨）  占比  吨钢毛利（元）  毛利率',
  '螺纹钢  8.000  80%  70.00  2.00%',
  '盘螺  2.000  20%  60.00  1.50%',
  '表3  分周入库',
  '周  入库（吨）',
  '第1周  12.000',
  '',
  '盘螺吨钢毛利60.00元，高于螺纹钢的70.00元。'
].join('\n');
const ex = P.extract(T);
const byCol = c => ex.items.find(i => i.label.indexOf(c) === 0);
ok(ex.items.length === 12, '2 抽出个数（实得 ' + ex.items.length + '）：表1 六个、表2 六个（占比列不列），表3 整张不核');
ok(ex.tables.length === 1 && /^表3/.test(ex.tables[0]), '2 没有口径的表整张列入「未覆盖」：' + JSON.stringify(ex.tables));
ok(byCol('销售量').said === 10 && byCol('销售量').dp === 3 && byCol('销售量').unit === '吨', '2 数值、小数位、单位取对');
ok(byCol('毛利润').said === -0.05, '2 负数取对');
ok(ex.sentences.length === 1 && ex.sentences[0].word === '高于' && ex.sentences[0].aSaid === 60 && ex.sentences[0].bSaid === 70, '2 句子里的「高于」判断抽出');
ok(!ex.items.some(i => /占比/.test(i.label)), '2 占比列不抽');

// ---- 3 核对 ----
const SP = (k, q, sale, cogs, gross) => ({ specKey: k, quantityMilli: q, saleFen: sale, cogsFen: cogs, grossFen: gross });
const doc = {
  summary: { quantityMilli: 10000, saleFen: 850000, cogsFen: 900000, grossFen: -50000 },
  specs: [SP('Φ25×12000', 8000, 700000, 720000, -20000), SP('Φ8（盘螺）', 2000, 150000, 180000, -30000)],
  detail: { customers: [{ customerName: '甲公司', quantityMilli: 10000, saleFen: 850000, cogsFen: 900000, grossFen: -50000 }] },
  inventory: { quantityMilli: 145000, bookValueFen: 0, specs: [{ quantityMilli: 1 }, { quantityMilli: 2 }, { quantityMilli: 3 }, { quantityMilli: 0 }] }
};
doc.inventory.bookValueFen = 14010000;
const c1 = P.compare(ex, { role: 'boss', doc });
const R = lab => c1.rows.find(r => r.label.indexOf(lab) === 0);
ok(R('销售量').state === 'ok' && R('销售量').sys === '10.000' && R('销售量').diff === '0.000', '3 销售量：10.000 对上');
ok(R('期末库存').state === 'ok' && R('期末规格数').state === 'ok' && R('期末规格数').sys === '3', '3 期末库存、规格数（不数 0 吨规格）对上');
ok(R('毛利润').state === 'ok' && R('毛利润').sys === '-0.050', '3 毛利润 −500 元＝−0.050 万元对上');
ok(R('库存货值').state === 'ok', '3 库存货值 14.010 万元对上（FIFO）');
ok(R('入库车数').state === 'none' && R('入库车数').sys === '' && /没有/.test(R('入库车数').why), '3 入库车数系统没有口径：「未取到」，不近似');
ok(R('螺纹钢 销量').state === 'ok' && R('盘螺 销量').state === 'ok', '3 品类行按规格键含「盘螺」分开合');
ok(R('螺纹钢 吨钢毛利').state === 'diff' && R('螺纹钢 吨钢毛利').sys === '-25.00' && R('螺纹钢 吨钢毛利').diff === '+95.00', '3 吨钢毛利：报告 70.00、系统 −25.00，差 +95.00 标「有差」（' + R('螺纹钢 吨钢毛利').sys + '/' + R('螺纹钢 吨钢毛利').diff + '）');
ok(R('螺纹钢 毛利率').state === 'diff' && R('螺纹钢 毛利率').sys === '-2.86', '3 毛利率按 毛利÷销售额（−20000÷700000＝−2.86%）');
// 四舍五入同位
const ex2 = P.extract('表1  x\n项目  数值\n销售量（吨）  10.001\n');
ok(P.compare(ex2, { role: 'boss', doc: { summary: { quantityMilli: 10001 }, inventory: {}, specs: [] } }).rows[0].state === 'ok', '3 同位相等 10.001 对上');
const ex3 = P.extract('表1  x\n项目  数值\n销售量（吨）  10.0\n');
ok(P.compare(ex3, { role: 'boss', doc: { summary: { quantityMilli: 10049 }, inventory: {}, specs: [] } }).rows[0].state === 'ok', '3 按报告写的 1 位小数四舍五入后比：10.049→10.0 对上');
ok(P.compare(ex3, { role: 'boss', doc: { summary: { quantityMilli: 10050 }, inventory: {}, specs: [] } }).rows[0].state === 'diff', '3 10.050→10.1，与报告 10.0 差 −0.1');
// 读不到
const c0 = P.compare(ex, { role: 'boss', doc: null });
ok(c0.counts.none === c0.counts.n && c0.rows.every(r => r.sys === '' && /读不到/.test(r.why)), '3 周报读不到：全部「未取到」、无系统值');

// ---- 4 写反 ----
const j = c1.judg[0];
ok(j && j.state === 'reversed' && j.said === '高于' && j.sys === '低于', '4 报告「盘螺高于螺纹钢」，系统算盘螺 −15.00 < 螺纹钢 −25.00？按系统值实得：' + j.sys + '（' + JSON.stringify(j.cells) + '）');
const d2 = JSON.parse(JSON.stringify(doc)); d2.specs[1].grossFen = 10000;   // 盘螺 +50 元/吨
const j2 = P.compare(ex, { role: 'boss', doc: d2 }).judg[0];
ok(j2.state === 'ok' && j2.sys === '高于', '4 系统里盘螺确实高于螺纹钢：不报写反');
const jn = P.compare(ex, { role: 'boss', doc: null }).judg[0];
ok(jn.state === 'reversed' && jn.by === 'report', '4 系统读不到时按报告自己的两个数比（60<70 写成高于＝自相矛盾）仍报写反，出处标「报告」');

// ---- 5 业务经理 ----
const cs = P.compare(ex, { role: 'sales', doc });
const S_ = lab => cs.rows.find(r => r.label.indexOf(lab) === 0);
ok(S_('期末库存').state === 'ok' && S_('期末规格数').state === 'ok', '5 业务经理能核库存吨数和规格数');
ok(S_('销售量').state === 'noauth' && S_('销售量').sys === '' && S_('销售量').diff === '', '5 业务经理核销售量：「无权核」且不带系统值');
ok(S_('库存货值').state === 'noauth' && S_('毛利润').state === 'noauth', '5 货值、毛利润：无权核');
ok(cs.rows.filter(r => r.state === 'noauth').every(r => r.sys === '' && r.diff === '' && !r.field) && !JSON.stringify(cs).match(/-25\.00/), '5 业务经理看不了的行：系统值、差、口径名都为空；系统才有的 −25.00 不出现');
ok(cs.judg[0].state === 'noauth' && cs.judg[0].cells.length === 0, '5 文字判断：业务经理无权核、不给两个数');

// ---- 6 程序句、数字闸 ----
const sent = P.sentence(c1.counts);
ok(/^抽出 \d+ 个数，\d+ 个对上/.test(sent) && /处文字判断写反。$/.test(sent), '6 程序句：' + sent);
ok(P.checkSum('抽出 ' + c1.counts.n + ' 个数，' + c1.counts.ok + ' 个对上，有几处要看。', sent) !== null, '6 回文数字都在程序句里：采用');
ok(P.checkSum('抽出 9 个数，7 个对上，差 1234 元。', sent) === null, '6 回文多出 1234：退回程序句');
ok(P.checkSum('第一行\n第二行', sent) === null && P.checkSum('字'.repeat(61), sent) === null && P.checkSum('', sent) === null, '6 多行、超 60 字、空：退回程序句');
ok(P.checkSum('全部对上，没有写反。', '抽出 3 个数，3 个对上。') === '全部对上，没有写反。', '6 无数字回文采用');
ok(P.sentence({ n: 0, ok: 0, diff: 0, none: 0, noauth: 0, rev: 0 }) === '没从报告里抽到可核的数。', '6 抽不到数：专句');

// ---- 7 样本 ----
const SAMPLE = '/Users/machao/Downloads/闻喜厂边库10月份运营情况报告.docx';
if (fs.existsSync(SAMPLE)) {
  const t = require('../cloudfunctions/ai/docx.js').docxText(fs.readFileSync(SAMPLE)).text;
  const e = P.extract(t);
  ok(JSON.stringify(P.periodOf(t)) === '{"start":"2026-10-01","end":"2026-10-27"}', '7 样本期间：10-01～10-27');
  ok(e.items.length === 262 && e.tables.length === 3, '7 样本：抽出 262 个数，三张表整张不核（' + e.items.length + '/' + e.tables.length + '）');
  ok(e.sentences.length === 1 && e.sentences[0].aSaid === 64.37 && e.sentences[0].bSaid === 67.21 && e.sentences[0].word === '高于', '7 样本：抓到「盘螺 64.37 高于螺纹钢 67.21」');
  const cj = P.compare(e, { role: 'boss', doc: null }).judg[0];
  ok(cj.state === 'reversed', '7 样本：写反被查出（盘螺 64.37 低于 螺纹钢 67.21）');
} else console.log('  （样本文件不在本机，7 组跳过——未验）');

console.log('结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（共 ' + n + ' 项）'));
process.exit(bad ? 1 : 0);
