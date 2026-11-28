// -*- coding: utf-8 -*-
// d4051 · 2026-10-31 问205-03～12 运营报告 Word：数据勾稽、版面块、OOXML 子元素顺序、公司版／单位版裁节、未封存页眉页脚与文件名。
// 判据（手写）：期初倒推＝期末（差 0）；pPr 子元素顺序 keepNext→pageBreakBefore→pBdr→tabs→spacing→ind→jc；每个 xml 部件可解析；
//   单位版不含表2/7/9/10/11 与入库／价格／库存节；真输出不含「样张假数」。
const path = require('path'), cp = require('child_process'), fs = require('fs'), os = require('os'), assert = require('assert');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const W = require('../cloudfunctions/api/weeklyreport');
const OT = require('../cloudfunctions/export/oprtext.js');
const OPR = require('../cloudfunctions/export/oprreport.js');
const { input } = require('./d600_weeklyreport_math.js');
let n = 0; const ck = (c, m) => { n++; assert(c, m); console.log('PASS', m); };
// export/index.js 要 xlsx-js-style（本克隆没装），这里只把 zipStore 及其 CRC 表按原文切出来用，不加载整个云函数
const exSrc = fs.readFileSync(path.join(__dirname, '../cloudfunctions/export/index.js'), 'utf8');
const a0 = exSrc.indexOf('const CRCT'), a1 = exSrc.indexOf('function zipStore'), a2 = exSrc.indexOf('\n}\n', a1) + 3;
assert(a0 > 0 && a1 > a0 && a2 > a1, '切出 zipStore');
const zip = new Function(exSrc.slice(a0, a2) + '\nreturn zipStore;')();

const per = { kind: 'custom', start: '2026-09-01', end: '2026-09-30' };
const doc = W.build(Object.assign({}, input, { period: per }));
const ext = W.reportExt({ sources: input.sources, period: per, today: input.today });
ck(doc.ready && ext.ver, '前提：数据可算');
ck(ext.stock.tieDiffMilli === 0 && (ext.stock.tieBad || []).length === 0, '勾稽：期初倒推＋入库−出库＝期末，差 0');
ck(ext.stock.openMilli + ext.stock.inMilli - ext.stock.outMilli === ext.stock.closeMilli, '勾稽：合计行自洽');

const f = OT.facts(doc, ext); ck(!!f, 'facts 可算');
const texts = OT.filled(OT.merge(null, f), f);
const mk = (unit, sealed) => OPR.model({ doc, ext: unit ? W.reportExt({ sources: input.sources, period: per, today: input.today, inScope: o => o.orgUnit === '电商分公司' }) : ext, unit, orgName: unit ? '电商分公司' : '闻喜厂边库', period: doc.period, sealed, revision: 3, genAt: '2026-10-03 09:30', today: '2026-10-03', texts });

function unzipTo(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd4051-')), z = path.join(dir, 'a.docx'); fs.writeFileSync(z, buf);
  cp.execFileSync('python3', ['-I', '-c', 'import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', z, path.join(dir, 'x')]);
  return path.join(dir, 'x');
}
const PPR = ['keepNext', 'pageBreakBefore', 'pBdr', 'tabs', 'spacing', 'ind', 'jc'];
function checkXml(dir) {
  const py = `
import sys,glob,xml.etree.ElementTree as ET
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
order=${JSON.stringify(PPR)}
bad=0
for f in glob.glob(sys.argv[1]+'/**/*.xml',recursive=True)+glob.glob(sys.argv[1]+'/**/*.rels',recursive=True):
    t=ET.parse(f)
    for p in t.iter(W+'pPr'):
        idx=[order.index(c.tag.replace(W,'')) for c in p if c.tag.replace(W,'') in order]
        if idx!=sorted(idx): bad+=1
print(bad)`;
  return Number(cp.execFileSync('python3', ['-I', '-c', py, dir]).toString().trim());
}
const text = dir => fs.readFileSync(path.join(dir, 'word/document.xml'), 'utf8').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

// 公司版·未封存
const mc = mk(false, false), bufC = zip(OPR.parts(mc)), dC = unzipTo(bufC);
ck(checkXml(dC) === 0, '公司版：全部部件可解析、pPr 子元素顺序正确');
const tC = text(dC);
['总体情况', '入库情况', '销售情况', '分周进出', '价格情况', '库存情况', '主要工作', '存在的问题', '下步工作安排', '表1', '表2', '表7', '表9', '表10'].forEach(k => ck(tC.indexOf(k) >= 0, '公司版含 ' + k));
ck(/暂不可用/.test(tC), '表7 无价格史时整表写「暂不可用」');
ck(tC.indexOf('样张假数') < 0, '真输出不含样张假数');
ck(mc.fileName === '闻喜厂边库运营报告-2026年9月-未封存.docx' || /-未封存\.docx$/.test(mc.fileName), '未封存文件名带「未封存」：' + mc.fileName);
const hdr = fs.readFileSync(path.join(dC, 'word/header1.xml'), 'utf8'), ftr = fs.readFileSync(path.join(dC, 'word/footer1.xml'), 'utf8');
ck(/数据未封存/.test(hdr) && /以生成时为准/.test(ftr) && /2026-10-03 09:30/.test(ftr), '未封存页眉页脚文字');
ck(/PAGE/.test(ftr) && /NUMPAGES/.test(ftr), '页脚有 PAGE／NUMPAGES 域');
ck(/pageBreakBefore/.test(fs.readFileSync(path.join(dC, 'word/document.xml'), 'utf8')), '有分页');
// 已封存
const ms = mk(false, true), dS = unzipTo(zip(OPR.parts(ms)));
ck(!/-未封存/.test(ms.fileName) && /快照 revision 3/.test(fs.readFileSync(path.join(dS, 'word/header1.xml'), 'utf8')) && !/数据未封存/.test(fs.readFileSync(path.join(dS, 'word/footer1.xml'), 'utf8')), '已封存：文件名无后缀、页眉写 revision、页脚不写未封存');
ck(/快照 revision 3/.test(text(dS)), '版本行写 revision');
// 单位版
const mu = mk(true, false), dU = unzipTo(zip(OPR.parts(mu))), tU = text(dU);
ck(checkXml(dU) === 0, '单位版：XML 顺序正确');
['入库情况', '价格情况', '库存情况', '表2', '表7', '表9', '表10', '表11', '库存货值', '采购金额', '资金占用'].forEach(k => ck(tU.indexOf(k) < 0, '单位版不含 ' + k));
ck(tU.indexOf('销售情况') >= 0 && tU.indexOf('分周进出') >= 0 && /二、销售情况/.test(tU), '单位版节号顺延：二、销售情况');
ck(/电商分公司/.test(tU) && /全公司在库/.test(tU), '单位版用单位名并有全公司在库一格');
// 文件名三种
ck(OPR.fileName({ period: { kind: 'lastWeek', current: ['2026-10-20', '2026-10-26'] }, orgName: '闻喜厂边库', sealed: false }) === '闻喜厂边库运营报告-上周(10-20～10-26)-未封存.docx', '上周文件名');
ck(OPR.fileName({ period: { kind: 'month', current: ['2026-10-01', '2026-10-31'] }, orgName: '闻喜厂边库', sealed: false }) === '闻喜厂边库运营报告-2026年10月-未封存.docx', '本月文件名');
console.log('d4051：通过 ' + n + '、失败 0');
if (process.env.D4051_DUMP) { fs.writeFileSync(process.env.D4051_DUMP, zip(OPR.parts(mc))); fs.writeFileSync(process.env.D4051_DUMP + '.unit', zip(OPR.parts(mu))); }
