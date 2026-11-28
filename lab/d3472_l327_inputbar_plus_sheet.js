// -*- coding: utf-8 -*-
// d3472 · 2026-10-24 m1024-l6 问088 补 L327／L327-2：输入栏终态＋、输入框、按住说话、发送（问300 拿掉上一问键），其余入口收进＋半屏（拍照、相册、会话文件等）
// 末行「共 N 项，通过 M，失败 K」。每组都带撤修反证：把落地代码改回去（字符串替换后重载），对应判据必须变红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram', 'pages', 'aiask'), CF = path.join(ROOT, 'cloudfunctions', 'ai');
const rd = p => fs.readFileSync(p, 'utf8');
const load = (src, req) => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, req || require); return m.exports; };


const X = load(rd(path.join(MP, 'x1024_l6.js')));
const wxml = rd(path.join(MP, 'index.wxml')), js = rd(path.join(MP, 'index.js'));
const tpl = wxml.slice(wxml.indexOf('<template name="inbar">'), wxml.indexOf('</template>', wxml.indexOf('<template name="inbar">')));
ok(tpl.length > 100, '1 找得到输入条模板 inbar');
ok(/class="plusb[^"]*"[^>]*bindtap="plusOpen"/.test(tpl) || /bindtap="plusOpen"[^>]*class="plusb/.test(tpl), '2 输入条有＋，点开半屏');
ok(!/prevTap|prevb|上一问/.test(tpl), '3 输入条没有上一问键（问300）');
ok(/bindtap="send"|bindtap="sendTap"|send/.test(tpl), '4 输入条有发送');
['deepb', 'modep', 'fulb', 'cdvm', 'snapb'].forEach((c, i) => ok(tpl.indexOf(c) < 0, (5 + i) + ' 输入条里不再平铺 ' + c + '（已收进＋）'));
const rows = X.plusRows({ upOk: true, snaps: [{}], cdDirect: true, fx: { deep: true, full: true, mode: false, voice: true } });
ok(rows.slice(0, 3).map(r => r.t).join('|') === '拍照|相册|会话文件', '10 ＋半屏前三项＝拍照、相册、会话文件');
ok(rows.some(r => r.k === 'snap') && rows.some(r => r.k === 'direct' && r.on === true) && rows.some(r => r.k === 'deep') && rows.some(r => r.k === 'full'), '11 拍单据、直查、深度、全屏都在＋里');
ok(X.plusRows({ upOk: false, fx: {} }).every(r => r.k !== 'photo' && r.k !== 'file'), '12 没有上传权限的岗位看不到拍照、相册、文件');
ok(/plusOpen\(\)/.test(js) && /plusPick\(e\)/.test(js) && /plusClose\(\)/.test(js), '13 页面有 plusOpen／plusPick／plusClose');
const uses = wxml.split('\n').filter(l => /is="inbar"/.test(l));
ok(uses.length >= 1 && uses.every(l => !/prevN/.test(l)), '14 每处引用 inbar 模板的 data 都不带 prevN（问300）');
// 11-01 问438（用户看过定稿图）：半屏改为三块大按钮＋两行，由 plusView 从 plusRows 分区；改钉分区且一个入口不丢（更严：多钉 lost 为空、话筒与展开钮回到输入条）
const pv = X.plusView({ upOk: true, snaps: [{}], cdDirect: true, fx: { deep: true, full: true, mode: true, voice: true, detail: true, incog: true } });
ok(/plusSheet/.test(wxml) && /wx:for="{{plusV\.tiles}}"/.test(wxml) && /wx:for="{{plusV\.rows}}"/.test(wxml) && !/wx:for="{{plusRows}}"/.test(wxml)
  && pv.tiles.length === 0 && pv.lost.length === 0 && pv.rows[0].k === 'mode'
  && /bindtap="cdVoiceMode"[^>]*aria-label="按住说话"/.test(tpl) && /bindtap="fullOpen"[^>]*aria-label="全屏编辑"/.test(tpl), '15 ＋半屏按 plusView 分区出块和行，入口一个不丢；按住说话、全屏编辑回到输入条');
// 撤修反证
const bad = load(rd(path.join(MP, 'x1024_l6.js')).rg("rows.push({ k: 'photo', t: '拍照' }); ", ''));
ok(bad.plusRows({ upOk: true, snaps: [], fx: {} })[0].t !== '拍照', '16 撤修反证：去掉拍照后第 10 项会变红');
const has2 = t => /class="plusb[^"]*"[^>]*bindtap="plusOpen"/.test(t) || /bindtap="plusOpen"[^>]*class="plusb/.test(t);
ok(has2(tpl) && !has2(tpl.rg(/bindtap="plusOpen"/g, 'bindtap="x"')), '17 撤修反证：撤掉＋的 plusOpen 绑定后，第 2 项的判据会变红');
// 2026-10-24 审查：有上传权限但本岗没有单据类型时，拍照、相册点了没反应，不该出
const noSnap = X.plusRows({ upOk: true, snaps: [], fx: {} });
ok(noSnap.every(r => r.k !== 'photo' && r.k !== 'album') && noSnap.some(r => r.k === 'file'), '18 本岗没有单据类型：不出拍照、相册，会话文件照出');
const bad2 = load(rd(path.join(MP, 'x1024_l6.js')).rg("if ((d.snaps || []).length) { rows.push({ k: 'photo', t: '拍照' }); rows.push({ k: 'album', t: '相册' }); }", "rows.push({ k: 'photo', t: '拍照' }); rows.push({ k: 'album', t: '相册' });"));
ok(bad2.plusRows({ upOk: true, snaps: [], fx: {} }).some(r => r.k === 'photo'), '19 撤修反证：去掉单据类型条件后，第 18 项的判据会变红');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
