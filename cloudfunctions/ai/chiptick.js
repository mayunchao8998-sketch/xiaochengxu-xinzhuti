// -*- coding: utf-8 -*-
// 问629⑤ 追问胶囊点击留痕：只记次数，不记内容。
//  - 前端点了回答下面的追问胶囊，发一次 chipTick；服务端只按胶囊种类（深一层／换对象／去办）记一行 {day, k}，
//    不存问句、不存胶囊文字、不存是谁点的、不存岗位。种类由程序判，不信客户端自报。
//  - 用户这边什么都看不到；次数只在「AI 使用统计」页给运维看（aiStats 只给 admin）。
'use strict';

const COLL = 'ai_chip';
const KINDS = ['deep', 'swap', 'go'];
const ALLOW = { chipTick: ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'] };
const NO_QUOTA = ['chipTick'];
const COLLS = [COLL];

// 去办＝去某一页；换对象＝换一个规格（「Φ25×12000呢」）或换一张单（「XX-001 到哪一步」）；其余问句类都算深一层
function kindOf(t, isGo) {
  if (isGo === true) return 'go';
  const s = String(t || '');
  if (/^Φ\d+×\d+呢$/.test(s) || /^[A-Za-z]{2,}-[A-Za-z0-9-]{3,} 到哪一步$/.test(s)) return 'swap';
  return 'deep';
}

function handlers(deps) {
  const { aiColl, done, today } = deps;
  return {
    chipTick: async (me, e) => {
      const k = kindOf(e && e.t, !!(e && e.go === true));
      try { await aiColl(COLL).add({ data: { day: today(), k, at: new Date() } }); } catch (err) { /* 记不上不影响用户 */ }
      return done({});
    }
  };
}

// 给 aiStats：from 起的各种类次数；只给运维
function tally(rows, from) {
  const o = { deep: 0, swap: 0, go: 0 };
  (rows || []).forEach(r => { if (r && KINDS.indexOf(r.k) >= 0 && String(r.day || '') >= from) o[r.k]++; });
  return o;
}

module.exports = { COLL, KINDS, ALLOW, NO_QUOTA, COLLS, kindOf, handlers, tally };
