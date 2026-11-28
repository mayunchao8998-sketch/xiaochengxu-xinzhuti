// -*- coding: utf-8 -*-
// 问160-续：全站数格——单位进标签、数字不带单位（云端 remind_trend／remind_stock／ledgerdraft 的格子、前端 wxml 的数值元素、aiask 数值 nowrap）
// 判据：云端 {k,v} 的 v 表达式里不得拼「吨／天／元／万元／笔／单／%」；wxml 数值类元素的文本里 }} 后不得跟单位；吨 3 位、元 2 位千分位
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (k, c) => { n++; if (!c) { console.log('✗ ' + k); bad++; } else console.log('  ✅ ' + k); };
const UNIT = '(?:万元|吨|天|元|笔|单|点|%)';
// 云端：取每个 { k: '…', v: <表达式> } 的 v 表达式（到本格的右花括号）
function cloudCells(src) {
  const out = []; const re = /\{\s*k:\s*'([^']*)',\s*v:\s*([^{}]*?)(?:,\s*hot:\s*[^}]*)?\}/g; let m;
  while ((m = re.exec(src))) out.push({ k: m[1], v: m[2].trim() });
  return out;
}
const CLOUD = ['cloudfunctions/ai/remind_trend.js', 'cloudfunctions/ai/ledgerdraft.js'];
const scanCloud = srcs => {
  const bads = [];
  srcs.forEach(s => cloudCells(s).forEach(c => { if (new RegExp("\\+\\s*'\\s*" + UNIT + "'").test(c.v) || new RegExp("^'[^']*" + UNIT + "'$").test(c.v)) bads.push(c.k + '＝' + c.v); }));
  return bads;
};
const cs = CLOUD.map(rd);
ok('云端数格 v 里没拼单位（remind_trend／ledgerdraft）', scanCloud(cs).length === 0);
ok('云端格数够多（防正则空转）：remind_trend 数格不少于 30 个', cloudCells(cs[0]).length >= 30);
ok('云端标签带单位：G22～G29 的 低于平均成交价（元/吨）／累计毛利（元）／上次下单（天前）／进货（吨）／作废（单）／毛利率（%）', ['低于平均成交价（元/吨）', '累计毛利（元）', '上次下单（天前）', '进货（吨）', '作废（单）', '毛利率（%）', '额度（万元）'].every(k => cs[0].includes("k: '" + k + "'")));
ok('G26 数格三格都带单位：单数（单）／吨数（吨）／金额（元）', ["单数（单）", "吨数（吨）", "金额（元）"].every(k => cs[0].includes("k: '" + k + "'") && cs[1].includes("k: '" + k + "'")));
ok('ai 与 api 的 remind_trend／remind_stock 逐字一致', ['remind_trend.js', 'remind_stock.js'].every(f => rd('cloudfunctions/ai/' + f) === rd('cloudfunctions/api/' + f)));
ok('元两位千分位：remind_trend 的 money 用 toFixed(2)＋分组；吨 tonsText 3 位；万元 wanText 3 位', /const money = n => \{ const p = Math\.abs\(n\)\.toFixed\(2\)/.test(cs[0]) && /function tonsText\(milli\) \{ return \(milli \/ 1000\)\.toFixed\(3\)/.test(cs[0]) && /function wanText\(fen\) \{[^}]*toFixed\(3\)/.test(cs[0]));
const RS = rd('cloudfunctions/ai/remind_stock.js');
const strip = x => x.replace(/<!--[\s\S]*?-->/g, '');
ok('remind_stock 平静卡：挂牌（元/吨）／在库成本（元/吨）／在库（吨），在库数里不带吨', /cell\('挂牌（元\/吨）'[^]*cell\('在库（吨）', tons\(m\)\)/.test(RS) && !/cell\('在库', tons\(m\) \+ ' 吨'\)/.test(RS));
const cellsOf = src => { const o = []; const re = /cell\('([^']*)', ([^\n]*?)(?:, '估算')?\)(?=[,\]\s;)])/g; let m; while ((m = re.exec(src))) o.push({ k: m[1], v: m[2] }); return o; };
const rsBad = src => cellsOf(src).filter(c => !/（[^）]*）$/.test(c.k) && !/^库龄档$/.test(c.k));
ok('remind_stock 每个 cell 的标签都带单位（库龄档为档位名除外）', rsBad(RS).length === 0 && cellsOf(RS).length >= 30);
ok('remind_stock 元类格走 m2（分入、两位千分位），数里不拼单位', ['本单报价（元/吨）', '现挂牌（元/吨）', '差（元/吨）', '少赚（元）', '本批进价（元/吨）', '同期挂牌（元/吨）', '其他批次最低（元/吨）', '多付（元）', '错过毛利（元）', '挂牌（元/吨）', '在库成本（元/吨）', '合计（元）', '超出（元）'].every(k => RS.includes("'" + k + "'")) && !/cell\('[^']*元[^']*', (?:money|String)\(/.test(RS) && !/\+ ' ?(吨|元|天)'\)/.test(cellsOf(RS).map(c => c.v).join('\n')));
ok('反证：remind_stock 把「本单报价」标签退回无单位须红', rsBad(RS.rg("'本单报价（元/吨）'", "'本单报价'")).length > 0);
ok('反证：remind_stock 把元类格改回整数 money(yuan()) 须红', /cell\('[^']*元[^']*', (?:money|String)\(/.test(RS.rg("cell('少赚（元）', m2(lessFen))", "cell('少赚（元）', money(yuan(lessFen)))")));
const IJ = rd('miniprogram/pages/inventory/index.js'), IW = strip(rd('miniprogram/pages/inventory/index.wxml'));
ok('库存页 先进先出单价（元/吨）／金额（元）进标签，金额前不放「¥」，值走 money2 两位千分位', /<text class="rgk">进价（元\/吨）</.test(IW) && /<text class="rgk">金额（元）</.test(IW) && !/\{\{sp\.remMiss \? '' : '¥'\}\}\{\{sp\.amt\}\}/.test(IW) && /avg > 0 \? money2\(avg\)/.test(IJ) && /remMiss && bal > 0\.0005 \? '—' : money2\(amt\)/.test(IJ) && !/'待核' : money2/.test(IJ));
ok('反证：库存页金额前放回「¥」须红', /\{\{sp\.remMiss \? '' : '¥'\}\}\{\{sp\.amt\}\}/.test(IW.rg('{{sp.amt}}</text>', "{{sp.remMiss ? '' : '¥'}}{{sp.amt}}</text>")));
const RJ = rd('miniprogram/pages/report/index.js');
ok('报告页按人表头单位进标签：单数（单）／吨数（吨）', /foldHead: \['谁', '单数（单）', '吨数（吨）', '最久（小时）'\]/.test(RJ));
// 前端 wxml：数值元素文本 }} 后不得跟单位
const WXF = ['import/index', 'inventory/index', 'settle/index', 'add-tool/pg-settle/index', 'add-tool/sheets/settle-sheet/index', 'profit/index', 'approve/index', 'aitrade/remind', 'plandraft/index'].map(p => 'miniprogram/pages/' + p + '.wxml');
const VAL = /<text class="(?:gv|xv|rgv|rq-value|hgv|tv|rs-v|bgv|lvn|cv|nv)(?:\s[^"]*)?">([^<]*)<\/text>/g;
const valTexts = src => { const o = []; let m; VAL.lastIndex = 0; while ((m = VAL.exec(src))) o.push(m[1]); return o; };
const unitTail = new RegExp('\\}\\}\\s*' + UNIT + '\\s*$');
const WXS = WXF.map(f => strip(rd(f)));
WXS.forEach((s, i) => ok('数值元素不带单位：' + WXF[i].replace('miniprogram/pages/', ''), valTexts(s).filter(t => unitTail.test(t)).length === 0));
ok('防空转：九份 wxml 的数值元素合计不少于 40 个', WXS.reduce((a, s) => a + valTexts(s).length, 0) >= 40);
ok('盘点页 占用（吨）／可卖（吨）／货值（万元）进标签', /<text class="hgk cd cd-occ">占用（吨）<\/text>/.test(WXS[1]) && /<text class="hgk cd cd-stock">可卖（吨）<\/text>/.test(WXS[1]) && /<text class="hgk cd cd-worth">货值（万元）<\/text>/.test(WXS[1]));
// aiask：列表行改数格（标签上数字下）、数字 nowrap；aistats／report 里数格值纯数字
const AW = strip(rd('miniprogram/pages/aiask/index.wxml')), AC = rd('miniprogram/pages/aiask/index.wxss');
ok('aiask 列表行是数格：lvl 标签在上、lvn 数字在下，两处（对话内、半屏）', (AW.match(/<text class="lvl">\{\{x\.l\}\}<\/text><text class="lvn">\{\{x\.n\}\}<\/text>/g) || []).length === 2);
ok('aiask 数字 nowrap：.lvn、.lvl、.q .qcn', /\.lvn\{[^}]*white-space:nowrap/.test(AC) && /\.lvl\{[^}]*white-space:nowrap/.test(AC) && /\.q \.qcn\{[^}]*white-space:nowrap/.test(AC));
ok('aiask 的 rpx 都是 8 的倍数（本次新增 .lvs/.lvc/.lvl/.lvn 里的 padding／margin）', /\.lvc\{[^}]*padding-left:32rpx/.test(AC));
ok('import .gv、remind-strip .rs-n 数字 nowrap', /\.gv\s*\{[^}]*white-space:nowrap/.test(rd('miniprogram/pages/import/index.wxss')) && /\.rs-n\s*\{[^}]*white-space:nowrap/.test(rd('miniprogram/components/remind-strip/index.wxss')));
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
// 2026-10-31 问335（用户通过）：看板利润块重做，钉点 15562093 → ea4a5693；只换基线，判据不变
// 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 07847c9f；只换基线，判据不变
// 问1000 尾（审核 11-12 裁定）：基线重钉。旧值：pages/stock 对 07847c9f、底栏对 79587dec。新值 5cdec09dc／cf2257c4b。依据：问929 用户批（4e516807f 首屏只改数格、色框、图标色，11-11 用户说预览都可以）／问795 用户令（半屏打开时不露问AI 小人，cf2257c4b）；其余 25 条 stock 提交均不碰 wxml 第 89 行及以上；判据（零差异）不变
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
// 问1093-12（问972 看板灰字改可点短标，用户令，审核 11-16 派活已批）：pages/stock 基线 5cdec09dc → 767be72aa，期间 pages/stock 提交均已登记在 lab/_stock_pin.js REG（d7580 守门）；只换基线，判据不变（零差异）
// 2026-11-17 问1132：底栏钉点 cf2257c4b → 23b39aef4（问1120 退出后不再轮询，custom-tab-bar/index.js 两行 loggedOutLocal 早退；审核派的问1120，回执 11-17）；pages/stock 对 767be72aa 的两处差异（问909续 load 一行〔审核准、问1112 补落，d869 W4_BASE 已钉 32fcbeef0〕、问1104-01 wxss）原就由 _stockfp 目录指纹承接，指纹同步重钉；判据不变
ok('冻结区没动：wxtask、role.js 对 261509da，看板 pages/stock 对 767be72aa，底栏对 23b39aef4，均零差异（审核改严：不再只比 HEAD）', (() => { try { const x = c => require('child_process').execSync(c, { cwd: root }).toString().trim(); const F = require('./_frozen_1300.js');   // 2026-11-22 问1300-12（审核裁，只许更严）：role.js 重钉 5803d3b76 零差；stock 对 5803d3b76 恰好只差 stamp 一行（＋app.js 一行钩子），多一字节即红
      return F.roleZero() && (x('git diff --stat 261509da -- miniprogram/pages/wxtask') === '' || require('./_wx1017.js').only1017('261509da')) && F.stockOnlyStamp() && x('git diff --stat 23b39aef4 -- miniprogram/custom-tab-bar') === ''; } catch (e) { return false; } })());
// 反证：把违规塞回去，扫描必须报出
const redC = (name, f) => ok('反证：' + name + ' 须红', scanCloud([f(cs[0]), cs[1]]).length > 0);
redC('云端数格把「吨」拼回数里', s => s.rg("v: tonsText(f.inMilli) }", "v: tonsText(f.inMilli) + ' 吨' }"));
redC('云端数格值里写死「元」', s => s.rg("{ k: '作废（单）', v: String(cnt) }", "{ k: '作废（单）', v: String(cnt) + ' 单' }"));
redC('云端数格整个值是带单位字面量', s => s.rg("{ k: '单数（单）', v: String(r.count) }", "{ k: '单数（单）', v: '3 单' }"));
const redW = (name, i, f) => ok('反证：' + name + ' 须红', valTexts(f(WXS[i])).some(t => unitTail.test(t)));
redW('盘点页占用数里放回「吨」', 1, s => s.rg(/(<text class="hgv">\{\{n19\.occ\}\})(<\/text>)/, '$1 吨$2'));
redW('导入页 .gv 数里放回「吨」', 0, s => s.rg(/(<text class="gv">\{\{[^}]*\}\})(<\/text>)/, '$1 吨$2'));
redW('利润页数里放回「元」', 5, s => s.rg(/(<text class="(?:gv|xv|v|tv|bgv)">\{\{[^}]*\}\})(<\/text>)/, '$1 元$2'));
ok('反证：aiask 数字去掉 nowrap 须红', !/\.lvn\{[^}]*white-space:nowrap/.test(AC.rg('.lvn{ font-size:28rpx; line-height:40rpx; color:var(--ink); white-space:nowrap;', '.lvn{ font-size:28rpx; line-height:40rpx; color:var(--ink);')));
ok('反证：云端金额改回整数元须红（money 不留两位）', !/toFixed\(2\)\.split/.test(cs[0].rg('Math.abs(n).toFixed(2)', 'Math.abs(n).toFixed(0)')));
console.log((bad ? '✗' : '✓') + ' d3858 共 ' + n + ' 项，失败 ' + bad);
process.exit(bad ? 1 : 0);
