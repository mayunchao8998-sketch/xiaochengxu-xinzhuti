// 2026-11-13 问1029-11：工具配置的离线导出与校验（不连库、不写库）。
//  node tools/toolcfg_export.js                    把当前代码基线导成 t1 版本文档（JSON，打到标准输出）：工具描述（含客户版）、目录全文；词表补丁、守则替换为空
//  node tools/toolcfg_export.js --check 文档.json [--paper 考卷.json] [--parent 上一版.json]
//                                                  按服务端同一套校验再跑一遍；带 --paper 时多一道反特判闸（库里文字与考卷题面 8 字以上重合即不过）。不过退出码 1
//  考卷文件：JSON 数组（字符串，或带 q／question／ask／text 字段的对象）。lab 目录不随云函数部署，所以反特判闸只在这里离线跑。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, '../lab/node_modules'), path.join(__dirname, '../lab/vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('../lab/clock_after_launch');
const { load } = require('../lab/load');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const TC = require(path.join(AI, 'toolcfg.js'));
const ai = load('cloudfunctions/ai/index.js');
const env = ai._t.toolCfgEnv();
const args = process.argv.slice(2);
const arg = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : ''; };
function papers(file) {
  const a = JSON.parse(fs.readFileSync(file, 'utf8'));
  return (Array.isArray(a) ? a : (a.items || a.cases || [])).map(x => typeof x === 'string' ? x : String(x.q || x.question || x.ask || x.text || '')).filter(Boolean);
}
function exportDoc() {
  const tools = {};
  env.toolNames.forEach(n => { tools[n] = { desc: env.desc[n] }; if (env.guestDesc[n]) tools[n].descGuest = env.guestDesc[n]; });
  const catalog = {}; Object.keys(env.catalog).forEach(n => { catalog[n] = env.catalog[n]; });
  return { ver: 't1', triage: '选工具补词', note: '基线导出（问1029-11）：与代码里现行工具描述、目录逐字一致，行为不变', baseCode: TC.fingerprint(env.toolNames, env.desc), layers: { tools, catalog } };
}
if (args.indexOf('--check') >= 0) {
  const doc = JSON.parse(fs.readFileSync(arg('--check'), 'utf8'));
  const parent = arg('--parent') ? JSON.parse(fs.readFileSync(arg('--parent'), 'utf8')) : null;
  const e2 = Object.assign({}, env, arg('--paper') ? { papers: papers(arg('--paper')) } : {});
  const r = TC.validate(doc, e2, parent);
  if (r.ok) console.log('校验通过：' + r.doc.ver + '，改动层 ' + (r.doc.changed.join('、') || '无') + '，sha ' + r.doc.sha.slice(0, 12) + '，' + r.doc.size + ' 字节');
  else { console.log('校验不过：'); r.errs.forEach(m => console.log(' - ' + m)); }
  process.exit(r.ok ? 0 : 1);
} else {
  process.stdout.write(JSON.stringify(exportDoc(), null, 1) + '\n');
}
