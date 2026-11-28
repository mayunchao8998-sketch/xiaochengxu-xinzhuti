// 2026-10-25 主包瘦身：components/docchain 只有 pages/detail 用，整目录挪到 pages/detail/docchain（先例 16dc59c5）。
// 冻结类演练原来用 `git diff 基线 -- miniprogram/components/docchain` 判零差异，目录挪走后路径对不上；
// 这里改成「基线里旧目录每个文件的内容，与新目录同名文件逐字相同，且新目录没有多出的文件，旧目录已不在」，判定不放宽。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const OLD = 'miniprogram/components/docchain', NEW = 'miniprogram/pages/detail/docchain';
// 2026-11-08 问772：圆点与标签对齐（提交 7eb8513a）。docchain 对基线仍须零差异，唯一允许的差异＝下面这几处逐字替换（每处必须在基线里恰好出现一次），多一个字都红，判定不放宽。
const APPROVED = {
  'index.js': [
    ['两端各留 14rpx 让圆点不出界', '两端各留半格（pad＝50/n %），圆点落在每格中线'],
    ['data: { nodes: [], doneW: 0 },', 'data: { nodes: [], doneW: 0, pad: 0 },'],
    ['this.setData({ nodes: [], doneW: 0 }); return;', 'this.setData({ nodes: [], doneW: 0, pad: 0 }); return;'],
    ['nodes: nodes, doneW: +(cur / (n - 1) * 100).toFixed(2) });', 'nodes: nodes, doneW: +(cur / (n - 1) * 100).toFixed(2), pad: +(50 / n).toFixed(2) });'],
    // 问773 渲染核：标签手动两行 kl、时间栈 tl（缺省退回 k／t，其他页不变）
    ["return { k: s.k, t: s.t || '', s: s.s || '',", "return { k: s.k, kl: s.kl || s.k, t: s.t || '', tl: s.tl || s.t || '', s: s.s || '',"],
  ],
  'index.wxml': [['<view class="dctrack">', '<view class="dctrack" style="margin:0 {{pad}}%">'],
    ['<view class="dckn">{{item.k}}</view>', '<view class="dckn">{{item.kl}}</view>'],
    ['<view class="dckt" wx:if="{{item.t}}">{{item.t}}</view>', '<view class="dckt" wx:if="{{item.t}}">{{item.tl}}</view>']],
  'index.wxss': [
    ['.dcline{ position:absolute; left:14rpx; right:14rpx;', '.dcline{ position:absolute; left:0; right:0;'],
    ['.dcdone{ position:absolute; left:14rpx;', '.dcdone{ position:absolute; left:0;'],
    ['.dcrunw{ position:absolute; left:14rpx;', '.dcrunw{ position:absolute; left:0;'],
    ['.dckn{ font-size:24rpx;', '.dckn, .dckt{ white-space:pre-line; }   /* 问773 标签与时间栈手动分行（kl／tl 里的换行） */\n.dckn{ font-size:24rpx;'],
    ['.dck{ flex:1; text-align:center; }', '.dck{ flex:1; min-width:0; text-align:center; } /* 问772 格宽＝1/n，圆点落在每格中线 */'],
  ],
};
function approve(rel, a, out) {
  (APPROVED[rel] || []).forEach(([o, n]) => { if (a.split(o).length !== 2) out.push('已批准替换在基线里没对上 ' + rel + '：' + o.slice(0, 24)); else a = a.replace(o, n); });
  return a;
}
function diff(base) {
  const out = [];
  let names = [];
  try { names = cp.execFileSync('git', ['-C', ROOT, 'ls-tree', '-r', '--name-only', base, '--', OLD], { encoding: 'utf8' }).split('\n').filter(Boolean); } catch (e) { return 'ERR ' + e.message; }
  if (!names.length) out.push('基线里没取到旧目录');
  names.forEach(n => {
    const rel = n.slice(OLD.length + 1);
    let a = '', b = null;
    try { a = cp.execFileSync('git', ['-C', ROOT, 'show', base + ':' + n], { encoding: 'utf8', maxBuffer: 1 << 24 }); } catch (e) { out.push('取基线失败 ' + rel); return; }
    try { b = fs.readFileSync(path.join(ROOT, NEW, rel), 'utf8'); } catch (e) { out.push('新目录缺 ' + rel); return; }
    a = approve(rel, a, out);
    if (a !== b) out.push('内容有差异 ' + rel);
  });
  const have = fs.existsSync(path.join(ROOT, NEW)) ? fs.readdirSync(path.join(ROOT, NEW)) : [];
  const want = names.map(n => n.slice(OLD.length + 1));
  have.forEach(f => { if (want.indexOf(f) < 0) out.push('新目录多出 ' + f); });
  if (fs.existsSync(path.join(ROOT, OLD))) out.push('旧目录还在');
  return out.join('；');
}
module.exports = { diff, OLD, NEW };
