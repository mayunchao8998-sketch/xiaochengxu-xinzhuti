// -*- coding: utf-8 -*-
// 问1085-11：三家岗位卷专用种子。在 seed_main200（山晋＝贸易分公司自营／集采分公司／物资贸易总部 三本账）上，再补三家各一位领导；
// 贸易分公司领导 o-mjL（orgUnit 贸易分公司）、集采领导 o-jcL、本部领导 o-bbL（lab 层叠加，不碰云函数、不碰闻喜库）。电商、天津等已撤单位一概不出现。
'use strict';
const SD = require('./seed_main200.js');
function apply(S) {
  SD.apply(S);
  S.users = S.users.concat([
    { _id: 'bL_mj', _openid: 'o-mjL', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'bL_jicai', _openid: 'o-jcL', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'bL_benbu', _openid: 'o-bbL', name: '本部领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }]);
}
module.exports = { apply, DATA: SD.DATA };
