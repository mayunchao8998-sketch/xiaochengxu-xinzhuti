// 问001 K09/K10：青瓷 token 落在 app.wxss（主 p／选中 s／雾 f／次 c 四档，.lite 实色降级），照 K 预览 kover.js 原值。
const K = require('./_kcheck.js'); const { textSpec } = K;
const A = 'app.wxss';
const specs = [
  textSpec(A, /page\{--kgp:linear-gradient\(158deg,rgba\(92,170,172,\.34\) 0%,rgba\(66,146,150,\.17\) 52%,rgba\(255,255,255,\.40\) 100%\)/, '主档渐变 kgp 照 kover'),
  textSpec(A, /--kgs:linear-gradient\(158deg,rgba\(92,170,172,\.26\) 0%,rgba\(66,146,150,\.12\) 52%,rgba\(255,255,255,\.42\) 100%\)/, '选中档渐变 kgs'),
  textSpec(A, /--kgf:linear-gradient\(158deg,rgba\(92,170,172,\.22\) 0%,rgba\(66,146,150,\.11\) 52%,rgba\(255,255,255,\.48\) 100%\)/, '雾档渐变 kgf'),
  textSpec(A, /--kgc:linear-gradient\(180deg,rgba\(252,252,250,\.72\),rgba\(244,246,246,\.46\)\)/, '次档白玻璃 kgc'),
  textSpec(A, /--kink:#1F5A5C;--kink2:#3E5A4A/, '墨色字 #1F5A5C／#3E5A4A'),
  textSpec(A, /--kbp:var\(--ksn\),var\(--khp\),var\(--krh\),var\(--kgp\);--kbs:var\(--ksn\),var\(--khp\),var\(--krh\),var\(--kgs\);--kbf:var\(--ksn\),var\(--khp\),var\(--krh\),var\(--kgf\);--kbc:var\(--ksn\),var\(--khw\),var\(--krh\),var\(--kgc\)/, '四档底＝高光层＋径向高光＋渐变'),
  textSpec(A, /--kmask:linear-gradient\(180deg,transparent 0,rgba\(0,0,0,1\) 30%,rgba\(0,0,0,1\) 70%,transparent 100%\);--kbd:blur\(14px\) saturate\(1\.2\)/, '亮边渐隐 mask 与 blur(14px) saturate(1.2)'),
  textSpec(A, /\.lite\{--ksn:none;--kbp:#CDE5E4;--kbs:#E1F0EF;--kbf:#EAF2F2;--kbc:#F7F9F9;[^}]*--kbd:none;\}/, '.lite 降级：四档实色、无模糊'),
];
K.main('d2580', specs);
