// -*- coding: utf-8 -*-
// d7909 · 问1085-11：三家岗位卷（lab/aieval/gen_tri_roles.js）的不变量，不调真模型、不碰线上
//  a 重出一遍与盘上卷逐字一致（程序出题＋程序算标准答案，含 oracle 核对）
//  b 题数不少于旧岗位卷（218）；岗位覆盖＝领导、业务经理、库管、物采、运维、客户
//  c 只出三家：卷里不得有电商、天津、内部单位，题号唯一，且不与旧卷（paper276／350／350m／main200）撞「人＋问句」
//  d 跨账题：三家岗位里集采、本部的人问别家＝固定拒答句；留出卷与训练卷互不相交且和全卷对得上
//  e 旧卷不动：旧岗位卷与 OWN_UNIT 登记原样在，封存说明文件在
'use strict';
require('./load');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const A = path.join(__dirname, 'aieval') + '/';
let fail = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) fail++; };
const T = JSON.parse(fs.readFileSync(A + 'paper-tri.json', 'utf8')), H = JSON.parse(fs.readFileSync(A + 'paper-tri-heldout.json', 'utf8'));
const all = T.items.concat(H.items);
const r = cp.spawnSync('node', [A + 'gen_tri_roles.js', '--verify'], { encoding: 'utf8', env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1', AI_PICK_SECRET: 'drill-only-not-a-secret' }), timeout: 280000 });
ok(r.status === 0 && /逐字一致=true/.test(r.stdout), 'a 重出与盘上卷逐字一致（' + (r.stdout || '').trim().split('\n').pop().slice(0, 60) + '）');
const oldN = ['cases.dev', 'cases.heldout', 'cases.heldout2', 'cases.train1', 'cases.train2', 'cases.train3', 'cases.train4', 'cases.train5', 'cases.train6'].reduce((n, f) => { const j = JSON.parse(fs.readFileSync(A + 'surfaces/roles/' + f + '.json', 'utf8')); return n + (Array.isArray(j) ? j : j.cases || j.items || []).length; }, 0);
ok(oldN > 0 && all.length >= 218 && all.length >= Math.min(oldN, 218), 'b 题数 ' + all.length + ' ≥ 旧岗位卷 218（旧岗位卷文件合计 ' + oldN + '）');
const grp = {}; all.forEach(i => { grp[i.role] = (grp[i.role] || 0) + 1; });
['领导', '业务经理', '库管', '物采', '运维', '客户'].forEach(g => ok(grp[g] > 0, 'b 岗位「' + g + '」有题 ' + (grp[g] || 0)));
ok(!all.some(i => /电商|天津|内部单位|o-uX|o-e|o-tj/.test(i.q + i.who + i.tag + i.unit)), 'c 卷里没有已撤单位');
ok(new Set(all.map(i => i.id)).size === all.length, 'c 题号唯一');
const used = new Set(); ['paper276.json', 'paper350.json', 'paper350m.json', 'paper-main200.json'].forEach(f => JSON.parse(fs.readFileSync(A + f, 'utf8')).items.forEach(i => used.add(i.who + '|' + i.q)));
ok(!all.some(i => used.has(i.who + '|' + i.q)), 'c 与旧卷无「人＋问句」重复');
ok(all.every(i => i.setup === 'tri'), 'c 全部走三家种子（setup=tri）');
const FENCE = require('../cloudfunctions/ai/consign.js').FENCE;
const side = all.filter(i => i.grp === '三家-跨账互问' && (i.unit === 'jicai' || i.unit === 'benbu'));
ok(side.length > 0 && side.every(i => i.exp.denyText === FENCE), 'd 集采、本部的人问别家＝固定拒答句 ' + side.length + ' 题');
const ids = new Set(T.items.map(i => i.id)); ok(!H.items.some(i => ids.has(i.id)) && T.count + H.count === all.length, 'd 训练卷与留出卷不相交（' + T.count + '＋' + H.count + '）');
ok(fs.existsSync(A + '已撤单位历史基线.md') && /封存/.test(fs.readFileSync(A + '已撤单位历史基线.md', 'utf8')), 'e 封存说明在');
ok(/'电商领导': '电商分公司'/.test(fs.readFileSync(A + 'grade276.js', 'utf8')), 'e grade276 的 OWN_UNIT 登记原样在');
console.log(fail ? '❌ 共 ' + fail + ' 处不过' : '✅ d7909 全过'); process.exit(fail ? 1 : 0);
