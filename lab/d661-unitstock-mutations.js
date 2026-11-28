'use strict';
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs=require('node:fs');
const assert=require('node:assert/strict');
const suite=require('./d660-unitstock');
const source=fs.readFileSync(require.resolve('../cloudfunctions/api/unitstock'),'utf8');
// 在内存 loader 中实际改生产模块。每个变异运行完整真实行为用例。
const mutations=[
 ['负账 clamp',"b[bucket+'Pieces']+=p;","b[bucket+'Pieces']=Math.max(0,b[bucket+'Pieces']+p);",'T2 P7 P12'],
 ['撤单改用申请量',"if(j.status==='keeper_export'){const gs=aggregate(j.approvedRows)","if(j.status==='keeper_export'){const gs=aggregate(j.rows)",'P14'],
 ['旧身份提批闸移除',"(Array.isArray(id)?id:[id]).some(x=>own(me,x))","(Array.isArray(id)?id:[id]).includes(me._openid)",'I19'],
 ['同规格硬顶改逐行',"if(a.pieces>US_BOOK_MAX_P||a.milli>US_BOOK_MAX_T*1000)","if(false)",'W3 W6a'],
 ['整车限载改40.001',"US_TRUCK_MAX_T = 40,","US_TRUCK_MAX_T = 40.001,",'R10'],
 ['未知错误也重试',"if(!e||Number(e.errCode!==undefined?e.errCode:e.code)!==-502001)throw e;","",'P9 P13'],
 ['更正版本闸移除',"if((b?b.ver:0)!==f.baseVer)fail('账已变，请刷新');","",'C2 C10 P4'],
];
(async()=>{for(const [name,from,to,target]of mutations){assert.ok(source.includes(from),name+' mutation location');suite.setModule(suite.load(source.rg(from,to)));let failed=false;try{await suite.tests.find(t=>t.name.startsWith(target)).fn();}catch(e){failed=true;console.log('MUTATION CAUGHT',name,':',e.message);}assert.ok(failed,name+' must fail target');}suite.setModule(null);await suite.run();})().catch(e=>{console.error(e);process.exitCode=1;});
