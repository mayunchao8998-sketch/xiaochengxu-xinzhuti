// 问1118：入库页「单位」行左缘与同卡其他格等距（.field 基准 32rpx），三态共用 .f-owner
// 反证：MUT=1 改回 padding:16rpx 0 24rpx 必红
const fs=require('fs'),path=require('path');
const R=path.join(__dirname,'..','miniprogram');
const MUT=+process.env.MUT||0;
let bad=0; const ok=(c,m)=>{ if(!c){bad++;console.log('❌',m);} else console.log('✓',m); };
const app=fs.readFileSync(path.join(R,'app.wxss'),'utf8');
const base=(app.match(/\.page\.v7 \.field\{[^}]*padding:(\d+)rpx (\d+)rpx (\d+)rpx;/)||[]);
ok(base[2]==='32','基准 .page.v7 .field 左右内距 32rpx');
for(const f of ['pages/add/index.wxss','pages/add-tool/index.wxss']){
  let s=fs.readFileSync(path.join(R,f),'utf8');
  if(MUT===1){ if(!s.includes('padding:16rpx 32rpx 24rpx;border-right:none;}')){console.log('MUT 未命中');process.exit(2);} s=s.replace('padding:16rpx 32rpx 24rpx;border-right:none;}','padding:16rpx 0 24rpx;border-right:none;}'); }
  const m=s.match(/\.page\.v7 \.in-basic > \.f-owner\{display:block;[^}]*\}/);
  ok(!!m,f+' 有 .f-owner 整行规则');
  const p=m&&m[0].match(/padding:(\d+)rpx (\d+)rpx (\d+)rpx;/);
  ok(p&&p[2]===base[2],f+' .f-owner 左右内距＝基准 32rpx（贴边即红）');
}
// 三态 wxml 都带 .field.nou：左右内距走同一基准，右缘（箭头）= padding-right 32rpx（.field.nou）
ok(/\.page\.v7 \.field\.nou\{padding-right:32rpx;\}/.test(app),'半屏态箭头右缘 32rpx');
for(const f of ['pages/add/index.wxml','pages/add-tool/index.wxml']){
  const w=fs.readFileSync(path.join(R,f),'utf8');
  const n=(w.match(/class="field nou( wide)? f-owner"/g)||[]).length;
  ok(n===0,f+' 问1300-12：单位行已撤（录入页单位只跟看板当前账），不再有 .f-owner 行：'+n);
  ok(((w+'<view class="field nou f-owner"></view>').match(/class="field nou( wide)? f-owner"/g)||[]).length===1,f+' · 反证：加回单位行即红');
}
console.log(bad?`❌ d7963 有 ${bad} 处不对`:'✅ d7963 全部通过');
process.exit(bad?1:0);
