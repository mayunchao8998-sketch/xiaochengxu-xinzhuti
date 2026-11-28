// -*- coding: utf-8 -*-
// 问1093-10 出图：待审批页「在册人员」收起／展开，375／320。用法：node lab/render_q1093_10.js <输出目录>（只读，一批一个 Chrome）
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const fix = require('./d2860_fix.js');
const { fit } = require('./_rpxfit.js');
const { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2] || '/tmp/q1093_10'); fs.mkdirSync(out, { recursive: true });
const act = (n, who, role) => ({ _id: 'a' + n, who, role: 'boss', roleName: role, approveText: '马芸超 批准入册　2026-10-10 10:43', editable: true, canDel: true, canHand: true });
(async () => {
  const b = await launch();
  for (const w of [750, 640]) for (const open of [false, true]) {
    const data = JSON.parse(JSON.stringify(fix('approve/index', false)));
    Object.assign(data, { boss: true, admin: true, tab: 'todo', actsOpen: open, actives: [act(1, '天津分公司 · 张晋', '领导'), act(2, '贸易分公司 · 姚旭升', '业务经理'), act(3, '公司领导 · 张浩宇', '领导')] });
    let h = fit(pageHtml('pages/approve/index', data, true), w).replace('width:750px', 'width:' + w + 'px');
    const hp = path.join(out, '改后__待审批-' + (open ? '展开' : '收起') + '-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 1500); await pg.load(hp, 900); await pg.eval("(()=>{const e=document.querySelector('.actsh');if(e)window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-120);return !!e})()"); await new Promise(r => setTimeout(r, 250)); await pg.shot(hp.replace('.html', '.png')); await pg.close();
  }
  await b.close();
})();
