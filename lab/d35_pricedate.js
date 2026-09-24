// ============ 演练三十五 · 报价单日期只许有一份实现 ============
// 2026-09-02 用户说「我明明已经传过 8.28 的报价单」，而审批页采购成本还是 8-27 的价。
// 查下来解析、取价、权限三样都没问题，翻出来的隐患是**日期识别有两份**：
//   Excel 路 findPriceDate 扫前 10 行；图片路在「整图 OCR 文字拼成的长串」上另写一条正则。
// 腾讯 OCR 把标题切成「2026」「年8月28日」两格时，拼接后中间多一个空格，
// 图片那条正则就断了 → 日期读不出来 → 上游拿"今天"顶上 → 报价挂在错的日子上，
// 页面照样显示「已存 16 条」，谁都发现不了。
//
// 本演练验三件：① 两条路认出同一个日期；② OCR 切格（带空格）也认得出；
// ③ 真本里不许再有第二份日期正则。
const fs = require('fs');
const { load } = require('./load.js');
const settle = load('cloudfunctions/settle/index.js');
const S = fs.readFileSync(require('path').resolve(__dirname, '../..') + '/小程序-新主体/cloudfunctions/settle/index.js', 'utf8');

let bad = 0;
function eq(name, got, want) {
  const ok = String(got) === String(want);
  if (!ok) bad++;
  console.log((ok ? '  ✔ ' : '  ✗ ') + name + '  得到 ' + JSON.stringify(got) + (ok ? '' : '  应为 ' + JSON.stringify(want)));
}

console.log('① 同一张 8-28 报价单，Excel 路与图片路必须认出同一天');
const 标题 = '2026年8月28日  建投物贸太原建筑钢材工程采购指导价';
const raw = [[标题, '', '', '', '', ''], ['', '规格材质', '网价', '建龙、美锦、晋钢、建邦', '长钢', '涨跌'],
             ['热轧带肋钢筋（螺纹钢）', '25mmHRB400E', 3510, 3135, 3225, 10]];
eq('Excel 路 findPriceDate', settle.findPriceDate(raw), '2026-08-28');
eq('图片路 pickPriceDate（整格）', settle.pickPriceDate(标题), '2026-08-28');

console.log('② OCR 把标题切开、拼接后带空格，照样要认出来（这就是那天的坑）');
eq('切两格', settle.pickPriceDate('2026 年8月28日 建投物贸太原建筑钢材工程采购指导价'), '2026-08-28');
eq('切三格', settle.pickPriceDate('2026 年 8月28日 建投物贸'), '2026-08-28');
eq('每字一格', settle.pickPriceDate('2026 年 8 月 28 日'), '2026-08-28');
eq('横杠写法', settle.pickPriceDate('建投物贸指导价 2026-08-28'), '2026-08-28');
eq('点号写法', settle.pickPriceDate('2026.8.28 指导价'), '2026-08-28');

console.log('③ 假日期当没认出来，绝不放行（放行了会存出一期取不到价的鬼日子）');
eq('2026-00-08', settle.pickPriceDate('2026年0月8日'), '');
eq('2026-02-30', settle.pickPriceDate('2026年2月30日'), '');
eq('没有日期', settle.pickPriceDate('建投物贸太原建筑钢材工程采购指导价'), '');

console.log('④ 整张表的其它数字不许被当成日期');
const 全表 = ['热轧带肋钢筋（螺纹钢）20mmHRB400E 3410 3035 3125 10',
              '注：1、以上为太原现金基准价（含税含运费），高线、盘螺过磅，螺纹检尺。'].join(' ');
eq('只有正文没标题', settle.pickPriceDate(全表), '');

console.log('⑤ 报价这条路上不许再有第二份日期正则');
// 收紧到「报价」这条路：真本里认日期的地方不止一处，销项票(1217)、定价单(1377)、
// 厂库存标签(1649) 各有各的写法，那些不是报价单日期，不在本演练管辖内。
// 这里只查 findPriceDate 与 parsePriceImage 两个函数体：它们必须调 pickPriceDate，
// 自己不许再写 /(20\d{2})…/ 那样的正则——否则两条路又会各认各的，回到 8-28 那天的坑。
function bodyOf(name) {
  const at = S.indexOf('function ' + name + '(');
  if (at < 0) return null;
  let d = 0, i = S.indexOf('{', at);
  for (let j = i; j < S.length; j++) {
    if (S[j] === '{') d++;
    else if (S[j] === '}') { d--; if (!d) return S.slice(at, j + 1); }
  }
  return null;
}
['findPriceDate', 'parsePriceImage'].forEach(function (fn) {
  const b = bodyOf(fn);
  if (!b) { console.log('  ✗ 找不到 ' + fn); bad++; return; }
  const own = /match\(\s*\/\(?20\\d/.test(b);
  const uses = b.indexOf('pickPriceDate') >= 0;
  if (own) { console.log('  ✗ ' + fn + ' body 里还自带日期正则'); bad++; }
  else if (!uses) { console.log('  ✗ ' + fn + ' 没走 pickPriceDate'); bad++; }
  else console.log('  ✔ ' + fn + ' 走公共的 pickPriceDate，自己没抄正则');
});

console.log(bad ? '\n❌ d35 有 ' + bad + ' 处不对' : '\n✅ d35 全过');
process.exit(bad ? 1 : 0);
