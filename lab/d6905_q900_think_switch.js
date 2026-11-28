// -*- coding: utf-8 -*-
// 问900：关思考开关。默认（问904）发 thinking:{type:"disabled"}；AI_THINK_MODE=none／both／keep 各自的字段；单步 thinkOn 不发。
const { spawnSync } = require('child_process'); const path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const child = (mode, thinkOn) => {
  const code = "process.env.NODE_PATH=" + JSON.stringify(path.join(__dirname, 'node_modules')) + ";require('module').Module._initPaths();require(" + JSON.stringify(path.join(__dirname, 'load')) + ");const L=require(" + JSON.stringify(path.join(__dirname, 'd1800_base')) + ").req('cloudfunctions/ai/llm.js');let got;L._setModel(async p=>{got=p.thinkFields;return{text:'x',messages:[{role:'assistant',content:'x'}]}});" +
    "L.chat({system:'s',user:'u'" + (thinkOn ? ",thinkOn:true" : "") + "}).then(()=>console.log(JSON.stringify(got)));";
  const env = Object.assign({}, process.env); delete env.AI_THINK_MODE; if (mode) env.AI_THINK_MODE = mode;
  return JSON.parse(spawnSync(process.execPath, ['-e', code], { env, encoding: 'utf8', timeout: 30000 }).stdout.trim().split('\n').pop());
};
ok(JSON.stringify(child('')) === '{"thinking":{"type":"disabled"}}', '默认＝thinking:{type:disabled}（问904）');
ok(JSON.stringify(child('disabled')) === '{"thinking":{"type":"disabled"}}', 'disabled＝thinking:{type:disabled}');
ok(JSON.stringify(child('none')) === '{"reasoning_effort":"none"}', 'none＝reasoning_effort:"none"（旧默认，仍可选）');
const b = child('both'); ok(b.reasoning_effort === 'none' && b.thinking && b.thinking.type === 'disabled', 'both 两个都发');
ok(JSON.stringify(child('keep')) === '{}', 'keep 不发（等于改前）');
ok(JSON.stringify(child('', true)) === '{}', '单步 thinkOn 不发关思考字段');
console.log(bad ? 'd6905 ❌ ' + bad : 'd6905：全绿');
process.exit(bad ? 1 : 0);
