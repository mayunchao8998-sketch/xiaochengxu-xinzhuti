// -*- coding: utf-8 -*-
// render_q981 · 问981 运维专家观点列表（定稿图 F）与下架半屏（定稿图 G）实渲：真 wxml/wxss → 无头 Chrome 截图。用法：UNITSTOCK_LEGACY_NEW=1 node lab/render_q981.js [输出目录]
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/q981_r'; fs.mkdirSync(OUT, { recursive: true });
const mk = (id, text, pubText, left) => ({ id, text, source: '来源名称', org: '机构名称', pubText, left });
const live = [mk('a', '示例：本周库存连降，现货价或小幅走强', '11-10', 5), mk('b', '示例：需求转弱，价格上方空间有限', '11-08', 3), mk('c', '示例：焦炭提降落地，成本支撑小幅下移', '11-07', 2)];
const expired = [mk('d', '示例：节前备货启动，建材成交有所回暖', '11-02', 0), mk('e', '示例：钢厂检修增多，供应端边际收紧', '10-31', 0)];
const base = { loaded: true, err: '', live, expired, sheet: null, busy: false };
const frames = { 'F-列表': base, 'G-下架半屏': Object.assign({}, base, { sheet: live[0] }) };
const jobs = [];
for (const k of Object.keys(frames)) {
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml('pages/opsfix/expert', frames[k], false));
  jobs.push(f, path.join(OUT, k + '.png'));
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }) });
console.log('done', OUT);
