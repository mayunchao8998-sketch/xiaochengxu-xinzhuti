// 问499 用户令改看板，审核 11-03 准重钉：冻结区哈希（_chk113lib.js 的 FROZEN_SHA）已重钉，原因见该文件；本文件判据不变
// 问113-H 守卫（十条设计规矩 第 8 条 字号，照融合稿 08 节原文）：
//  ① 非冻结 wxss／wxml 内联 font-size 字面值处数为 0（只许 var(--fs-1..4/num)；font-size:0 仅骨架屏收字用，封顶 ZERO_CAP 处）；
//  ② 字号 token --fs-1..4 ＝ 24/28/32/40rpx、--fs-num ＝ 56rpx；
//  ③ 用 docs/ui-preview/rt/render2.js 渲染领导审批、业务经理计划、任务中心三页，真浏览器量：
//     .nmk／.tcl／.ck／.gk-l／.ap-l 标签不得折行、不得被截断（省略号／溢出）、不得超列宽；
//     任务中心 5～6 格换行后：每行首格不带分隔线、两行列左缘对齐；
//  ④ 冻结区哈希不变；⑤ 非冻结 wxss／wxml 的 font-weight 只许 400／600（inherit 与 var() 放行），其余判红。
// 反证：每条断言都有一个注入的错必须判红；渲染量法用「标签放大」「截断」「首格带竖线」「列错位」四个注入反证。
const fs = require('fs'), os = os_(), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
function os_() { return require('os'); }
const L = require('./_chk113lib.js');
const ZERO_CAP = 4;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SEL = '.nmk,.tcl,.ck,.gk-l,.ap-l';
// 11-02 问469／问471：AI 页（pages/aiask/ 下）字重只用 400／500，故 500 只在该目录放行，其余目录仍只许 400／600
const WEIGHT_OK = /^(400|600|inherit|var\(.*\))$/;

function literals(t) {
  const out = []; const s = L.stripC(t);
  for (const m of s.matchAll(/(?<![-\w])font-size\s*:\s*([^;}\n]*)/g)) out.push(m[1].replace(/["'<].*$/s, '').trim().replace(/\s*!important$/, ''));
  return out;
}
function render(rootMp, extraCss) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chkfont-'));
  const cfg = path.join(dir, 'cfg.js'), html = path.join(dir, 'o.html');
  const base = { gx: 0, gy: 0, loading: false, ready: true, error: '', canUse: true, canWrite: true, on: true, lite: false };
  // 数格标签取 utils/todaycard.js 的 SHORT 简称（真页就是这些）；领导审批第一格带待批金额
  // 数据取真页最坏情形：领导审批 4 格（PICK 四项的 SHORT 简称，第一格再带「待批金额（万元）」）
  const tc = [{ label: '需用计划', n: 12, amt: '1234.567' }, { label: '单据申请', n: 3 }, { label: '注册申请', n: 5, bad: true }, { label: '亏损待放行', n: 1, bad: true }];
  // 业务经理计划 3 格、库管／结算 3 格取 SHORT 里最长的简称（8 字）；问1004-69：业务经理计划页第三格照真页改「锁货待补司机」（提货申请单待导出是库管页的，不在这页）
  const tc2 = [{ label: '客户计划待审核', n: 4 }, { label: '计划待补车牌', n: 3 }, { label: '锁货待补司机', n: 2 }];
  const pa = Object.assign({}, base, { seg: 'todo', todayOk: true, topCells: tc, greet: '早上好', todayRow: { title: '3 张超时', sub: '等审批超 24 小时', tag: '去看' },
    segs: [{ k: 'todo', t: '待我办', n: '12' }, { k: 'done', t: '已处理', n: '' }], withdraws: [], aip: [], ldr: [],
    list: [{ _id: 'p1', schemeCode: 'SJJH-202610-001', customerName: '测试甲建设有限公司', w: '128.500', amt: '1,234,567.89', credit: false, abnK: '', t: '10-28 09:30', byName: '李杰',
      pl: { has: true, grossText: '12,345.67', rateNum: '3.450', fifo: true, neg: false }, specs: [], done: '' }] });
  const sp = Object.assign({}, base, { todayOk: true, greet: '早上好', todayCells: tc2, todayRow: { title: '3 张待认领', sub: '计划池', tag: '去看' }, aip: [], pool: [], mine: [] });
  const mkTask = (key, cs) => ({ key: key, taskType: 'order', icon: 'box', tone: 'quo', type: '出库单', title: 'Φ16×9000', party: '测试甲建设有限公司', tons: '30.000', day: '10-28',
    cells: cs.map(c => ({ k: c[0], v: c[1], u: c[2] || '', am: !!c[3] })), steps: [], reason: '', gap: '', status: '待审批', btn: '办理', owner: '', group: 'mine', waitH: 36 });
  const tk = Object.assign({}, base, { err: false, deny: false, cur: 'mine', seg: true, tab: 'auto', wReady: true, head: '', bars: [], gstate: '', more: false,
    tiles: [{ g: 'mine', name: '我的', n: '5', on: true }, { g: 'exception', name: '异常', n: '2', er: true }],
    list: [
      mkTask('a|1', [['吨数', '30.000', '吨'], ['车数', '2'], ['金额（万元）', '12.345'], ['毛利（万元）', '−1.234', '', 1], ['日期', '10-28'], ['已等待（小时）', '36', '', 1]]),   // 6 格：换行
      mkTask('a|2', [['吨数', '30.000', '吨'], ['车数', '2'], ['金额（万元）', '12.345'], ['日期', '10-28'], ['已等待（小时）', '36', '', 1]]),   // 5 格：换行
      mkTask('a|3', [['金额（万元）', '12.345'], ['毛利（万元）', '−1.234', '', 1], ['日期', '10-28'], ['已等待（小时）', '36', '', 1]]),   // 4 格最宽标签组合
      mkTask('a|4', [['吨数', '31.205', '吨'], ['车数', '2'], ['日期', '10-27'], ['已等待（小时）', '26', '', 1]])   // 预览 P4 ② 的 4 格
    ] });
  const C = { title: 'chk', rows: [['', '', 'r', [['planapprove', ''], ['salesplan', ''], ['taskcenter', '']]]],
    r: { planapprove: { nav: 'x', data: pa }, salesplan: { nav: 'x', data: sp }, taskcenter: { nav: 'x', data: tk } } };
  fs.writeFileSync(cfg, 'module.exports=' + JSON.stringify(C));
  if (process.env.CHK_FONT_CFG_OUT) fs.writeFileSync(process.env.CHK_FONT_CFG_OUT, 'module.exports=' + JSON.stringify(C));   // 出核图用：把同一份数据帧落盘
  cp.execFileSync('node', [path.join(L.ROOT, 'docs/ui-preview/rt/render2.js'), html, cfg], { env: Object.assign({}, process.env, { MP_ROOT: rootMp }), stdio: 'pipe', timeout: 120000 });
  const probe = `<style>${extraCss || ''}</style><script>(function(){var bad=[],cnt={};
document.querySelectorAll('.x-phone').forEach(function(ph){var pg=(ph.querySelector('.x-scroll')||{className:''}).className.replace(/.*pg-(\\S+).*/,'$1');
 ph.querySelectorAll('${SEL}').forEach(function(e){var r=e.getBoundingClientRect();if(!r.width)return;var k=pg+' '+e.className.split(' ')[0];cnt[k]=(cnt[k]||0)+1;
  var rg=document.createRange();rg.selectNodeContents(e);var rr=rg.getClientRects(),lines=0,last=-1e9;for(var i=0;i<rr.length;i++){if(Math.abs(rr[i].top-last)>3){lines++;last=rr[i].top}}
  var pr=e.parentElement.getBoundingClientRect();
  var cs=getComputedStyle(e),cut=(cs.overflow!=='visible'&&cs.textOverflow==='ellipsis');if(lines>1||cut||e.scrollWidth>e.clientWidth+1||r.right>pr.right+1)bad.push(pg+' '+e.className.split(' ')[0]+'「'+e.textContent.trim()+'」'+lines+'行 '+Math.round(r.width)+'/'+Math.round(pr.width));});
 ph.querySelectorAll('.tcg').forEach(function(tg){var cs=[].slice.call(tg.children).filter(function(c){return c.classList.contains('tcc')});if(cs.length<2)return;cnt[pg+' tcg']=(cnt[pg+' tcg']||0)+1;
  var ls=cs.map(function(c){return c.getBoundingClientRect()}),w0=ls[0].width;
  ls.forEach(function(r,i){if(Math.abs(r.width-w0)>1)bad.push(pg+' 今日卡四格列宽不等「'+cs[i].textContent.trim().slice(0,6)+'」'+Math.round(r.width)+'/'+Math.round(w0));if(i>0&&Math.abs(r.top-ls[i-1].top)>3){if(Math.abs(r.left-ls[0].left)>1)bad.push(pg+' 今日卡换行后首格没对齐第1列 第'+(i+1)+'格')}else if(i>0&&Math.abs((r.left-ls[i-1].left)-(ls[1].left-ls[0].left))>1)bad.push(pg+' 今日卡列间距不均 第'+(i+1)+'格')});
  cs.forEach(function(c){if(c.querySelector('.tcam'))bad.push(pg+' 待批金额行钻进了格子里，会撑宽该列')})});
 ph.querySelectorAll('.tcc3.amtc').forEach(function(am){cnt[pg+' tcam']=(cnt[pg+' tcam']||0)+1;var l=am.querySelector('.tcl'),r=l.getBoundingClientRect(),ar=am.getBoundingClientRect();if(l.scrollWidth>l.clientWidth+1||r.height>40||r.right>ar.right+1)bad.push(pg+' 待批金额标签被截断或折行（卡片格）')});
 ph.querySelectorAll('.tcam').forEach(function(am){cnt[pg+' tcam']=(cnt[pg+' tcam']||0)+1;var l=am.querySelector('.tcl'),r=l.getBoundingClientRect(),ar=am.getBoundingClientRect();if(l.scrollWidth>l.clientWidth+1||r.height>40||r.right>ar.right+1)bad.push(pg+' 待批金额标签被截断或折行')});
 ph.querySelectorAll('.ng').forEach(function(ng){var gcs=[].slice.call(ng.children).filter(function(c){return c.classList.contains('gc')});if(!gcs.length)return;
  var nr=ng.getBoundingClientRect(),rows={};
  gcs.forEach(function(g){var r=g.getBoundingClientRect();cnt[pg+' gc']=(cnt[pg+' gc']||0)+1;if(r.right>nr.right+1||r.left<nr.left-1)bad.push(pg+' 数格超出容器「'+g.textContent.trim().slice(0,8)+'」');var k=Math.round(r.top);(rows[k]=rows[k]||[]).push({g:g,l:r.left});});
  var ks=Object.keys(rows).sort(function(a,b){return a-b});cnt[pg+' rows'+ks.length]=(cnt[pg+' rows'+ks.length]||0)+1;
  ks.forEach(function(k){var f=rows[k][0].g;if(parseFloat(getComputedStyle(f).borderLeftWidth)>0)bad.push(pg+' 行首格带分隔线「'+f.textContent.trim().slice(0,8)+'」')});
  if(ks.length>1){rows[ks[0]].forEach(function(x,i){ks.slice(1).forEach(function(k){var y=rows[k][i];if(y&&Math.abs(y.l-x.l)>1)bad.push(pg+' 两行第 '+(i+1)+' 列错位')})})}});
});
 var o=document.createElement('pre');o.id='chkout';o.textContent=JSON.stringify({cnt:cnt,bad:bad});document.body.appendChild(o);})();</script>`;
  const probed = path.join(dir, 'p.html');
  fs.writeFileSync(probed, fs.readFileSync(html, 'utf8').replace('</body>', probe + '</body>'));
  let dom = '', lastErr = null;
  for (let k = 0; k < 3 && !dom; k++) {   // 无头 Chrome 偶发起不来：独立用户目录、最多试 3 次，3 次都不行才算红
    try { dom = cp.execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(dir, 'u' + k), '--virtual-time-budget=3000', '--dump-dom', 'file://' + probed], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 120000, maxBuffer: 1 << 28 }).toString(); } catch (e) { lastErr = e; }
  }
  if (!dom) throw lastErr || new Error('Chrome 没出 DOM');
  const m = /<pre id="chkout">([^<]*)<\/pre>/.exec(dom);
  fs.rmSync(dir, { recursive: true, force: true });
  if (!m) throw new Error('渲染量不到结果（Chrome 未出 chkout）');
  return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
}

const PROOF = {   // 量法反证：往渲染结果里注入一个错，量法必须判红
  '标签放大到 60px': '.ck,.nmk,.tcl,.gk-l,.ap-l{font-size:60px!important}',
  '标签被省略号截断': '.tcl{display:block;width:40px;overflow:hidden;text-overflow:ellipsis}',
  '换行后行首格带分隔线': '.ng.w3 .gc:nth-child(3n+1){border-left:1px solid #000!important}',
  '换行后第二行列错位': '.ng.w3 .gc:nth-child(4){margin-left:30px}',
  '今日卡第一格被撑宽（间距不均）': '.tcc:first-child{flex:0 0 auto!important;padding-right:60px!important}',
  '待批金额标签折行': '.tcam .tcl,.tcc3.amtc .tcl{white-space:normal!important;width:20px!important}'
};
let R = null, renderErr = ''; const RP = {};
try { const root = process.env.CHK_FONT_ROOT || L.MP; R = render(root); for (const k of Object.keys(PROOF)) RP[k] = render(root, PROOF[k]); } catch (e) { renderErr = String(e.message || e); }

const MUTS = [
  { name: 'app.wxss 价格表块 .dpc1 字重 500→600（冻结哈希须红）', fn: (t, f) => f === 'app.wxss' ? t.replace('.dpc1{ flex:1.25; font-weight:500; }', '.dpc1{ flex:1.25; font-weight:600; }') : t },
  { name: 'app.wxss 加 font-size:26rpx', fn: (t, f) => f === 'app.wxss' ? t + '\n.zz{font-size:26rpx;}\n' : t },
  { name: 'app.wxss 加 font-size:24rpx（字号在档内但写成字面值）', fn: (t, f) => f === 'app.wxss' ? t + '\n.zz{font-size:24rpx;}\n' : t },
  { name: 'app.wxss 加 font-size:20rpx（小于最小 24）', fn: (t, f) => f === 'app.wxss' ? t + '\n.zz{font-size:20rpx;}\n' : t },
  { name: '某页 wxss 加 font-size:30rpx', fn: (t, f) => f === 'pages/salesplan/index.wxss' ? t + '\n.zz{font-size:30rpx;}\n' : t },
  { name: '大字加回 76rpx', fn: (t, f) => f === 'pages/profit/index.wxss' ? t + '\n.zz{font-size:76rpx;}\n' : t },
  { name: 'font-size:0 处数超封顶', fn: (t, f) => f === 'app.wxss' ? t + '\n' + '.zz{font-size:0;}\n'.repeat(ZERO_CAP + 1) : t },
  { name: '某页 wxss 加 font-weight:500', fn: (t, f) => f === 'pages/salesplan/index.wxss' ? t + '\n.zz{font-weight:500;}\n' : t },
  { name: '某页 wxss 加 font-weight:700', fn: (t, f) => f === 'pages/profit/index.wxss' ? t + '\n.zz{font-weight:700;}\n' : t },
  { name: 'token --fs-2 改成 26rpx', fn: (t, f) => f === 'app.wxss' ? t.replace('--fs-2:28rpx', '--fs-2:26rpx') : t },
  { name: '--fs-num-l 64rpx 缩成 56rpx', fn: (t, f) => f === 'app.wxss' ? t.replace('--fs-num-l:64rpx', '--fs-num-l:56rpx') : t },
  { name: '删掉 --fs-num', fn: (t, f) => f === 'app.wxss' ? t.replace(/--fs-num:56rpx;?/, '') : t },
  { name: '冻结区 wxtask 字号被改', fn: (t, f) => f === 'pages/wxtask/index.wxss' ? t.replace(/font-size:\s*\d+rpx/, 'font-size:26rpx') : t },
];

L.suite('chk_font 问113-H 字号五档与数格不折行', (rd, ok, mut) => {
  const bad = [], big = [];
  let nZero = 0, nLit = 0, nVar = 0;
  const files = [...L.wxssLit, ...L.all.filter(f => f.endsWith('.wxml') && !L.isFrozen(f))];   // 问1253-06：wxssLit 不含 newscard／news 两个定稿预览字面值文件
  const wbad = []; let nW = 0;
  for (const f of files) {
    for (const v of literals(rd(f))) {
      if (/^var\(--fs-(1|2|3|4|num|num-l)\)$/.test(v)) { nVar++; continue; }
      if (v === 'var(--fs-pick)' && f === 'pages/aiask/components/pick-list/index.wxss') { nVar++; continue; }   // 问395：问168 定稿 30rpx，令牌只许 pick-list 引用
      if (v === '0') { nZero++; continue; }
      if (/\{\{/.test(v)) continue;   // wxml 里 {{}} 绑定的动态值不在此守
      nLit++; bad.push(f + ' ' + v);
    }
    for (const m of L.stripC(rd(f)).matchAll(/(?<![-\w])font-weight\s*:\s*([^;}\n"'<]*)/g)) { nW++; const v = m[1].trim().replace(/\s*!important$/, ''); if (!WEIGHT_OK.test(v) && !(/^pages\/aiask\//.test(f) && v === '500')) wbad.push(f + ' ' + v); }
  }
  ok(bad.length === 0, '① 非冻结 font-size 字面值处数为 0，全是 var(--fs-*)（字面 ' + nLit + ' 处' + (bad.length ? '：' + bad.slice(0, 4).join('；') : '') + '；var ' + nVar + ' 处）');
  ok(nZero <= ZERO_CAP, '① font-size:0（骨架屏收字）处数 ' + nZero + ' ≤ 封顶 ' + ZERO_CAP);
  ok(wbad.length === 0, '⑤ 非冻结 font-weight 只许 400／600（共 ' + nW + ' 处，离群 ' + wbad.length + (wbad.length ? '：' + wbad.slice(0, 4).join('；') : '') + '）');
  const app = rd('app.wxss');
  ok(/--fs-1:\s*24rpx/.test(app) && /--fs-2:\s*28rpx/.test(app) && /--fs-3:\s*32rpx/.test(app) && /--fs-4:\s*40rpx/.test(app) && /--fs-num:\s*56rpx/.test(app) && /--fs-num-l:\s*64rpx/.test(app), '② app.wxss 有 --fs-1..4＝24/28/32/40rpx、--fs-num＝56rpx、--fs-num-l＝64rpx（问1093-04 退回七，定稿 64 大字）');
  ok(L.frozenOk(mut), '④ 冻结区哈希不变');
  if (mut) return;   // 渲染量只在原样跑一次
  ok(!renderErr, '③ 渲染器与 Chrome 出得了数格页' + (renderErr ? '（' + renderErr + '）' : ''));
  if (R) {
    const need = ['planapprove tcl', 'salesplan tcl', 'taskcenter ck', 'planapprove gk-l', 'planapprove ap-l', 'taskcenter gc', 'taskcenter rows1', 'taskcenter rows2', 'planapprove tcg', 'planapprove tcam'];
    ok(need.every(k => R.cnt[k] > 0), '③ 三页数格标签都量到了，且任务中心 1 行卡、2 行卡都有（' + need.map(k => k + '×' + (R.cnt[k] || 0)).join('，') + '）');
    ok(R.bad.length === 0, '③ 三页数格标签 0 折行、0 截断、0 超列宽；任务中心换行后行首无分隔线、两行列对齐（' + R.bad.length + (R.bad.length ? '：' + R.bad.slice(0, 5).join('；') : '') + '）');
    for (const k of Object.keys(PROOF)) ok(RP[k] && RP[k].bad.length > 0, '③ 反证：' + k + ' 时量法判红（' + (RP[k] ? RP[k].bad.length : '?') + ' 条）');
  }
}, MUTS);
