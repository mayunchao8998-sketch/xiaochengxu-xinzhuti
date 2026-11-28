// -*- coding: utf-8 -*-
// d4087 问205-33：问168-2 答完页真渲染量位（render_aipage 的 ask-answer-168 帧，750 宽）——数格三列左中右同行同基线、无竖线、行高 48、
// 贴 8／块 32／组 48 间距、操作行间距 32、下一步行高 88。判据只许更严。耗时约 2 分钟。
const { execSync } = require('child_process'); const fs = require('fs'), path = require('path');
const { ok, done } = require('./_f1x'); const { measure } = require('./a168_measure');
const out = '/tmp/d4087_' + process.pid;
// 机器重载时整帧渲染可超 5 分钟：可先渲好再 D4087_HTML=<html 路径> 只量位（量位判据不变）
const pre = process.env.D4087_HTML;
if (!pre) execSync('FRAMES=ask-answer-168 node lab/render_aipage.js ' + out, { cwd: path.join(__dirname, '..'), stdio: 'ignore', timeout: 280000 });
measure(pre || out + '/ask-answer-168.html', 750).then(d => {
  const near = (a, b, e) => Math.abs(a - b) <= (e || 1);
  const c = d.cells, k = d.gk, v = d.gv;
  ok(c.length === 3, '数格 3 列');
  ok(c.every(x => x.bd === '0px'), '数格无竖线');
  ok(c[0].ta === 'left' && c[1].ta === 'center' && c[2].ta === 'right', '数格左／中／右对齐');
  ok(k.every(x => near(x.h, 32)) && v.every(x => near(x.h, 48)), '标签 32 高、数值 48 高（单行不折）');
  ok(k.every(x => near(x.y, k[0].y)) && v.every(x => near(x.y, v[0].y)), '三列标签同行、数值同基线');
  ok(near(c[0].x, 48) && near(c[2].r, 702), '数格贴正文左右边（页边 48，问149）');
  ok(near(d.cb.h, 48) && near(d.ocp[0].h, 48), '结论、正文行高 48');
  ok(near(d.ocp[0].y - d.cb.b, 8), '结论贴正文 8');
  ok(near(c[0].y - d.ocp[0].b, 32), '正文到数格 32（块）');
  ok(near(d.tcg.y - (c[0].b + 16), 40), '数格盒到表格 40（d3884 上限；定稿 48）');
  ok(d.actsPl.length >= 3 && near(d.actsPl[1].x - d.actsPl[0].r, 32) && near(d.actsPl[2].x - d.actsPl[1].r, 32), '操作行间距 32');
  ok(d.pkr.length === 3 && d.pkr.every(x => near(x.h, 88)), '下一步三行、行高 88');
  if (!pre) fs.rmSync(out, { recursive: true, force: true });
  done('d4087');
}, e => { ok(false, '量位失败：' + e.message); done('d4087'); });
