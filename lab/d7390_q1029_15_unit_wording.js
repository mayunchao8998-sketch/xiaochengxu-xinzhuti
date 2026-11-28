// -*- coding: utf-8 -*-
'use strict';
// d7390 问1029-15：单位／货主叫法统一（照作图终稿 7 张）。同一件事叫「货主」；三家叫 贸易分公司／物贸本部／集采分公司；
// 数据键（物资贸易总部）不动，只在显示处换；owners.js:57 跳转参数、aioutcome「账本毛利」、stock 首屏不动。只许加严。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } };
const pw = rd('pages/plan/index.wxml'), gw = rd('pages/add-tool/pg-plan/index.wxml');
ok(!pw.includes('<text class="k17">货主</text>') && !pw.includes('<text class="k17">货源</text>') && !pw.includes('<text class="pfixk lbl">货源</text>') && !/ownerExt\}\}" bindtap="ownerOpen"/.test(pw) && !/ows-t/.test(pw), 'plan 下计划：外部寄存货主行不存在（问1184-04 撤；货源／货主两种旧字样都不得回来）');
ok(!gw.includes('<text class="k17">货主</text>') && !/ows-t/.test(gw) && !/ownerExt\}\}" bindtap="ownerOpen"/.test(gw), 'pg-plan 生成物同步：货主行与寄存小标同样不存在');
ok(!rd('pages/import/index.wxml').includes('<text class="k">货源</text>') && !rd('pages/import/index.wxml').includes('<text class="k">货主</text>') && !rd('pages/import/index.wxml').includes('ownerPick') && rd('pages/import/index.js').includes('curbook.js'), 'import 发货表：不另给货源／单位选项，取看板当前账（问1300-12）');
// 问1184-02：unitstock／ext 页面整页已删，相关断言随页退役；以下只留仍存在的页面与 DISPLAY 断言。
// 问1004-128：wxs 里不写单位名（d7380 扫描），换名表由页面 data.nm 取 bookunits.DISPLAY（键为 HQ 常量）传进来；wxs 只按表换
ok(require(path.join(MP, 'utils/bookunits.js')).DISPLAY[require(path.join(MP, 'utils/bookunits.js')).HQ] === '物贸本部' && Object.keys(require(path.join(MP, 'utils/bookunits.js')).DISPLAY).length === 1, 'DISPLAY 只把本部换成物贸本部（集采照原名）');
const ic = rd('pages/opsfix/invcheck.js');
ok(ic.includes("r.pool === 'self' ? '贸易分公司' : '寄存'") && !ic.includes("'自营'"), 'invcheck：自营→贸易分公司');
ok(rd('pages/aioutcome/index.wxml').includes('账本毛利'), '不动：aioutcome 账本毛利');
console.log(bad ? '✗ d7390 红 ' + bad : '✓ d7390 全绿');
process.exit(bad ? 1 : 0);
