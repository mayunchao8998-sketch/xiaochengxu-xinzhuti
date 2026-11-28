// -*- coding: utf-8 -*-
// d7999b · 问1190：流水行「物贸本部」单位胶囊（.bl-ip，带阴影）的父级不许 overflow:hidden，否则阴影被裁成一块方影
const run = require('./_a7lib.js');
const PAGES = [['pages/list', 'bl-party'], ['pages/list-tool', 'bl-party'], ['pages/taskcenter', 'pt']];
const chk = (rd, ok) => {
  PAGES.forEach(([p, cls]) => {
    const css = rd(p + '/index.wxss'), wx = rd(p + '/index.wxml');
    ok(/class="bl-ip"/.test(wx), p + ' 摆着单位胶囊 .bl-ip');
    const bad = css.split('}').map(r => r.split('{')).filter(a => a.length === 2 && new RegExp('(^|[\\s,])(\\.c1 )?\\.' + cls + '(\\.s)?\\s*$').test(a[0].trim()) && /overflow\s*:\s*hidden/.test(a[1]));
    ok(bad.length === 0, p + ' 胶囊父级 .' + cls + ' 不裁剪（overflow:hidden 条数 ' + bad.length + '）');
  });
  const tc = rd('pages/taskcenter/index.wxml'), tcs = rd('pages/taskcenter/index.wxss');
  ok(!/>\{\{item\.party\}\}<text class="bl-ip"/.test(tc) && /\.pt \.ptn\{[^}]*text-overflow:ellipsis/.test(tcs), '任务中心：省略号挪到名字文本 .ptn 上，胶囊不被裁');
};
const sw = (name, f, from, to) => ({ name, fn: (file, s) => file === f ? s.split(from).join(to) : s });
run('d7999b 问1190 单位胶囊不被裁成方影', chk, [
  sw('流水 .bl-party 加回 overflow:hidden', 'pages/list/index.wxss', '.bl-party{font-size:var(--fs-3);font-weight:600;color:var(--ink);white-space:nowrap;}', '.bl-party{font-size:var(--fs-3);font-weight:600;color:var(--ink);overflow:hidden;white-space:nowrap;}'),
  sw('任务中心 .pt.s 加回 overflow:hidden', 'pages/taskcenter/index.wxss', 'margin-top:8rpx;display:flex;align-items:center;min-width:0;white-space:nowrap;}', 'margin-top:8rpx;overflow:hidden;white-space:nowrap;}'),
  sw('任务中心 .c1 .pt 加回 overflow:hidden', 'pages/taskcenter/index.wxss', 'margin-top:16rpx;display:flex;align-items:center;min-width:0;white-space:nowrap;}', 'margin-top:16rpx;overflow:hidden;white-space:nowrap;}')
]);
