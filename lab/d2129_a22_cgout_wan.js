// d2129 · A22：库存页额度卡外一行「存货占用」「直发未回款」改万元，与已预付／已用统一
const run = require('./_a7lib');
run('d2129 cgout 万元', (rd, ok) => {
  const x = rd('pages/inventory/index.wxml'), j = rd('pages/inventory/index.js');
  const out = (x.match(/<view class="cgrid cgout">[\s\S]*?<\/view>\s*<\/block>/) || [''])[0];
  ok(/存货占用（万元）<\/text><text class="cgv">\{\{cap\.stockWan\}\}<\/text>/.test(out) && !/<text class="cgv">[^<]*万元/.test(out), 'A22 存货占用 万元数（问808：单位进标签、数后不写万元）');
  ok(/直发未回款（万元）<\/text><text class="cgv">\{\{cap\.directWan\}\}<\/text>/.test(out) && !/<text class="cgv">[^<]*万元/.test(out) && !/已预付|已用|cap\.limitWan|cap\.usedWan/.test(out), 'A22 直发未回款 万元数（问808：单位进标签；已预付、已用不再出，额度只留卡内一处）');
  ok(/class="capt">可用额度<text wx:if="\{\{!cap\.unavailable\}\}">（万元）<\/text>/.test(x), 'A22 问808：可用额度（万元）单位进标签、写一次');
  ok(!/¥/.test(out), 'A22 这一行不再有 ¥');
  ok((j.match(/stockWan: \(tAmt \/ 10000\)\.toFixed\(3\)/g) || []).length === 2 && (j.match(/directWan: \(directOcc \/ 10000\)\.toFixed\(3\)/g) || []).length === 2, 'A22 两条分支（含 unavailable）都有 stockWan／directWan，算法同 usedWan');
  ok(/usedWan: \(occupied \/ 10000\)\.toFixed\(3\)/.test(j), 'A22 usedWan 未动');
  // 2026-10-17 审核：B 组 S5（aab144ed）待核不当 0，别处 ¥ 改成「待核不带 ¥」的条件写法
  // 问1166 旧：判据 /total\.amount === '待核' \? '' : total\.amount/（待核不当 0）；改为「—」不出数，并加 渲染部分不得含 待核/磅差/‰
  ok(/库存占用（元）/.test(x) && /total\.amount === '—' \? '' : total\.amount/.test(x) && /货值（元）/.test(x) && !/¥/.test(x.replace(/<!--[\s\S]*?-->/g, '')) && !/待核|磅差|‰/.test(x.replace(/<!--[\s\S]*?-->/g, '')), 'A22 别处金额待核仍不出数、¥ 前缀已改标签带元（顶部卡、库房头）'); // 2026-10-31 问343：只换锚点，判据不变（待核不当 0 仍钉，¥ 改标签）
}, [
  { name: 'A22 wxml 退回 ¥', fn: (f, t) => f === 'pages/inventory/index.wxml' ? t.replace('{{cap.stockWan}}</text>', '¥{{cap.stock}}</text>') : t },
  { name: 'A22 unavailable 分支去掉', fn: (f, t) => f === 'pages/inventory/index.js' ? t.replace('stockWan: (tAmt / 10000).toFixed(3), directWan: (directOcc / 10000).toFixed(3)   //', '//') : t },
]);
