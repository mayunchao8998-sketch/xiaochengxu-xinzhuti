// 问088 L105：发货表导入先给「需要人看的三处」（纯函数，行号＝表内第几行，从 1 起）
const { pieceTons } = require('../../utils/specs.js');

const TOL_ABS = 0.3;    // 吨：绝对容差
const TOL_REL = 0.03;   // 相对容差

function lineText(arr) { return arr.length ? '第 ' + arr.join('、') + ' 行' : ''; }

// rows：页面里的行（含 truck/spec/pieces/weight/priceDate）
function attention(rows) {
  const miss = [], weight = [], price = [];
  (rows || []).forEach((r, i) => {
    const no = i + 1;
    if (!String((r && r.truck) || '').trim()) miss.push(no);
    const th = pieceTons(r && r.spec, r && r.pieces);
    const w = Number(r && r.weight) || 0;
    if (th > 0 && Math.abs(w - th) > Math.max(TOL_ABS, th * TOL_REL)) weight.push(no);
    if (!String((r && r.priceDate) || '').trim()) price.push(no);
  });
  const groups = [
    { key: 'miss', label: '缺车号', rows: miss, text: lineText(miss) },
    { key: 'weight', label: '吨位对不上', rows: weight, text: lineText(weight) },
    { key: 'price', label: '单价异常', rows: price, text: lineText(price) }
  ];
  return { miss: miss.length, weight: weight.length, price: price.length,
    total: miss.length + weight.length + price.length, groups: groups.filter(g => g.rows.length) };
}

// 逐处查看：按 (组, 行) 顺序轮转，返回下一处的行号与下一个游标
function nextSpot(att, cur) {
  const flat = [];
  ((att && att.groups) || []).forEach(g => g.rows.forEach(n => flat.push(n)));
  if (!flat.length) return { row: 0, cur: 0 };
  const c = ((cur || 0) % flat.length + flat.length) % flat.length;
  return { row: flat[c], cur: c + 1 };
}

module.exports = { attention, nextSpot, lineText };
