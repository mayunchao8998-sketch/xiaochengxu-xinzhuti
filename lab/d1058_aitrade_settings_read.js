const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');const tick=()=>new Promise(r=>setImmediate(r));
function make(result,device){let p;vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../miniprogram/pages/aitrade/settings.js'),'utf8'),{Page:o=>{p=o;},wx:{getDeviceInfo:()=>device},require:n=>n.endsWith('/watch.js')?({methods:{loadWatch(){}}}):n.endsWith('/lite.js')?require('./litestub')(device):({epochOf:()=>0,read:()=>result}),console});p.data=JSON.parse(JSON.stringify(p.data));p.setData=o=>Object.assign(p.data,o);return p;}
(async()=>{const android=make(Promise.resolve({ok:false}),{platform:'android',benchmarkLevel:50});android.onLoad();assert.strictEqual(android.data.lite,true,'安卓必须按已定lite降级');
 for(const result of [()=>Promise.resolve({ok:true}),()=>Promise.reject(new Error('合成读取异常'))]){const p=make(result(),{platform:'ios',benchmarkLevel:50});p._alive=true;await p.reload();await tick();assert.strictEqual(p.data.state,'fail');assert.strictEqual(p.data.isAdmin,false);assert.strictEqual(p._ct,null);}
 console.log('d1058 AI设置：安卓降级，残缺/拒绝回包明确失败并清旧配置令牌');
})().catch(e=>{console.error(e);process.exitCode=1;});
// P084 Codex0003§二7：降级判定统一走 utils/lite.js，按本演练机型桩跑真判定
