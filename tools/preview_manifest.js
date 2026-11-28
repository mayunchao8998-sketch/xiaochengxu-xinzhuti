// 只登记素材来源，不把有图片误记为用户已批准或实现已完成。
'use strict';
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const dirs = ['docs/设计/逐页规格-20261002/预览', 'docs/设计/五页预览-20261005',
  'docs/设计/我的页业务工具重做-20261006', 'docs/设计/首屏山西古建-20261004',
  'docs/设计/开屏-大白塔-20261004'];
function walk(d) {
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
    const p = path.join(d, e.name);
    return e.isDirectory() ? walk(p) : /\.(png|html)$/.test(e.name) ? [p] : [];
  });
}
function kind(p) {
  if (/(?:^|\/)_(?:src|作废)\//.test(p)) return '素材或作废，非落实计数';
  if (/本版不上/.test(p)) return '用户明确不上本版';
  if (/对照|新旧两版|方案[AB]|三个方向/.test(p)) return '对照或备选，须核最终选择';
  return '候选定稿，须核批准及替代关系';
}
function approval(p) {
  if (kind(p) !== '候选定稿，须核批准及替代关系') return { approved: '排除或待选择', evidence: kind(p) };
  const n = Number((/\/(\d{2})-/.exec(p) || [])[1]);
  if (n >= 1 && n <= 7) return { approved: '已有通过记录', evidence: '逐页规格00：10-02七页逐图用户通过；仍须核后续替代帧' };
  if (n >= 24 && n <= 28) return { approved: '已有通过记录', evidence: '待用户定总单§八32：10-05用户原话24到28通过；§八59否认记录与原话冲突，不据此取消批准' };
  if (/我的页业务工具重做-20261006/.test(p)) return { approved: '仅方向C通过', evidence: '待用户定总单§八53：10-06方向三两列账格；A/B不实施' };
  return { approved: '未逐件核定', evidence: '须对照对应确认记录及最新替代图' };
}
const entries = dirs.flatMap(d => walk(path.join(root, d)))
  .map(p => ({ source: path.relative(root, p), kind: kind(path.relative(root, p)),
    ...approval(path.relative(root, p)), implementation: '未逐帧核定', deviceVerification: '未验' }))
  .sort((a, b) => a.source.localeCompare(b.source, 'zh-CN'));
const counts = {};
for (const e of entries) counts[e.kind] = (counts[e.kind] || 0) + 1;
const report = { note: '文件数不是页面/状态帧数；PNG与HTML、总图与分图可能重复，不能相加报完成率。', counts, entries };
const target = path.join(root, '.superpowers/sdd/2026-10-07-claude-ux-closeout/preview-manifest.json');
fs.writeFileSync(target, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ files: entries.length, counts, target }, null, 2));
