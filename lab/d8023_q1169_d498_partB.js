// -*- coding: utf-8 -*-
// 问1169（审核裁）：d498 的反证拆份，本文件跑 N11～N20（正向断言照跑一遍）；N1～N10 在 d498 本体。两份合起来反证二十条一条不少。
const cp = require('child_process'), path = require('path');
const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'd498_a24_readall_failclosed.js')], { stdio: 'inherit', env: Object.assign({}, process.env, { D498_PART: 'B' }) });
process.exit(r.status === null ? 2 : r.status);
