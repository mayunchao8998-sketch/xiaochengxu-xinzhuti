// 2026-10-04 R11-R5-d54（任务书 R5）：快照匿名化，白名单制。只读源目录，只写目标目录，不连云库。
// 用法：
//   node tools/anonymize.js <源目录> <目标目录> --salt-file <盐文件，- 为标准输入> [--force]（也可用环境变量 ANON_SALT）
//   盐用 openssl rand -base64 48 生成（至少 32 个字符、不同字符至少 8 个，低于此一律拒绝）；盐不进仓库、不进文档、不进聊天，--salt-file - 从标准输入读则不落盘。
// 思路：不再猜「哪些字段是隐私」，改成「只有白名单里的才原样留，其余字符串一律哈希」。
//   同盐同输入 → 同占位（跨文件、跨次一致），所以同一个客户在 orders、plans 里仍是同一个占位。
// 白名单（原样保留；每类都要过「形状护栏」：值若长得像手机号、车牌、openid，也哈希）：
//   · 非字符串（数字、布尔、null）：吨数、金额、单价、件数，不识别任何人；parallel_compare 全靠它们。
//     例外：键名属手机号 / 车牌 / openid 一类时，数字型的值（如 mobile:13000000000，虚构示例，号段不存在）也换。
//   · 日期时间字段（date、*Date、*At、createTime、*Time 等），且值是严格的 YYYY-MM-DD[ T时:分[:秒[.毫秒]]][Z]（月日范围也校验）：
//     对照按业务日分区间、取价要生效日；形状不严的（如身份证号、座机号落在日期字段里）一律哈希。
//   · 规格字段（spec、specKey、diameter）：值要过 specKey 归一后只含数字、Φ、×、大写字母、点、横线、括号（至少一个数字）的形状；规格分组、取价必需，只是钢材尺寸。
//   · 品名（label、category、items 元素的直接子键 name）共用一张「品类词白名单」：固定品类词（螺纹钢、盘螺、线材、圆钢、高线、盘条、钢筋，取价按品类配对要用），
//     或「品类词前缀 + 规格形」（盘螺Φ6、高线Φ8，去掉前缀和尾部 米 / m / mm 后过规格形；整串原样留，取价要靠它）；其余（含中文人名、单位名）一律哈希。
//     items 只认直接子键 name；更深（items[].supplier.name、items[].sub[].name）按人名哈希。
//   · 枚举状态（mode、status、*Status、role、type、kind）：只认一份固定字典 STATUS_DICT（代码里实际用到的取值：in/out/direct、settled 等），不在字典里的哈希。
//   · 单位名（orgUnit、unitName）：值必须在 cloudfunctions/api/orgunits.js 的 ORG_UNITS 单位名单里才留（公司内部组织名，不是个人）；不在名单的哈希。
//   · 结构编号（_id、code、correctsCode、orderId、planId）：订正要靠 correctsCode 对到原单号；形状限 [A-Za-z0-9_-]{1,40}，长得像 openid、手机号、身份证号（15 或 18 位）的不留。
//   · 键名：已知字段表（cloudfunctions/api/fieldreg.js 登记的字段 + 对照、取价用到的字段）里的 ASCII 键名原样留；不在表里的 ASCII 键名连同它下面的字符串值一律哈希（键名换成 k-<16 位十六进制>）。
//   以上之外的字符串（客户名、人名、备注、电话、车牌、地址、openid、发货单号……）一律哈希，占位形如「客户-<16 位十六进制>」。
// 一个串只要在任何位置按敏感类（客户、人、电话、车牌、openid，或长得像它们）哈希过一次，在所有位置（包括白名单字段）都哈希；做法是先扫一遍收集、再正式替换。
// 比对前一律先 NFKC 归一（全角数字字母、全角横线变半角），汉字数字（一三八…、壹贰叁…、幺）先换成阿拉伯数字；手机号：任意非字母非汉字的字符都当分隔符（逗号、星号、‧ 等），
//   不含字母汉字的串再去掉所有非数字字符后看有没有 (86)?1[3-9]+9位数字；严格日期时间串不做手机号判断。
// 文件名只放白名单集合名（orders、prices、plans 等），其余换成 file-<哈希>.json。输出文件权限一律 600，目录 700。
// 注意：匿名快照里金额、吨数、单价、日期原样保留，仍是真实商业数据，不得外发、不得贴进聊天或文档。
// 子树继承：父字段键名属客户 / 人 / 电话 / 车牌 / openid 一类时，它下面所有字符串（含白名单字段）都按该类哈希。
// 键名：只认常规英文键名和一份已知中文键名；长得像手机号、车牌、openid、人名客户名当键的，明确拒绝（退出码 1，只说是哪一类、哪个文件，不回显键）。
// 报错只给文件名的哈希（file-<16 位十六进制>）和字符位置，不带出原文片段，也不带真实文件名。输出文件名含原串或非常规字符时也换成「file-<哈希>.json」。
// 输出路径：目标目录先 realpath 再与源目录比（符号链接绕不过）；已存在的目标目录收紧到 700；写文件拒符号链接与硬链接数 > 1。
// --force：目标目录非空时，只在其中有本工具上次留下的清单（.anonymize-manifest.json）才清掉清单里的产物再写；否则拒绝。
// 哈希取 16 个十六进制字符；占位撞车（不同原串同占位）退出码 2。
// 独立自检（与上面的替换规则分开写）：把输出用宽松规则再扫一遍——手机号（夹空格、横线、点号、数字型）、车牌（夹 · 和空格、新能源）、
//   openid 子串、客户/人/电话/车牌/openid 类键下的值不是占位、白名单以外的字符串不是占位格式、白名单字段里出现已按敏感类哈希过的同一个串——命中就退出码 2，不写任何文件。
// 退出码：0 成功；1 用法或文件错；2 自检没过或占位撞车。
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SAFE = require('./_safeio.js');
const ORG = require('../cloudfunctions/api/orgunits.js');
const SPECKEY = require('../cloudfunctions/api/speckey.js').specKey;

const PROV = '京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼';
// 宽松识别（护栏和自检共用）。所有判断前先 NFKC。
const SEP = '[^0-9A-Za-z\\u3400-\\u9fff]*';   // 分隔符：任何非数字、非字母、非汉字的字符
const RE_PHONE_SEP = new RegExp('(?<!\\d)(?:\\+?86' + SEP + ')?1' + SEP + '[3-9](?:' + SEP + '\\d){9}(?!\\d)');
const RE_PHONE_DIG = /(?:86)?1[3-9]\d{9}/;
const RE_PLATE_L = new RegExp('[' + PROV + '][\\s·.\\-]*[A-Za-z][\\s·.\\-]*[A-Za-z0-9](?:[\\s·.\\-]*[A-Za-z0-9]){4,5}');
const RE_OPENID_L = /o[A-Za-z0-9_-]{19,}/;
const RE_PLACE = /^(客户|人|openid|手机|车牌|文本)-[0-9a-f]{16}$/;
const CN_DIG = { '零': 0, '〇': 0, '○': 0, '一': 1, '幺': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '壹': 1, '贰': 2, '叁': 3, '肆': 4, '伍': 5, '陆': 6, '柒': 7, '捌': 8, '玖': 9 };
const cn2d = s => s.replace(/[零〇○一幺二三四五六七八九壹贰叁肆伍陆柒捌玖]/g, c => CN_DIG[c]);
const nf = s => String(s).normalize('NFKC');
const DATE_STRICT = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const MONTH_STRICT = /^(19|20)\d{2}-(0[1-9]|1[0-2])$/;
const isStrictDate = n => DATE_STRICT.test(n) || MONTH_STRICT.test(n);
function hasPhone(s) {
  const n = nf(s);
  if (isStrictDate(n)) return false;
  const m = cn2d(n);
  if (RE_PHONE_SEP.test(m)) return true;
  if (!/[A-Za-z㐀-鿿]/.test(m) && RE_PHONE_DIG.test(m.replace(/\D/g, ''))) return true;   // 无字母汉字：去掉所有非数字再看
  return false;
}
// 身份证号形：15 位、18 位（末位可为 X）连续数字；不含字母汉字的串先去掉分隔符
function hasIdNo(s) {
  const n = nf(s);
  if (isStrictDate(n)) return false;
  const t = /[A-Za-z㐀-鿿]/.test(n) ? n : n.replace(/[\s\-._/\\]/g, '');
  return /(?<!\d)(?:\d{17}[\dXx]|\d{15})(?!\d)/.test(cn2d(t));
}
const looksSensitive = s => { const n = nf(s); return hasPhone(n) || hasIdNo(n) || RE_PLATE_L.test(n) || RE_OPENID_L.test(n); };
const isPlace = v => typeof v === 'string' && RE_PLACE.test(v);

// 键名 → 类型（子树继承用；顺序有意义）
function kindOfKey(k) {
  if (/openid/i.test(k)) return 'openid';
  if (/phone|mobile|^tel|telephone|电话|手机/i.test(k)) return 'phone';
  if (/plate|carno|车牌/i.test(k)) return 'plate';
  if (/^(customerName|party|company|customer)$|客户/.test(k)) return 'cust';
  if (/^(salesManager|operator|name|realName|userName|contact|contactor|contactName|contactorName|driver|driverName|owner|creator)$|.label$|.manager$|^operator|联系人|姓名/i.test(k)) return 'person';
  return '';
}
const PREFIX = { cust: '客户', person: '人', openid: 'openid', phone: '手机', plate: '车牌', text: '文本', key: 'k' };
const SENSITIVE = { cust: 1, person: 1, openid: 1, phone: 1, plate: 1 };

// 白名单规则：[键名正则, 值护栏]
// 状态固定字典：代码（cloudfunctions/api 里 mode / status / role / type / kind / *Status 的比较与赋值）实际用到的取值
const STATUS_DICT = ('in out direct admin guest boss sales keeper purchase wenxi pending settled active open approved completed agreed exception keeper_confirm applying review custstock ' +
  'customer_submitted rejected proposed void done wenxi_pending request order closed canceled cancel reverse repairRev repair reclass opening refund plan locked invoiced revoke apply voiding fix ' +
  'pending_approval pay ok unvoid unsettle profile lastWeek edit draft correct withdraw settle planChange org leave kconfirm fund diffCase confirm week month unseal uncorrect sealed retaken ' +
  'removed purchase_check pause none ended unknown retired system offset resolved paid keeper_export refix skip switch use verify voucher manual').split(' ');
const STATUS = s => STATUS_DICT.indexOf(s) >= 0;
const PFX_CAT = /^(螺纹钢|盘螺|高线|线材|圆钢|盘条|钢筋)/;
const GRADE = '(?:HRBF?|HPB|CRB|Q)\\d{2,4}[A-Z]{0,2}';
const SPEC_CORE = new RegExp('^(?:' + GRADE + '-?)?Φ?\\d{1,3}(?:\\.\\d{1,2})?(?:×\\d{1,6}(?:\\.\\d{1,2})?)?(?:[-(]?' + GRADE + '\\)?)?$');
// 规格形：先去品类词前缀和尾部 米 / m / mm，余下按 specKey 归一后过规格模式（只含数字、Φ、×、牌号，如 Φ12×9000、HRB400E Φ12）
const SPEC_SHAPE = s => {
  if (typeof s !== 'string' || looksSensitive(s)) return false;
  let t = nf(s).replace(PFX_CAT, '').replace(/(mm|米|m)$/i, '');
  const k = SPECKEY(t);
  return typeof k === 'string' && k.length > 0 && k.length <= 40 && /\d/.test(k) && SPEC_CORE.test(k);
};
const CATEGORIES = ['螺纹钢', '盘螺', '线材', '圆钢', '高线', '盘条', '钢筋'];
// 品名白名单：label、category、items 元素的直接子键 name 共用
const NAME_OK = s => CATEGORIES.indexOf(s) >= 0 || SPEC_SHAPE(s);
const ID_OK = s => /^[A-Za-z0-9_-]{1,40}$/.test(s) && !looksSensitive(s);
const KEEP = [
  [/^(date|time|createTime|updateTime|createdAt|updatedAt|ts|day|month|period)$|(Date|Time|At)$/, s => isStrictDate(s)],
  [/^(spec|specKey|diameter)$/, SPEC_SHAPE],
  [/^(label|category)$/, NAME_OK],
  [/^(mode|status|role|type|kind)$|Status$/, s => STATUS(s) && !looksSensitive(s)],
  [/^(orgUnit|unitName)$/, s => ORG.ORG_UNITS.indexOf(s) >= 0],
  [/^(_id|code|correctsCode|orderId|planId)$/, ID_OK]
];
// 这个字符串在 key 下、不在敏感子树里，能不能原样留（itemName：它是 items 元素的直接子键 name）
function keepable(key, v, itemName) {
  if (itemName) return NAME_OK(v);
  for (const [re, guard] of KEEP) if (re.test(key)) return guard(v);
  return false;
}

// 已知字段表：fieldreg.js 登记的全部字段 + 对照、取价、导出用到的字段。表外的 ASCII 键名一律哈希
const KNOWN_KEYS = (function () {
  const set = new Set();
  const REG = require('../cloudfunctions/api/fieldreg.js').REG;
  Object.keys(REG).forEach(k => { if (REG[k] && typeof REG[k] === 'object') Object.keys(REG[k]).forEach(f => set.add(f)); });
  ('_id _other _returned _openid asOf category code correctsCode cost costAmount costAmt costFen costPrice costStatus createTime date diameter direct id items kind label lot coil mill mode name net orgUnit price ' +
    'sale saleAmount settled spec specKey spread status unitName voided weight pieces end start est key list time updateTime createdAt updatedAt ts day month period').split(' ').forEach(f => set.add(f));
  return set;
})();
const RE_ASCII_KEY = /^[A-Za-z_$][\w$]*$/;
const RE_KEY_PH = /^k-[0-9a-f]{16}$/;

const CN_KEYS = ['电话', '手机', '手机号', '联系人', '联系电话', '姓名', '客户', '客户名', '车牌', '车牌号', '备注', '规格', '日期', '单位', '吨数', '金额'];
function badKey(k0) {
  const k = nf(k0);
  if (/^[A-Za-z_$][\w$]{0,40}$/.test(k)) return looksSensitive(k) ? 'openid 或车牌形的键名' : '';
  if (/^\d{6,}$/.test(k.replace(/[\s\-._/\\()]/g, ''))) return '手机号形的键名';
  if (CN_KEYS.indexOf(k0) >= 0) return '';
  if (looksSensitive(k)) return '手机号 / 车牌 / openid 形的键名';
  return '非常规键名（含中文以外字符、过长，或疑似拿人名客户名当键）';
}

function parseErr(f, e) { const m = /position (\d+)/.exec(e && e.message || ''); return f + ' 读不了，字符位置 ' + (m ? m[1] : '未知'); }

// 盐：至少 32 个字符，不同字符至少 8 个（用 openssl rand -base64 48 生成）
function checkSalt(salt) {
  const s = String(salt || '');
  if (s.length < 32) throw Object.assign(new Error('盐至少 32 个字符（用 openssl rand -base64 48 生成）'), { exit: 1 });
  if (new Set(Array.from(s)).size < 8) throw Object.assign(new Error('盐太单一：不同字符至少 8 个'), { exit: 1 });
}

// 白名单集合名（文件名只放这些，其余换成 file-<哈希>.json）
const FILE_WHITELIST = ['orders', 'prices', 'plans', 'users', 'customers', 'stock', 'inbound', 'outbound', 'records', 'logs', 'counters', 'binder_marks', 'ships', 'units'];

function makeAnon(salt, hashFn) {
  const hash = hashFn || ((kind, raw) => crypto.createHmac('sha256', salt).update(kind + '\u0000' + raw).digest('hex').slice(0, 16));
  const owner = new Map();   // 占位 → 原串（撞车检测）
  const A = { raws: new Set(), all: new Set(), collision: false };   // raws：按敏感类哈希过的原串；all：所有被哈希的原串
  A.fileTag = f => 'file-' + crypto.createHmac('sha256', salt).update('file\u0000' + f).digest('hex').slice(0, 16);
  A.mk = (kind, raw, sens) => {
    raw = String(raw); const ph = PREFIX[kind] + '-' + hash(kind, raw);
    const o = owner.get(ph); if (o !== undefined && o !== raw) A.collision = true; owner.set(ph, raw);
    if (kind !== 'key' && raw.length >= 2) { A.all.add(raw); if (SENSITIVE[kind] || sens) A.raws.add(raw); }
    return ph;
  };
  return A;
}

function convAll(files, A, sens) {
  const keptSet = new Set();
  const sensList = Array.from(sens).filter(r => r.length >= 3), subCache = new Map();
  const hitsSens = v => { let c = subCache.get(v); if (c === undefined) { c = sens.has(v) || sensList.some(r => v.indexOf(r) >= 0); subCache.set(v, c); } return c; };   // 整串相等，或串里含已按敏感类哈希过的原串（客户名 + 螺纹）
  // itemsEl：本对象是 items 数组的直接元素；itemName：本值就是这种对象的直接子键 name（品名，不往下传）
  const conv = (v, key, kind, itemsEl, itemName) => {
    if (typeof v === 'string') {
      const k = itemName ? '' : (kind || kindOfKey(key));
      if (SENSITIVE[k]) return A.mk(k, v);
      if (!kind && !hitsSens(v) && keepable(key, v, itemName)) { keptSet.add(v); return v; }
      return A.mk('text', v, looksSensitive(v));
    }
    if (typeof v === 'number') {
      const k = kind || kindOfKey(key);
      if (k === 'phone' || k === 'plate' || k === 'openid') return A.mk(k, v);
      if (Number.isInteger(v) && /^(86)?1[3-9]\d{9}$/.test(String(v))) return A.mk('phone', v);   // 任何键下的手机号形整数（含 86 前缀）
      if (Number.isInteger(v) && /^(\d{17}[\dXx]|\d{15})$/.test(String(v))) return A.mk('text', v, true);   // 身份证号形整数
      return v;
    }
    if (Array.isArray(v)) return v.map(x => conv(x, key, kind, key === 'items' && !!x && typeof x === 'object' && !Array.isArray(x), false));
    if (v && typeof v === 'object') {
      const o = {};
      Object.keys(v).forEach(k => {
        const bad = badKey(k); if (bad) throw Object.assign(new Error(bad), { exit: 1, keyProblem: true });
        const nameOK = !!itemsEl && k === 'name';
        const sub = kind || (!nameOK && SENSITIVE[kindOfKey(k)] ? kindOfKey(k) : '');
        const known = KNOWN_KEYS.has(k) || !RE_ASCII_KEY.test(k);   // 中文键名只有已知那份（badKey 已限定），不改名
        // 表外的 ASCII 键名：键名哈希，值里的字符串一律哈希（不再按键名放行）
        o[known ? k : A.mk('key', k)] = conv(v[k], known ? k : '', sub, false, nameOK && known);
      });
      return o;
    }
    return v;
  };
  const out = {};
  Object.keys(files).forEach(f => {
    try { out[f] = conv(files[f], '', '', false); }
    catch (e) { if (e.keyProblem) e.message = A.fileTag(f) + '：' + e.message; throw e; }
  });
  return { out, kept: keptSet };
}

function anonymize(files, salt, opt) {
  checkSalt(salt);
  const hashFn = opt && opt.hash;
  const A1 = makeAnon(String(salt), hashFn);
  convAll(files, A1, new Set());                       // 第一遍：只收集「按敏感类哈希过的串」
  const A = makeAnon(String(salt), hashFn);
  const { out, kept } = convAll(files, A, A1.raws);    // 第二遍：这些串在任何位置（含白名单字段）都哈希
  const nameMap = {};
  Object.keys(files).forEach(f => {
    const m = /^([A-Za-z0-9_]{1,40})\.json$/.exec(f);
    nameMap[f] = (m && FILE_WHITELIST.indexOf(m[1]) >= 0) ? f : A.fileTag(f) + '.json';
  });
  return { out, nameMap, replaced: A.all.size, collision: A.collision, findings: selfCheck(out, A1.raws, kept) };
}

// 独立自检：返回命中的类别清单（空 = 通过）。
// raws 给了：按敏感类哈希过的原串，不许在输出里原样出现（kept 与 raws 有交集也是命中）。
function selfCheck(files, raws, kept) {
  const hits = new Set();
  if (raws && kept) { const rl = Array.from(raws).filter(r => r.length >= 3); kept.forEach(v => { if (raws.has(v) || rl.some(r => v.indexOf(r) >= 0)) hits.add('白名单字段留下了已按敏感类哈希过的同一个串（或含有它）'); }); }
  const walk = (v, key, kind, itemsEl, itemName) => {
    if (typeof v === 'string') {
      if (isPlace(v)) return;   // 本工具自己的占位（含 openid- 前缀）不再按形状查
      const n = nf(v);
      if (hasPhone(n)) hits.add('手机号形');
      if (hasIdNo(n)) hits.add('身份证号形');
      if (RE_PLATE_L.test(n)) hits.add('车牌形');
      if (RE_OPENID_L.test(n)) hits.add('openid 子串');
      if (kind) hits.add('敏感键下的值不是占位');
      else if (!keepable(key, v, itemName)) hits.add('白名单以外的字符串不是占位格式');
      if (raws && raws.has(v)) hits.add('原串残留');
    } else if (typeof v === 'number') {
      if (Number.isInteger(v) && /^(86)?1[3-9]\d{9}$/.test(String(v))) hits.add('数字型手机号');
      if (Number.isInteger(v) && /^(\d{17}[\dXx]|\d{15})$/.test(String(v))) hits.add('数字型身份证号');
      if (kind === 'phone' || kind === 'plate' || kind === 'openid') hits.add('敏感键下的值不是占位');
    } else if (Array.isArray(v)) v.forEach(x => walk(x, key, kind, key === 'items' && !!x && typeof x === 'object' && !Array.isArray(x), false));
    else if (v && typeof v === 'object') Object.keys(v).forEach(k => {
      if (looksSensitive(k)) hits.add('键名敏感');
      const known = KNOWN_KEYS.has(k) || !RE_ASCII_KEY.test(k);
      if (!known && !RE_KEY_PH.test(k)) hits.add('键名不在已知字段表、也不是占位');
      const own = kindOfKey(k), nameOK = !!itemsEl && k === 'name' && known;
      walk(v[k], known ? k : '', kind || (SENSITIVE[own] && !nameOK ? own : ''), false, nameOK);
    });
  };
  Object.keys(files).forEach(f => walk(files[f], '', '', false));
  return Array.from(hits);
}

// 给 parallel_compare 用：反向校验。白名单字段以外的字符串，只要不是占位格式就判为没匿名过
function looksRaw(files) {
  const hits = new Set(selfCheck(files, null, null));
  hits.delete('原串残留');
  return Array.from(hits);
}

const MANIFEST = '.anonymize-manifest.json';
function readSalt(opt) {
  if (opt.saltFile) return (opt.saltFile === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(opt.saltFile, 'utf8')).trim();
  return process.env.ANON_SALT || '';
}
function main(argv) {
  const a = argv.slice(2), pos = [], opt = {};
  for (let i = 0; i < a.length; i++) { if (a[i] === '--force') opt.force = true; else if (a[i] === '--salt-file') opt.saltFile = a[++i]; else pos.push(a[i]); }
  if (pos.length !== 2) { console.error('用法：node tools/anonymize.js <源目录> <目标目录> --salt-file <盐文件，- 为标准输入> [--force]（也可用环境变量 ANON_SALT）'); return 1; }
  try {
    const src = SAFE.realOf(pos[0]), dst = SAFE.realOf(pos[1]);   // 整条 realpath，符号链接、大小写绕不过
    if (SAFE.insideDir(dst, src)) throw new Error('目标目录不许在源目录里面');
    const salt = readSalt(opt);
    if (!salt) throw new Error('缺盐：用 --salt-file <文件> 或环境变量 ANON_SALT');
    checkSalt(salt);
    const tag = f => 'file-' + crypto.createHmac('sha256', salt).update('file\u0000' + f).digest('hex').slice(0, 16);
    const names = fs.readdirSync(src).filter(f => /\.json$/i.test(f)).sort();
    if (!names.length) throw new Error('源目录里没有 .json 文件');
    const files = {};
    names.forEach(f => { try { files[f] = JSON.parse(fs.readFileSync(path.join(src, f), 'utf8')); } catch (e) { throw new Error(parseErr(tag(f), e)); } });   // 报错里只出文件名的哈希
    if (fs.existsSync(dst) && fs.readdirSync(dst).length) {
      const mf = path.join(dst, MANIFEST);
      if (!opt.force) throw new Error('目标目录非空，加 --force 才处理');
      if (!fs.existsSync(mf)) throw new Error('目标目录非空且不是本工具上次的产物目录（没有清单），拒绝');
    }
    const r = anonymize(files, salt);
    if (r.collision) { console.error('占位撞车（不同原串同一占位），未写任何文件'); return 2; }
    if (r.findings.length) { console.error('自检没过：' + r.findings.join('、') + '，未写任何文件'); return 2; }
    if (fs.existsSync(dst) && fs.readdirSync(dst).length) {
      const mf = path.join(dst, MANIFEST);
      let old; try { old = JSON.parse(fs.readFileSync(mf, 'utf8')); } catch (e) { throw new Error('清单读不了，拒绝'); }
      (old.files || []).forEach(f => { if (/^[\w.-]+$/.test(f)) { try { fs.unlinkSync(path.join(dst, f)); } catch (e) {} } });
      fs.unlinkSync(mf);
      if (fs.readdirSync(dst).length) throw new Error('清掉上次产物后目录仍非空，拒绝');
    }
    fs.mkdirSync(dst, { recursive: true, mode: 0o700 });
    fs.chmodSync(dst, 0o700);   // 目录已存在也收紧到 700
    const w = (f, text) => SAFE.writeSafe(path.join(dst, f), text);
    const outNames = names.map(f => r.nameMap[f]);
    names.forEach(f => w(r.nameMap[f], JSON.stringify(r.out[f])));
    w(MANIFEST, JSON.stringify({ tool: 'anonymize.js', files: outNames }));
    console.log('已写 ' + dst + '：' + names.length + ' 个文件（权限 600），替换 ' + r.replaced + ' 个不同取值，自检通过。注意：金额、吨数、单价、日期仍是真实数据，不得外发。');
    return 0;
  } catch (e) { console.error('错误：' + (e.code && !e.exit && !e.keyProblem && /^E[A-Z]+$/.test(e.code) ? '文件操作失败（' + e.code + '）' : e.message)); return e.exit === 2 ? 2 : 1; }
}

module.exports = { keyHash: (salt, k) => 'k-' + crypto.createHmac('sha256', String(salt)).update('key\u0000' + k).digest('hex').slice(0, 16), anonymize, selfCheck, looksRaw, parseErr, kindOfKey, checkSalt, hasPhone, MANIFEST };
if (require.main === module) process.exit(main(process.argv));
