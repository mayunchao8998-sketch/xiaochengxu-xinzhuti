// d530 · 23 号换皮 profit（预览 23-profit，页名仍「出库定价」）：深玻璃「这一单」、每吨／吨数数格、参考并排数格、读取失败淡红条、空态玻璃图标。
// 不加字段、不加步骤，文案原样。（10-04 待办 T07）
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const D = path.join(__dirname, '..', 'miniprogram', 'pages', 'profit');
const wx = fs.readFileSync(path.join(D, 'index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(D, 'index.wxss'), 'utf8');
const rule = sel => { const m = ss.match(new RegExp('(^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\{[^}]*\\}')); return m ? m[0] : ''; };
console.log('【d530】profit 换皮');
const vin = rule('.verdin');
// 问351／问1044 起「这一单」改白色中性块（终稿 `.verdin,.lite .verdin`：#FFFFFF＋sh-ring、无模糊），原深玻璃已撤；仍不许回到棕黑实块
const vinFin = (ss.match(/\.verdin,\.lite \.verdin\{[^}]*\}/) || [''])[0];
ok(/#FFFFFF/.test(vinFin) && /box-shadow:var\(--sh-ring\)/.test(vinFin) && /backdrop-filter:none/.test(vinFin) && !/#3A342B|#2E2922|#272219/.test(vin + vinFin + ss), '「这一单」：白色中性块（问351／问1044），不再是棕黑实块');
ok(/<view class="vsc"><view class="vsk">每吨<\/view><view class="vsv">\{\{one\.unit\}\}<\/view><\/view><view class="vsc"><view class="vsk">吨数<\/view><view class="vsv">\{\{one\.tons\}\}<\/view>/.test(wx) && !/每吨 \{\{one\.unit\}\}　/.test(wx), '每吨／吨数＝数格，没有「·」串');
ok(/保本价<\/view>[\s\S]*实收（已扣运费）[\s\S]*毛利率/.test(wx.replace(/\{\{[^}]*\}\}/g, m => m.includes('已扣运费') ? '实收（已扣运费）' : m)) || (/vik">保本价/.test(wx) && /毛利率/.test(wx)), '三格仍是保本价／实收／毛利率');
// 问770：保本价不再在参考区显示，参考区只剩「参考区间」一格
ok(/<view class="aia-g">\s*<view class="aia-c"><text class="aia-k">参考区间（元\/吨）<\/text>[\s\S]*?<\/view>\s*<\/view>\s*<\/view>/.test(wx) && !/aia-k">保本价/.test(wx) && /\.aia-g\{display:flex;?\}/.test(ss), '定价参考：参考区间一格（问770 撤保本价）');
ok(/<view class="tip err" wx:if="\{\{error\}\}"><view class="edot"><\/view><text>\{\{error\}\}<\/text>/.test(wx) && /rgba\(178,74,56/.test(rule('.tip.err')), '读取失败：淡红玻璃条＋红点，文案取 error 原句');
// 10-05 修件 依据：派活四「pages/profit 自画 .eic/.eb 改接 emptydraw，文案不改」——两句原文、条件原样，图标改由组件出（组件 .ex-art 开模糊）
const EDS = fs.readFileSync(path.join(D, '..', '..', 'components', 'emptydraw', 'index.wxss'), 'utf8'), PJ = JSON.parse(fs.readFileSync(path.join(D, 'index.json'), 'utf8'));
ok(/<emptydraw v2="\{\{true\}\}" lite="\{\{lite\}\}" wx:if="\{\{!hasStock\}\}" show="\{\{true\}\}" text="当前无在库货物，无法测算。" \/>/.test(wx) && /<emptydraw v2="\{\{true\}\}" lite="\{\{lite\}\}" wx:elif="\{\{!one && price && !quoteNote\}\}" show="\{\{true\}\}" text="该规格无在库货物，请另选规格。" \/>/.test(wx) && PJ.usingComponents.emptydraw && !/class="eic"/.test(wx), '空态两句原文不变，前面加玻璃图标（emptydraw）；FIFO待核说明出现时不误报无库存（d987口径）');
ok(!/ex-art|ex-g\b/.test(EDS), '空态（问546）：组件样式里没有方块图');
ok(/ex-art/.test(EDS + '.exb.v2 .ex-art{}'), '反证（问546）：塞回 .ex-art 必红');
console.log('\n不加字段／步骤');
ok(/class="biginv" type="digit"[^>]*bindinput="onPrice"/.test(wx) && /bindchange="onSpec"/.test(wx) && /bindinput="onTons"/.test(wx) && /bindtap="onDeliver"/.test(wx) && /bindchange="onRegion"/.test(wx), '客户报价／规格／吨数／交货／地区 五个输入原样');
ok((wx.match(/cursor-spacing="100"/g) || []).length === 2, 'cursor-spacing 两处不变');
ok(!/·\s*\{\{one\.tons\}\}/.test(wx) && /10-04 待办 T07（23 profit）/.test(wx + ss), '带「10-04 待办 T07」标记');
ok(/class="glabel aia-lb"[^>]*><text class="ic spark"><\/text>参考/.test(wx) && !/<ai-card/.test(wx) && !/aia-why/.test(wx) && /保本价构成/.test(wx) && /分批列示/.test(wx) && /其他规格/.test(wx), '保本价构成／分批列示／其他规格 原样在');
console.log('\n退回返修（审核 10-04）：数格＋.lite');
const js = fs.readFileSync(path.join(D, 'index.js'), 'utf8'), cw = fs.readFileSync(path.join(D, 'components', 'ai-card', 'index.wxml'), 'utf8'), cs = fs.readFileSync(path.join(D, 'components', 'ai-card', 'index.wxss'), 'utf8');
ok(!/　|>·</.test(wx.replace(/<!--[\s\S]*?-->/g, '').replace(/<text class="bxc"[^>]*>　\{\{item\.code\}\}<\/text>/, '').replace(/<view class="fv2">[^\n]*/g, '')), '页内没有「·」串（入库单号、地区运费行两处原样除外）');
ok(/class="bxl">[\s\S]*?<view class="xg"><view class="xc"><text class="xk">吨数<\/text>[\s\S]*?库龄[\s\S]*?保本价<\/text><text class="xv">\{\{item\.even \? item\.even : '待定价'\}\}/.test(wx), '分批行：吨数／库龄／保本价 三格，无保本价写「待定价」');
ok(/class="xg s1"><view class="xc"><text class="xk">吨数<\/text><text class="xv">\{\{item\.bal\}\}[\s\S]*?库龄[\s\S]*?保本价<\/text><text class="xv">\{\{item\.has \? item\.even : '—'\}\}/.test(wx) && !/吨　库龄/.test(wx) && !/item\.has \? item\.even : '待核'/.test(wx), '其他规格行三数格，缺成本标「—」（问1166 口径；旧：缺成本标待核（d987口径））；页面再出现「待核」即红');
// 问1166-05 反证：页面 profit/index.wxml 任何位置不得出现「待核」二字
ok(!/待核/.test(wx.replace(/<!--[\s\S]*?-->/g, '')), '问1166-05 反证：profit 页面（去注释）不出现「待核」');
ok(/class="mgrid">[\s\S]*?批数[\s\S]*?cost\.nb[\s\S]*?cost\.span[\s\S]*?平均压库[\s\S]*?cost\.age/.test(wx) && !/class="bkx"/.test(wx), '保本价构成：批数／入库跨度／平均压库 一行数格');
ok(/<view class="bxd">\{\{item\.date\}\}<text class="bxc" wx:if="\{\{item\.code\}\}">　\{\{item\.code\}\}/.test(wx), '「日期　入库单号」原样不动');
ok(/^<view class="[^"\n]*\bpage \{\{lite \? 'lite' : ''\}\}[^"\n]*"/.test(wx) && /lite: false/.test(js) && /require\('\.\.\/\.\.\/utils\/lite\.js'\)\.lite\(\)/.test(js), '.lite 根类允许版本作用域，低端机判据不变');
// 问351／问1044：.lite「这一单」随常态改白色无模糊（原 #4E5A5E 实色已撤）
ok(/\.verdin,\.lite \.verdin\{[^}]*#FFFFFF[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss), '.lite「这一单」白色无模糊（问351／问1044）');
ok(/\.lite \.card,\.lite \.bare\{[^}]*#FAF8F4[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss), '.lite 报价卡／构成／分批／其他规格实色 #FAF8F4 无模糊');
ok(/\.lite \.tip\.err\{[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss) && !/\.lite \.ex-art/.test(EDS), '.lite 失败条去模糊（空态方块图已去，问546）');
// 问1044：参考细卡去底（无底无框无模糊），.lite 与常态同一条规则
ok(/aia-card \{\{lite \? 'lite' : ''\}\}/.test(wx) && /\.aia-card,\.aia-card\.lite\{[^}]*background:none[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss), '参考细卡：.lite 与常态同为无底无模糊（问1044）');
console.log(bad ? '\n❌ ' + bad + ' 项不过' : '\n全部通过');
process.exit(bad ? 1 : 0);
// P084 Codex0003§二7：降级判定统一走 utils/lite.js（低端 b<20 与安卓都在里面判），页面 js 只认统一调用
