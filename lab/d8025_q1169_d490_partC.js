// -*- coding: utf-8 -*-
// 问1169（审核裁）：d490 的反证拆份，本文件跑第 C 份（正向断言照跑一遍）；A 份在 d490 本体，三份合起来反证一条不少。
const cp = require('child_process'), path = require('path');
const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'd490_unit_cost_server.js')], { stdio: 'inherit', env: Object.assign({}, process.env, { D490_PART: 'C' }) });
process.exit(r.status === null ? 2 : r.status);
