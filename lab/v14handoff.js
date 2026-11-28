'use strict';
// 仅从修改前备份取基线；不读取正式仓 git 历史，不打包依赖软链。
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../03-交回');
const modified=['cloudfunctions/api/index.js','cloudfunctions/api/unitstock.js','cloudfunctions/api/unitstock_runtime.js','cloudfunctions/api/fieldreg.js','lab/d657_d490_page_lifecycle.js'];
const added=['cloudfunctions/api/taskindex.js','lab/v14ledger.js','lab/v14round.js','lab/v14handoff.js',
 'lab/v14capture.js',
 ...fs.readdirSync(__dirname).filter(x=>/^d7(?:0\d|1[0-7])_.*\.js$/.test(x)).sort().map(x=>'lab/'+x),
 'docs/V1-4-路由角色状态台账-20261004.md'];
let patch='',list=[];
for(const rel of [...modified,...added]){
 const old=modified.includes(rel)?path.join(out,'基线比对-632124c',rel):'/dev/null',next=path.join(root,rel);
 const r=cp.spawnSync('git',['diff','--no-index','--',old,next],{encoding:'utf8',maxBuffer:32<<20});
 if(r.error||![0,1].includes(r.status))throw Error(rel+': '+(r.stderr||r.error));
 let diff=r.stdout;
 if(diff){
  diff=diff.replace(/^diff --git .*$/m,'diff --git a/'+rel+' b/'+rel)
   .replace(/^--- .*$/m,'--- '+(old==='/dev/null'?'/dev/null':'a/'+rel))
   .replace(/^\+\+\+ .*$/m,'+++ b/'+rel);
  patch+=diff;
 }
 list.push({file:rel,kind:modified.includes(rel)?'修改':'新增',sha256:crypto.createHash('sha256').update(fs.readFileSync(next)).digest('hex')});
}
fs.writeFileSync(path.join(out,'V1-4-阶段回交.patch'),patch);
fs.writeFileSync(path.join(out,'V1-4-阶段文件SHA256.json'),JSON.stringify(list,null,2)+'\n');
console.log('V1-4 阶段补丁 '+list.length+' 文件；不表示闭环或上线许可');
