// d4011 · 问285-02：流水页开头一句汇总＋导出入口合并＋采购（万元）＋车牌空格＋日分组去外包卡
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// 反证：pred 在原文上必须真、在注入回退后的文本上必须假
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：注入回退后红（反证）'); };
const done = id => { console.log(bad ? '\n❌ ' + id + ' ' + bad + ' 项不对' : '\n✅ ' + id + ' 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0); };

const W = rd('pages/list/index.wxml'), J = rd('pages/list/index.js'), C = rd('pages/list/index.wxss');
const TOP = t => t.split('\n').slice(0, 12).join('\n');
anti('标题「流水」＋合并导出入口', t0 => { const t = TOP(t0); return /class="sumtx">流水</.test(t) && /bindtap="exportMenu"><text class="zl gi"><\/text>导出</.test(t) && !/class="exps"/.test(t) && !/>按日导单</.test(t) && !/>导出 Excel</.test(t); }, W, t => t.replace('<view class="sumex" bindtap="exportMenu"><text class="zl gi"></text>导出</view>', '<text class="exp sub">按日导单</text>'));
ok(/expDoc\(\) \{[^\n]*openDocRange\(\)/.test(J) && /expXls\(\) \{[^\n]*exportNow\(\)/.test(J) && /按日导单<text class="ea"/.test(W) && /wx:if="\{\{view !== 'ledger' \|\| canLedgerXls\}\}" bindtap="expXls">导出 Excel/.test(W), '导出半屏仍含按日导单、导出 Excel（台账 Excel 无权限时只剩按日导单；问381-2 由 showActionSheet 改自绘半屏）');
// 问926 R1（11-12）：色框块采购大数删；旧钉含 fxv 一处：/<text class="fl">采购（万元）<\/text><text class="fxv">/.test(t)；新钉改为 fxv 处不得再有采购
// 问926 退补（11-12）：采购大数恢复，钉回改前原样（fv、fxv 两处都带单位）；R1 一版曾钉 fxv 不得有采购，现作废：
// R1 一版：anti('采购标签带单位（原四格块 fv 带；问926 R1 起色框块 fxv 不再有采购大数）', t => /<text class="fl">采购（万元）<\/text><text class="fv">/.test(t) && !/<text class="fl">采购（万元）<\/text><text class="fxv">/.test(t), W, t => t.replace('采购（万元）</text><text class="fv">{{fBuy}}', "{{fHasSale ? '采购' : '采购（万元）'}}</text><text class=\"fv\">{{fBuy}}"));
anti('采购标签带单位（原四格块 fv 与问926-02 色框块 fxv 两处都带）', t => /<text class="fl">采购（万元）<\/text><text class="fv">/.test(t) && /<text class="fl">采购（万元）<\/text><text class="fxv">/.test(t), W, t => t.replace('采购（万元）</text><text class="fv">{{fBuy}}', "{{fHasSale ? '采购' : '采购（万元）'}}</text><text class=\"fv\">{{fBuy}}"));
anti('车牌「·」改空格', t => /\{\{item\.plateTxt\}\}/.test(t), W, t => t.replace('{{item.plateTxt}}', '{{item.truck}}'));
ok(/plateTxt: String\(o\.truck \|\| '—'\)\.replace\(\/·\/g, ' '\)/.test(J), 'plateTxt 只替换「·」，原 truck 字段不动（半屏、单据照旧）');
// 11-23 问1305-46：钉过时重钉。问1199（e8b26f5bf，11-21 流水页按 V2 重排、组间距 72）把日分组从「透明去框」改成「一块淡白玻璃、无描边、浮影」；
//   旧钉（background:transparent、box-shadow:none）作废留此：anti('日分组去外包卡', t => /\.card\.bl-card\{[^}]*background:transparent[^}]*box-shadow:none/.test(t), C, t => t.replaceAll('background:transparent !important;border:none', 'border:none'));
//   现钉：日分组块无描边（border:none）、淡白渐变底、浮影，反证：把无描边改回有描边即红
anti('日分组块无描边、淡白玻璃、浮影（问1199 V2）', t => /\.card\.bl-card\{[^}]*background:linear-gradient\(180deg,rgba\(255,255,255,\.78\),rgba\(255,255,255,\.58\)\) !important;border:none !important;box-shadow:var\(--sh-float\) !important/.test(t), C, t => t.replace('.card.bl-card{background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.58)) !important;border:none !important', '.card.bl-card{background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.58)) !important;border:1px solid #ccc !important'));
// fSum 行为
const src = (J.match(/function fView\(allList, flt, f\) \{[\s\S]*?\n\}/) || [''])[0];
ok(/const fCnt = \{ show: live\.length > 0, out: cnt\('out'\), inn: cnt\('in'\), unset: unset, direct: cnt\('direct'\) \}/.test(src) && /r\.voided !== true/.test(src) && /r\.fSettle === true/.test(src), '笔数数格取自当前筛后行：出库／入库笔数＋未结算笔数，作废行不计（问422 改数格）');
ok(/fCnt: fView\(rows,/.test(J) && /fCnt: fView\(allList,/.test(J) && /fCnt: \{ show: false, out: 0, inn: 0, unset: 0, direct: 0 \}, fRows: 0/.test(J), '三处整页 setData 都带 fCnt，初值空');
ok(/\.sumex\{[^}]*min-height:88rpx/.test(C), '导出钮热区 ≥88rpx');
done('d4011');
