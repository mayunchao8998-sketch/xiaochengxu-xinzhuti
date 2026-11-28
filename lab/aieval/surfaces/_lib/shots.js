// 示范选择器（2026-10-16）：按题型从示范库确定性地选 2～3 条，拼成 Q01 <示范> 槽里的文本。不随机，同输入同输出。
//   selectShots({role, q, data}, {lib, n}) → { idx: [示范序号(从1起)], items: [示范条] }
//   renderShots(sel) → 拼进 <示范> 槽的文本
//   fillSlot(promptText, sel) → 把 Q01 里的 <示范>…</示范> 占位换成 renderShots
// 打分（越高越优先；并列取序号小的）：
//   同岗位 +3；问题文字二元组 Jaccard ×6；工具返回的字段名（含「未查到」「看不了」这类提示词）重合个数 ×0.7（上限 6 项）；
//   新格式（下一步分行「1、」）+1.5，因为原 15 条里有旧的「下一步：一句话」写法，要尽量让新写法占多数；
//   「类型」已被选过的不再选（类型不重复）。
//   防偷看：示范问题与当前问题二元组 Jaccard ≥ 0.6 的示范不选（评测题不能把标准回答喂回去）。
'use strict';
// 2026-10-17 Q05：选择器正本挪到 cloudfunctions/ai/guide.js（线上按题型注入同一份函数），示范库正本 cloudfunctions/ai/guide_shots.json；这里只转出，另留评测用的 fillSlot
const G = require('../../../../cloudfunctions/ai/guide.js');
const { selectShots, renderShots, loadLib } = G;
function fillSlot(prompt, sel) {
  const re = /<示范>[\s\S]*?<\/示范>/;
  if (!re.test(prompt)) throw new Error('提示词里没有 <示范> 槽');
  return prompt.replace(re, () => '<示范>\n' + renderShots(sel) + '\n</示范>');
}
module.exports = { selectShots, renderShots, fillSlot, loadLib };
