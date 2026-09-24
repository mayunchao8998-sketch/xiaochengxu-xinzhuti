// 现状：岗位 + 额度文字 + 已用情况（两行）
const NOW = [
  { role:'boss', name:'领导', limit:true, limitText:'不限', usedText:'' },
  { role:'keeper', name:'库管', limit:true, limitText:'不限', usedText:'' },
  { role:'purchase', name:'物采', limit:true, limitText:'每天 50 次', usedText:'今天已用 12 次' },
  { role:'sales', name:'业务经理', limit:true, limitText:'每天 50 次', usedText:'今天已用 41 次', warn:true },
  { role:'guest', name:'客户', limit:true, limitText:'每天 10 次', usedText:'今天已用 10 次', full:true },
  { role:'admin', name:'运维', limit:false, limitText:'不限', usedText:'' },
];
// 变大后：次数 + token + 已用比例，没有「不限」档
const NEW = [
  { role:'boss', name:'领导', limit:true, limitText:'200 次 · 40 万 token', usedText:'今天已用 23 次 · 4.1 万 token（12%）' },
  { role:'keeper', name:'库管', limit:true, limitText:'200 次 · 40 万 token', usedText:'今天已用 8 次 · 1.2 万 token（4%）' },
  { role:'purchase', name:'物采', limit:true, limitText:'80 次 · 16 万 token', usedText:'今天已用 12 次 · 2.8 万 token（18%）' },
  { role:'sales', name:'业务经理', limit:true, limitText:'80 次 · 16 万 token', usedText:'今天已用 66 次 · 13.9 万 token（87%）', warn:true },
  { role:'guest', name:'客户', limit:true, limitText:'10 次 · 2 万 token', usedText:'今天已用 10 次 · 1.7 万 token（100%）', full:true },
  { role:'admin', name:'运维', limit:true, limitText:'500 次 · 100 万 token', usedText:'今天已用 3 次 · 0.4 万 token（0%）' },
  { role:'wenxi', name:'闻喜库', limit:true, limitText:'—', usedText:'不用 AI' },
];
const base = r => ({ nav:'AI 使用统计', data:{ gx:0, gy:0, loading:false, admin:true, roles:r,
  kpi:[{k:'今日调用',v:'112'},{k:'成功率',v:'98%'}], rows:[], metrics:[], cfg:null } });
module.exports = {
  title:'aistats 岗位额度卡：信息量变大后装不装得下',
  intro:'<div class="x-intro"><h1>岗位额度卡</h1><p>用户要收紧额度：没有「不限」档、要能看 token。信息量从「岗位 × 次数」变成「岗位 × 次数 + token + 已用比例」，岗位也从 6 个变 7 个。</p></div>',
  rows: [['aistats','运维视角（可改）','x',[['aistats#now','现在：6 岗位 · 次数'],['aistats#new','变大后：7 岗位 · 次数+token+比例']]]],
  x: { todo:0, 'aistats#now': base(NOW), 'aistats#new': base(NEW) },
};
