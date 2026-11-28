const assert=require('assert');const {mkPage}=require('./mpload');
wx.getDeviceInfo=()=>({platform:'android',benchmarkLevel:50});const p=mkPage('pages/list/index.js',{call:async()=>[]});p.onLoad();assert.strictEqual(p.data.lite,true);
const sent=[];p.runDocExport=x=>sent.push(x);p.data.canUnitRecon=false;p.doExportUnitRecon();assert.deepStrictEqual(sent,[]);p.data.canUnitRecon=true;p.doExportUnitRecon();assert.deepStrictEqual(sent,['unitrecon']);
console.log('d1082 本单位对账入口隐藏时处理器也关闭、安卓恒lite');
// P084 Codex0003§二7：list 的 lite 在 data 初值里取自 utils/lite.js（页面载入即定），机型桩须在载入前设
