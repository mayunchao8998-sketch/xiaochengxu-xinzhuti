const d2 = require('./data2.js');
const clone = o => JSON.parse(JSON.stringify(o));
// 缩略图只需要一个能撑开 aspectFill 框的占位，用 1×1 灰 PNG，不再依赖搬家时删掉的 _img.js（2026-09-18）
const IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoaGgAAAMEAYHi8ZjaAAAAAElFTkSuQmCC';

function mk(locked) {
  const d = clone(d2.lib2.wxtask);
  d.tab = 'done';
  const t = d.list[1];                 // TH-0916-05，一车已传
  t.locked = locked;
  const tr = t.trucks[0];
  tr.done = true;
  tr.bill = [IMG]; tr.stamp = [IMG]; tr.head = [IMG]; tr.tail = [IMG];
  d.list = [t];
  return d;
}

module.exports = {
  title: 'wxtask 去掉 AI 提示条后 · 间距复核',
  intro: '<div class="x-intro"><h1>wxtask 去 AI 后</h1><p>看已上传的四张缩略图和下面那一行之间，删掉 AI 提示条后有没有留下空洞。</p></div>',
  rows: [['wxtask 闻喜库提货任务', '已传齐那一段', 'wenxi', [
    ['wxtask#a', '未锁定：缩略图 → 「补传 / 更换」'],
    ['wxtask#b', '已锁定：缩略图 → 「库管已确认」'],
  ]]],
  wenxi: { todo: 0,
    'wxtask#a': { nav: '提货任务', data: mk(false) },
    'wxtask#b': { nav: '提货任务', data: mk(true) },
  }
};
