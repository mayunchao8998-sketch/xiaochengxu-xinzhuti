// d1660 wp1：plan／request／register 比图修复（P002 P067～P070 P083）。BASE=1 时读 f6018c59 版（撤修应红）
const assert=require('assert'),fs=require('fs'),cp=require('child_process'),path=require('path');
const root=path.join(__dirname,'..');
const rd=f=>process.env.BASE?cp.execFileSync('git',['show','f6018c59:'+f],{cwd:root,encoding:'utf8'}):fs.readFileSync(path.join(root,f),'utf8');
const PW=rd('miniprogram/pages/plan/index.wxml'),PS=rd('miniprogram/pages/plan/index.wxss'),PJ=rd('miniprogram/pages/plan/index.js');
const RW=rd('miniprogram/pages/request/index.wxml'),RS=rd('miniprogram/pages/request/index.wxss'),RJ=rd('miniprogram/pages/request/index.js');
const GW=rd('miniprogram/pages/register/index.wxml'),GS=rd('miniprogram/pages/register/index.wxss');
const t=(n,f)=>{try{f();console.log('ok  '+n)}catch(e){console.log('FAIL '+n+' :: '+e.message.split('\n')[0]);process.exitCode=1}};
t('request 标签用 m.date/m.opTime',()=>{assert(!/m\.dateLabel|m\.timeLabel/.test(RW));assert(/\{\{m\.date\}\}/.test(RW)&&/\{\{m\.opTime\}\}/.test(RW))});
t('request 根类有聚焦态与提交中只读',()=>{assert(/\.v27 \.field:focus-within/.test(RS));assert(/v27\.busy/.test(RS));assert(/saving \? 'busy'/.test(RW))});
t('request 结果未明状态条',()=>{assert(/class="ubar" wx:if="\{\{unk\}\}"/.test(RW));assert(/unk: !!\(err && err\.unknown\)/.test(RJ))});
t('request 封存件不出货品块标题',()=>{assert(/items-head" wx:if="\{\{!sealedOnly\}\}"/.test(RW))});
t('plan planbar 落在 .v2 根内（oksign 后不再提前闭合根）',()=>{const x=PW.replace(/<!--[\s\S]*?-->/g,'');assert(/<oksign id="ok" \/>\s*<view class="planbar/.test(x))});
t('plan 无琥珀聚焦光环',()=>{assert(!/E7CFA0/i.test(PS))});
t('plan 入口帧标题与结果未明条',()=>{assert(/本次提货/.test(PW));assert(/class="ubar" wx:if="\{\{unk\}\}"/.test(PW));assert(/unk: !!\(err && err\.unknown\)/.test(PJ));assert(/\.v2\.busy/.test(PS))});
t('register 改单位表只留单位行，未选提示为红字行',()=>{assert(/wx:if="\{\{!orgMode\}\}"/.test(GW));assert(/class="ferr orgmsg"/.test(GW));assert(!/rnote out" wx:if="\{\{orgMode && !orgUnit/.test(GW));assert(/\.ferr\.orgmsg/.test(GS))});
