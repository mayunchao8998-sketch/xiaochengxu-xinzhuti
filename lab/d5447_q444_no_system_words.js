// -*- coding: utf-8 -*-
// d5447 问444／问421：智能体里只说小程序里的内容——系统层的事（系统故障、云函数、超时、模型、AI 运行状态、失败任务）不进界面、列表、推送
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const code = s => s.split('\n').filter(l => !/^\s*(\/\/|\*|<!--)/.test(l)).map(l => l.replace(/\/\/.*$/, '')).join('\n');   // 去注释行再查，只看会显示的字面

// ① 后台：系统故障任务不进列表计数、不推送
const inbox = R('cloudfunctions/aitrade/inbox.js'), notify = R('cloudfunctions/aitrade/notify.js');
ok(/NOT_SYS\s*=\s*\{[^}]*taskKind:\s*_\.neq\('diagnose'\)[^}]*type:\s*_\.neq\('SYSTEM_FAILURE'\)/.test(inbox) && /_\.and\(\[tabWhere0\(/.test(inbox), '① 列表和计数共用的 where 排除 diagnose／SYSTEM_FAILURE');
ok(/k\.taskKind === 'diagnose' \|\| k\.type === 'SYSTEM_FAILURE'\) continue/.test(notify), '① 推送入队跳过系统故障');
// ② 页签名
const tabs = R('miniprogram/utils/aiTradeTabs.js');
ok(/admin: \[\{ label: '待处理'[^\]]*'跟进中'[^\]]*'已结束'/.test(tabs) && !/失败待处理|恢复中|已恢复/.test(tabs), '② 运维页签 待处理／跟进中／已结束');
// ③ 界面字面无系统层词
const BAN = /系统故障|云函数|连续超时|混元服务|限流|AI 运行状态|失败任务|模型(?!选择)|aitrade 超时/;
['miniprogram/utils/aiTradeTabs.js', 'miniprogram/pages/aitrade/list.js', 'miniprogram/pages/aitrade/list.wxml', 'miniprogram/pages/aitrade/detail.wxml', 'miniprogram/pages/aiask/aitoday.js', 'miniprogram/pages/aiask/x088_cd.js']
  .forEach(f => { const m = code(R(f)).match(BAN); ok(!m, '③ ' + f + ' 无系统层词' + (m ? '（命中：' + m[0] + '）' : '')); });
// ④ 云端回答里的识别失败提示、限流提示不说模型
const ai = code(R('cloudfunctions/ai/index.js'));
ok(!/'[^']*模型输出被截断|'模型没按格式返回|fail\('混元服务限流'/.test(ai), '④ 云端回答不说「模型输出」「混元服务限流」');
console.log(bad ? '红 ' + bad : 'd5447 全绿');
process.exit(bad ? 1 : 0);
