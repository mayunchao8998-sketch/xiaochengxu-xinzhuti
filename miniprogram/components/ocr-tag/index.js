// 识别小标（问044）：挂在字段右上角。m 为 utils/ocrmark 的一格标记 { st, tx }；没有标记不出。
// 识别＝青瓷、待核对＝琥珀、已改＝靛蓝（文字写「识别 12.480」）、未识别＝灰。
Component({
  properties: { m: { type: Object, value: null }, inline: { type: Boolean, value: false } },
  data: { L: { ai: '识别', low: '待核对', edit: '已改', miss: '未识别' } }
});
