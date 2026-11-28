// -*- coding: utf-8 -*-
// d4958 · 真调 bbf640af 分诊 D207 新错法（问197，11-01）：工具查空，模型整句只有「要查更早时段请给具体日期。」，
//   emptyFix 把「请给」当承认词，没先补「没查到」。层＝程序事后补层。
// 判什么：① 查空（工具不是在要参数）而回话只有请求 → 首句补「没查到符合条件的数据。」；② 回话已带真承认词不重复补；
//   ③ 工具自己就是在向用户要参数（请给起止日期）→ 回话照旧不补。
// 反证：D4958_MUT=old 撤掉 toolAsks 判断，①必须变红。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const f = path.join(AI, 'assistant.js'), org = fs.readFileSync(f, 'utf8');
if (process.env.D4958_MUT === 'old') {
  const to = org.replace(/\(toolAsks \? ADMIT_RE : ADMIT_NOREQ\)/, 'ADMIT_RE');
  if (to === org) { console.log('反证没改动'); process.exit(3); }
  fs.writeFileSync(f, to); process.on('exit', () => fs.writeFileSync(f, org));
}
require('./load.js');
const A = require(f);
let N = 0, M = 0;
const ok = (c, m) => { N++; if (c) M++; console.log((c ? '通过 ' : '失败 ') + m); };
const empty = [{ tool: 'getOutbound', result: { text: '2026-09-01 至 2026-09-20没有出库。', table: [], data: {} } }];
const ask = [{ tool: 'getOutbound', result: { text: '请给起止日期。', table: [], data: {} } }];
ok(/^没查到符合条件的数据。/.test(A.emptyFix('要查更早时段请给具体日期。', empty, '天津独有的出库', '2026-09-20')), '① 查空只有请求：补首句结论');
ok(A.emptyFix('没有出库记录。要查更早时段请给具体日期。', empty, 'x', '2026-09-20') === '没有出库记录。要查更早时段请给具体日期。', '② 已带真承认词不重复补');
ok(A.emptyFix('请给起止日期。', ask, 'x', '2026-09-20') === '请给起止日期。', '③ 工具在要参数：回话照旧');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + (N - M));
process.exit(N === M ? 0 : 1);
