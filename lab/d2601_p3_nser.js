// d2601 · 问085 乙路3：N 系列（N02 N07 N09 N19 N21/N22 N23）与 W09a 做偏项落地
//   断言照定稿；与 CLAUDE.md 冲突处按 CLAUDE.md（单位进标签、吨万元 3 位、元 2 位加千分位、删说明性灰字）。
//   每条带撤修反证：把修改还原成旧文本，断言必须变红。
// 用法：node lab/d2601_p3_nser.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'miniprogram', 'pages');
const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const F = {};
['opsfix/invcheck.wxml', 'opsfix/invcheck.wxss', 'monthtrial/index.wxml', 'monthtrial/index.wxss', 'aioutcome/index.wxml', 'aioutcome/index.wxss',
  'aioutcome/detail.wxss', 'inventory/index.wxml', 'inventory/index.js', 'report/index.wxml', 'report/index.js', 'report/aicards.js',
  'inventory/index.wxss'].forEach(p => { F[p] = rd(p); });
let N = 0, M = 0, K = 0;
const out = (good, name) => { N++; if (good) M++; else K++; console.log((good ? '  ✅ ' : '  ❌ ') + name); };
const rep = (t, a, b) => { if (t.indexOf(a) < 0) throw new Error('反证锚点没找到：' + a); return t.split(a).join(b); };
// pred(files) 在现状上必须为真；revert(files) 返回还原旧文本后的副本，pred 必须为假
function chk(name, pred, revert) {
  let a = false, b = true;
  try { a = !!pred(F); } catch (e) { a = false; }
  out(a, name);
  const G = Object.assign({}, F); revert(G);
  try { b = !!pred(G); } catch (e) { b = false; }
  out(!b, '反证 ' + name + '：还原旧文本后变红');
}

// ---- n1 N02 寄存池：对得上不带点、标题常规字；红点仅差异池；lite 红点去色 ----
chk('n1 对得上的池标题不带绿点（只有差异池有红点）', f => !/pd \{\{item\.bad \? 'rd' : 'gn'\}\}/.test(f['opsfix/invcheck.wxml']) && /class="pd rd" wx:if="\{\{item\.bad\}\}"/.test(f['opsfix/invcheck.wxml']),
  g => { g['opsfix/invcheck.wxml'] = rep(g['opsfix/invcheck.wxml'], '<view class="pd rd" wx:if="{{item.bad}}"></view>', '<view class="pd {{item.bad ? \'rd\' : \'gn\'}}"></view>'); });
chk('n1 对得上的池标题常规字重不加粗', f => /\.pn\.pq\{[^}]*font-weight:400/.test(f['opsfix/invcheck.wxss']) && /class="pn \{\{item\.bad \? '' : 'pq'\}\}"/.test(f['opsfix/invcheck.wxml']),
  g => { g['opsfix/invcheck.wxss'] = rep(g['opsfix/invcheck.wxss'], 'font-weight:400;color:var(--ink2);}', 'font-weight:600;color:var(--ink2);}'); });
chk('n1 lite 红点去色（灰点）', f => /\.lite \.pd\.rd\{[^}]*#5F6368/.test(f['opsfix/invcheck.wxss']),
  g => { g['opsfix/invcheck.wxss'] = rep(g['opsfix/invcheck.wxss'], '.lite .pd.rd{background:#5F6368;}', ''); });

// ---- n2 N07 试结：月份小号灰字＋琥珀标、无「差异清单」独立行、数格居中、单位进标签 ----
chk('n2 差异清单独立行删掉，数格整组可点进差异清单', f => !/class="lrow"[^>]*goDiff/.test(f['monthtrial/index.wxml']) && /class="grid3" bindtap="goDiff"/.test(f['monthtrial/index.wxml']),
  g => { g['monthtrial/index.wxml'] = rep(g['monthtrial/index.wxml'], '<view class="grid3" bindtap="goDiff" aria-role="button" aria-label="差异清单">', '<view class="grid3"><view class="lrow" bindtap="goDiff"></view>'); });
chk('n2 月份标题小号灰字（28rpx 常规）＋琥珀试结标', f => /\.mt\{[^}]*font-size:var\(--fs-2\)[^}]*font-weight:400/.test(f['monthtrial/index.wxss']) && /\.chip\{[^}]*rgba\(176,136,70/.test(f['monthtrial/index.wxss']),
  g => { g['monthtrial/index.wxss'] = rep(g['monthtrial/index.wxss'], '.mt{font-size:var(--fs-2);font-weight:400;', '.mt{font-size:44rpx;font-weight:600;'); });
chk('n2 数格居中（照定稿；用户字面「左对齐」与定稿冲突，已按定稿）', f => /\.g1\{[^}]*flex:1;[^}]*text-align:center;/.test(f['monthtrial/index.wxss']),
  g => { g['monthtrial/index.wxss'] = rep(g['monthtrial/index.wxss'], '.g1{flex:1;min-width:0;padding:0 16rpx;text-align:center;}', '.g1{flex:1;min-width:0;padding:0 16rpx;text-align:left;}'); });
chk('n2 单位进标签：迟到发票（张）、试结表（元），不再有 gu 单位尾巴和灰色小标', f => /迟到发票（张）/.test(f['monthtrial/index.wxml']) && /试结表（元）/.test(f['monthtrial/index.wxml']) && !/class="su"/.test(f['monthtrial/index.wxml']),
  g => { g['monthtrial/index.wxml'] = rep(rep(g['monthtrial/index.wxml'], '试结表（元）', '试结表<text class="su">元</text>'), '迟到发票（张）', '迟到发票'); });
chk('n2 调整列不再单独标琥珀', f => !/c1 \{\{item\.diff \? 'am'/.test(f['monthtrial/index.wxml']),
  g => { g['monthtrial/index.wxml'] = rep(g['monthtrial/index.wxml'], '<text class="c1">{{item.adj}}</text>', '<text class="c1 {{item.diff ? \'am\' : \'\'}}">{{item.adj}}</text>'); });

// ---- n4 N09 汇总数格居中、单位进标签；步号圈青瓷 ----
// 2026-10-31 只换锚点，判据不变（单位进标签、四格）；居中被 10-31 定稿取代，改为左对齐：不得再有 g1 c
chk('n4 汇总四格左对齐，单位进标签（关联销售（吨）、账本毛利（元））', f => /关联销售（吨）/.test(f['aioutcome/index.wxml']) && /账本毛利（元）/.test(f['aioutcome/index.wxml']) && !/class="gu"/.test(f['aioutcome/index.wxml']) && (f['aioutcome/index.wxml'].match(/class="g1"/g) || []).length === 4 && !/class="g1 c"/.test(f['aioutcome/index.wxml']),
  g => { g['aioutcome/index.wxml'] = rep(rep(g['aioutcome/index.wxml'], '关联销售（吨）', '关联销售'), 'class="g1"', 'class="g1 c"'); });
chk('n4 步号圈无底色纯字（深青数字）；回款中保持琥珀字色', f => /\.no,\.lite \.no\{[^}]*background:none[^}]*color:var\(--sand-11\)/.test(f['aioutcome/detail.wxss']) && !/\.no,\.lite \.no\{[^}]*rgba\(170,196,176/.test(f['aioutcome/detail.wxss']) && /\.no\.warm,\.lite \.no\.warm\{[^}]*color:var\(--warnfg\)/.test(f['aioutcome/detail.wxss']),
  g => { g['aioutcome/detail.wxss'] = rep(g['aioutcome/detail.wxss'], '.no,.lite .no{background:none;box-shadow:none;padding:0;min-width:56rpx;margin-right:16rpx;color:var(--sand-11);}', '.no,.lite .no{background:rgba(170,196,176,.5);color:var(--sand-11);}'); });

// ---- n5 N19 库存页头卡：超卖时不出占用／可卖等多余格；超卖行改数格 ----
chk('n5 头卡超卖时去掉占用／可卖等多余数格', f => (f['inventory/index.wxml'].match(/!total\.overWeight/g) || []).length >= 5,
  g => { g['inventory/index.wxml'] = rep(g['inventory/index.wxml'], ' && !total.overWeight', ''); });
chk('n5 头卡是青瓷染色玻璃（半透明渐变），不是实心深色块', f => { const m = f['inventory/index.wxss'].match(/\.hero\{[^}]*\}/); return !!m && /background:linear-gradient\(158deg,rgba\(/.test(m[0]) && !/background:#[0-9a-fA-F]{3,6}[;}]/.test(m[0]); },
  g => { g['inventory/index.wxss'] = g['inventory/index.wxss'].replace(/\.hero\{[^}]*\}/, '.hero{background:#1F2A2A;}'); });
// ---- n7 N23 超卖行：灰字删除，改入库／出库／超卖三数格 ----
chk('n7 超卖行说明性灰字删除', f => !/出库比入库多/.test(f['inventory/index.wxml']),
  g => { g['inventory/index.wxml'] += '<text class="warn">出库比入库多 吨，账实不符请核对</text>'; });
chk('n7 超卖行改入库／出库／超卖三数格，单位进标签', f => /入库（吨）[\s\S]*出库（吨）[\s\S]*超卖（吨）/.test(f['inventory/index.wxml']) && /inQ: fx\(inW\), outQ: fx\(g\.outWeight\)/.test(f['inventory/index.js']),
  g => { g['inventory/index.wxml'] = rep(g['inventory/index.wxml'], '超卖（吨）', '超卖'); });

// ---- n6 N21/N22 单位写进标签 ----
chk('n6 N21 逐单亏损清单：标签带单位，值不带 lu 单位尾巴', f => /出库（吨）/.test(f['report/index.wxml']) && /每吨（元）/.test(f['report/index.wxml']) && /合计（元）/.test(f['report/index.wxml']) && !/\{\{item\.tons\}\}<text class="lu"> 吨/.test(f['report/index.wxml']),
  g => { g['report/index.wxml'] = rep(g['report/index.wxml'], '出库（吨）', '出库'); });
chk('n6 N21 顶部三格：亏损单（张）／合计（元）／涉及（吨）', f => /亏损单（张）/.test(f['report/index.js']) && /合计（元）/.test(f['report/index.js']) && /涉及（吨）/.test(f['report/index.js']),
  g => { g['report/index.js'] = rep(g['report/index.js'], "'亏损单（张）'", "'亏损单'"); });
chk('n6 N22 滞销卡：在库（吨）／占库存资金（万元）／每天占用（元），元 2 位加千分位', f => /在库（吨）/.test(f['report/aicards.js']) && /占库存资金（万元）/.test(f['report/aicards.js']) && /每天占用（元）', n: yuan2/.test(f['report/aicards.js']),
  g => { g['report/aicards.js'] = rep(g['report/aicards.js'], "'占库存资金（万元）'", "'占库存资金'"); });
chk('n6 N22 亏损单卡：出库（吨）／每吨（元）／合计（元）', f => /'出库（吨）'/.test(f['report/aicards.js']) && /'每吨（元）'/.test(f['report/aicards.js']) && /'合计（元）'/.test(f['report/aicards.js']),
  g => { g['report/aicards.js'] = rep(g['report/aicards.js'], "'每吨（元）'", "'每吨 元'"); });

// ---- w1 W09a 待出账：对接单位由胶囊改标签格 ----
console.log('\n共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
if (K > 0) process.exit(1);
