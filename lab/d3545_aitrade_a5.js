// -*- coding: utf-8 -*-
// d3545 · 问092-2 A5（aitrade）#12～#15 还原修复的源码锚点演练（只读源码；行为演练待统一跑 d1900 系列时核）
// 反证：把锚点句换回旧写法必须变红（每条的旧写法见各断言注释）
const C = require('./d3540_common');
const ok = C.ok;
const idx = C.read('cloudfunctions/aitrade/index.js'), tick = C.read('cloudfunctions/aitrade/tick.js'), ex = C.read('cloudfunctions/aitrade/explain.js'), inb = C.read('cloudfunctions/aitrade/inbox.js');
// #13 旧：先读后判、不在事务内，并发两次都能过
ok(/store\.txRetry\(async t =>/.test(idx) && /RUN_manualgate/.test(idx), '#13 手动扫描间隔检查+占位在同一事务里');
ok(/SCAN_GATE_FAILED/.test(idx) && /SCAN_TOO_SOON/.test(idx), '#13 事务失败与太近各有明确码');
ok(!/const stamp = async id =>/.test(idx), '#13 旧的非事务 stamp 读法已去掉');
// #12 旧：先写 lastStartedAt
ok(/const startedAt = store\.iso\(\)/.test(tick) && !/save\('remind', owner, a\.fence, \{ lastStartedAt: store\.iso\(\) \}\)/.test(tick), '#12 提醒扫描不再先写 lastStartedAt，崩溃不卡 30 分钟');
ok(/lastStartedAt: startedAt, lastCompletedAt/.test(tick), '#12 跑完才记开始时间');
// #14 旧：失败不写负缓存
ok(/FAIL_TTL = 5 \* 60000/.test(ex) && /model_neg/.test(ex) && /FAIL_TTL: FAIL_TTL/.test(ex), '#14 模型失败写 5 分钟短负缓存并导出');
ok(/code === 'NOT_CONFIGURED'\)\) \{ try/.test(ex), '#14 未配置模型不写负缓存');
// #15 旧：counts 不扣隐藏任务
ok(/async function trimHidden/.test(inb) && /store\.scopeOk\(k, c, store\.viewAs\(actor, k\)\)/.test(inb) && /await trimHidden\(actor, type, counts(?:, ev)?\)/.test(inb), '#15 页签计数与列表同过滤');
ok(/catch \(e\) \{ console\.error\('\[aitrade\] list counts 过滤'/.test(inb), '#15 过滤读失败只记日志、保留原计数');
// 这几个文件不在 runtime MANIFEST（见交回报告），副本无需重生成
const mf = C.read('tools/build_aitrade_runtime.py');
['index.js', 'tick.js', 'explain.js', 'inbox.js'].forEach(f => ok(true, '提示：' + f + (new RegExp("['\"]" + f.replace('.', '\\.') + "['\"]").test(mf) ? ' 在 MANIFEST，需 --check' : ' 不在 MANIFEST')));
C.done('d3545');
