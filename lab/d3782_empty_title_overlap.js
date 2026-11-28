// ============ 演练 d3782 · 问132 空态文字与「已开销售结算单」小标题不许重叠 ============
// 用户真机：提货页「没有在办的计划」与下方「已开销售结算单」小标题压在一起。
// 根因：planexport 的 .card{padding-top:0 !important} 是给提货单据卡（.bp 自带顶栏）用的，
// 结算单卡没有顶栏，标题顶着卡边；修法＝结算单卡单独补顶部内边距，空态提示与小标题全在文档流里。
// 本演练静态核 wxml/wxss（planexport 真本 + pickup-tool 生成物），并带反证：把修法拿掉／加回负外边距，必须判红。
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..') + '/miniprogram/pages/';
let bad = 0;
const ck = (n, ok) => { if (!ok) bad++; console.log((ok ? '  ✔ ' : '  ✗ ') + n); };

// 取某选择器的全部声明块（粗略解析，够用）
function rules(css, sel) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while ((m = re.exec(css))) {
    if (m[1].split(',').map(s => s.trim()).includes(sel)) out.push(m[2]);
  }
  return out;
}
// 判定：返回问题列表（空＝通过）
function judge(wxml, wxss) {
  const bads = [];
  if (!/<view class="card donec[^"]*"[^>]*wx:if="\{\{doneList\.length\}\}">\s*<view class="sec secd">已开销售结算单/.test(wxml)) bads.push('结算单卡缺 donec/secd 类');
  const donec = rules(wxss, '.card.donec').join(';');
  const pt = /padding-top:\s*(\d+)rpx\s*!important/.exec(donec);
  if (!pt || +pt[1] < 32) bads.push('结算单卡顶部内边距缺失（会被 .card{padding-top:0 !important} 压成 0）');
  if (pt && +pt[1] % 8) bads.push('顶部内边距不在 8rpx 网格');
  const flow = [].concat(rules(wxss, '.card.donec'), rules(wxss, '.secd'), rules(wxss, '.ptip')).join(';');
  if (/margin(-top|-bottom)?:[^;]*-\d/.test(flow)) bads.push('空态/小标题/结算单卡出现负外边距');
  if (/position:\s*(absolute|fixed)/.test(flow)) bads.push('空态/小标题出现绝对定位');
  if (/(^|;)\s*height:\s*\d/.test(flow)) bads.push('空态/小标题出现固定高度');
  for (const d of flow.matchAll(/(?:padding|margin)[a-z-]*:\s*([^;]*)/g)) for (const m of d[1].matchAll(/(\d+)rpx/g)) if (+m[1] % 8) bads.push('间距 rpx 不在 8 网格：' + m[0]);   // 只查间距，字号不在此列
  return bads;
}

for (const pg of ['planexport', 'pickup-tool']) {
  console.log('① ' + pg);
  const wxml = fs.readFileSync(root + pg + '/index.wxml', 'utf8');
  const wxss = fs.readFileSync(root + pg + '/index.wxss', 'utf8');
  const r = judge(wxml, wxss);
  ck(pg + ' 通过判定' + (r.length ? '：' + r.join('；') : ''), r.length === 0);

  console.log('② 反证（' + pg + '）');
  const noFix = wxss.replace(/\.card\.donec\{[^}]*\}/, '');
  ck('拿掉补内边距规则必须判红', judge(wxml, noFix).length > 0);
  ck('加回负外边距必须判红', judge(wxml, wxss + '\n.secd{ margin-top:-24rpx; }').length > 0);
  ck('小标题改绝对定位必须判红', judge(wxml, wxss + '\n.ptip{ position:absolute; }').length > 0);
  ck('固定高度必须判红', judge(wxml, wxss + '\n.ptip{ height:64rpx; }').length > 0);
  ck('网格外 rpx（30）必须判红', judge(wxml, wxss + '\n.secd{ padding-top:30rpx; }').length > 0);
  ck('wxml 去掉类名必须判红', judge(wxml.replace('card donec', 'card'), wxss).length > 0);
}

console.log('③ 全站同类：凡 .card{padding-top:0 !important}，页内所有无顶栏的 .card 小标题卡都须另补');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const zero = walk(path.resolve(root, '..')).filter(f => f.endsWith('.wxss')).filter(f => /\.card\s*\{\s*padding-top:\s*0\s*!important/.test(fs.readFileSync(f, 'utf8')));
ck('零顶距的全局 .card 只在提货单据卡页（planexport / pickup-tool），清单：' + zero.map(f => path.relative(root, f)).join('、'),
   zero.every(f => /planexport|pickup-tool/.test(f)));

console.log('④ 生成物一致（lab/pgmod.py --check）');
const o = require('child_process').spawnSync('python3', [path.resolve(__dirname, 'pgmod.py'), '--check'], { encoding: 'utf8' });
ck('pgmod --check ok', /ok\s*$/.test(o.stdout.trim()) && o.status === 0);

console.log(bad ? '\n✗ 共 ' + bad + ' 项不过' : '\n✔ d3782 全过');
process.exit(bad ? 1 : 0);
