'use strict';
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs=require('node:fs');
const assert=require('node:assert/strict');
const suite=require('./d660-unitstock');
const reads=require('./d662-unitstock-reads');
const diffs=require('./d663-unitstock-diffs');
const boundaries=require('./d664-unitstock-boundaries');
const actual=require('./d665-unitstock-actual');
const source=fs.readFileSync(require.resolve('../cloudfunctions/api/unitstock'),'utf8');
const mutations=[
 ['差异漏单位过滤',"f=>unitOk(me,f.unit)&&(e.unit===undefined||f.unit===e.unit)","f=>(e.unit===undefined||f.unit===e.unit)",reads.run],
 ['差异未补账提前解除',"if(b.bookPieces-b.reservedPieces-b.inTransitPieces-b.frozenPieces<0||Math.round(b.book*1000)-Math.round(b.reserved*1000)-Math.round(b.inTransit*1000)-Math.round(b.frozen*1000)<0)fail('账面仍低于占用，先核清');","",diffs.run],
 ['差异同人复核',"distinct(me,f.proposedIds||f.resolveBy);distinct(me,f.by);","",diffs.run],
 ['数量字符串允许科学计数',"!/^\\d+(\\.\\d+)?$/.test(x.trim())","!Number.isFinite(Number(x))",suite.tests.find(t=>t.name.startsWith('R10')).fn],
 ['零实发不让入账',"if(!actual&&!pieces&&!weight)","if(!pieces&&!weight)",actual.run],
 ['吨先硬顶后舍入',"const r=integer?n:Math.round(n*1000)/1000;if(r>max)","const r=integer?n:Math.round(n*1000)/1000;if(n>max)",actual.run],
 ['账面更正错误复用diff_cases',"diffs:'unit_stock_diffs'","diffs:'diff_cases'",suite.tests.find(t=>t.name.startsWith('T2')).fn],
 ['字段泄漏到DTO',"o.typeText=j.direction", "o.createdBy=j.createdBy;o.typeText=j.direction",suite.tests.find(t=>t.name.startsWith('I16')).fn],
];
(async()=>{for(const [name,from,to,run]of mutations){assert.ok(source.includes(from),name+' mutation location');suite.setModule(suite.load(source.rg(from,to)));let caught=false;try{await run();}catch(e){caught=true;console.log('MUTATION CAUGHT',name,':',e.message);}assert.ok(caught,name+' must fail');}suite.setModule(null);await reads.run();await diffs.run();await boundaries.run();await actual.run();})().catch(e=>{console.error(e);process.exitCode=1;});
