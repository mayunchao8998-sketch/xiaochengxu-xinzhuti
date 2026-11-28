'use strict';
// -*- coding: utf-8 -*-
// 问1004-101 d7365/d7366 共用（不单独跑）：读文件钩子里给 notify／sendApproveNotice 加记录点（只在内存里改源码文本，不落盘），
// 记下每次调用的发生行号（取调用栈上 notify 的上一层）、收件人 openid、发送参数；真调不拦截，下游仍走桩。
const fs = require('fs'), path = require('path');
const C = require('./d7351_q1004_39_common');
const API = 'cloudfunctions/api/index.js', F0 = path.join(__dirname, '..', API);
const REC = [];
global.__REC = (kind, b, to, info, stack) => {
  const fr = String(stack || '').split('\n').slice(2).map(x => /index\.js:(\d+):/.exec(x)).filter(Boolean)[0];
  REC.push({ kind, line: fr ? +fr[1] : 0, b: b || {}, to: (to || []).map(x => String(x && x.openid)), info: info || {} });
};
function installRec() {
  const rfs = fs.readFileSync;
  const prev = fs.readFileSync;
  fs.readFileSync = function (f) {
    const r = prev.apply(this, arguments);
    if (f === F0 && typeof r === 'string' && r.indexOf('global.__REC') < 0) {
      const a = 'async function notify(b, signers, info) {', b = 'async function sendApproveNotice(signers, info) {';
      if (r.indexOf(a) < 0 || r.indexOf(b) < 0) { console.log('记录点锚点没找到'); process.exit(3); }
      return r.replace(a, a + ' global.__REC("notify", b, signers, info, new Error().stack);').replace(b, b + ' global.__REC("sab", null, signers, info, new Error().stack);');
    }
    return r;
  };
}
// 各账的在册人：领导／库管／业务／物采（后缀 b 自营、j 集采、h 本部），杨晓锋 yx＝三账分看，公司领导 gl＝三账看
const J = C.J, H = C.H;
const LEAD = { '': ['o-bb', 'o-yx', 'o-gl', 'o-e0'], [J]: ['o-bj', 'o-gl'], [H]: ['o-bh', 'o-gl', 'o-yx'] };
const KEEP = { '': ['o-kb'], [J]: ['o-kj'], [H]: ['o-kb', 'o-kh'] };
const SALE = { '': ['o-sb'], [J]: ['o-sj'], [H]: ['o-sh'] }, PURC = { '': ['o-pb'], [J]: ['o-pj'], [H]: ['o-ph'] };
const SEES = { 'o-bb': ['自营'], 'o-e0': ['自营'], 'o-pb': ['自营'], 'o-sb': ['自营'], 'o-kb': ['自营', '本部'], 'o-gl': ['自营', '集采', '本部'], 'o-yx': ['自营', '集采', '本部'], 'o-bj': ['集采'], 'o-kj': ['集采'], 'o-sj': ['集采'], 'o-pj': ['集采'], 'o-bh': ['本部'], 'o-kh': ['本部'], 'o-sh': ['本部'], 'o-ph': ['本部'], 'o-a': ['自营', '集采', '本部'] };
module.exports = Object.assign({}, C, { REC, installRec, LEAD, KEEP, SALE, PURC, SEES, API });
