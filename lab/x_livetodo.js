// x_livetodo · 线上数据快照（只读拷贝）上跑真 qTodo，看每个人打开「我的」会看到什么
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const snap = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const fix = v => Array.isArray(v) ? v.map(fix) : (v && typeof v === 'object') ? (Object.keys(v).length === 1 && v.$date !== undefined ? new Date(v.$date) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]))) : v;
Object.keys(snap).forEach(k => { S[k] = fix(snap[k]); });
(async () => {
  for (const u of S.users.filter(u => u.status === 'active')) {
    const oid = u._openid || u.uid;
    if (!oid) { console.log('\n■ ' + u.role + ' ' + u.name + '：没有新小程序身份（还没登录过），跳过'); continue; }
    as(oid);
    const r = await api.main({ action: 'qTodo' });
    if (!r.ok) { console.log('\n■ ' + u.role + ' ' + u.name + '：' + r.msg); continue; }
    const d = r.data || {};
    console.log('\n■ ' + u.role + ' ' + u.name + '　我的 ' + (d.mine || []).length + ' 类');
    (d.mine || []).forEach(x => console.log('   · ' + x.label + ' ×' + (x.n || x.count || (x.items || []).length) + '　' + ((x.items || []).slice(0, 6).map(i => i.code || i.schemeCode || i.title || '').join(' '))));
    if ((d.others || []).length) console.log('   别人的：' + d.others.map(x => (x.whoName || x.who) + '·' + x.label + '×' + (x.n || x.count || (x.items || []).length)).join('；'));
  }
})();
