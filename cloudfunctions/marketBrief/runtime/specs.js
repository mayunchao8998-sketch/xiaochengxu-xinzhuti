// 生成文件，禁止手改：正本 cloudfunctions/ai/specs.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 90fa8986ed75265499c6756fd3b7de241971e92f54916ffe8f58c6158beb2268
// 规格清单。kgm 是国标每米理论重量(kg)，将来做重量校验用
// 定尺：12、14、16、18、20、25、28、32 这些直径 9 米、12 米都常备(库里两种都有实货)；
// 22 目前只有 12 米。9 米排在同直径 12 米前面，和 Φ20 一致。
// （Φ18×9米、Φ25×9米 于 2026-08 据建龙发货明细补入——原以为这两个只有 12 米，实际会发 9 米。）
const SPECS = [
  { name: 'Φ12×9000',  cat: '螺纹钢', kgm: 0.888, len: 9  },
  { name: 'Φ12×12000', cat: '螺纹钢', kgm: 0.888, len: 12 },
  { name: 'Φ14×9000',  cat: '螺纹钢', kgm: 1.210, len: 9  },
  { name: 'Φ14×12000', cat: '螺纹钢', kgm: 1.210, len: 12 },
  { name: 'Φ16×9000',  cat: '螺纹钢', kgm: 1.580, len: 9  },
  { name: 'Φ16×12000', cat: '螺纹钢', kgm: 1.580, len: 12 },
  { name: 'Φ18×9000',  cat: '螺纹钢', kgm: 2.000, len: 9  },
  { name: 'Φ18×12000', cat: '螺纹钢', kgm: 2.000, len: 12 },
  { name: 'Φ20×9000',  cat: '螺纹钢', kgm: 2.470, len: 9  },
  { name: 'Φ20×12000', cat: '螺纹钢', kgm: 2.470, len: 12 },
  { name: 'Φ22×12000', cat: '螺纹钢', kgm: 2.980, len: 12 },
  { name: 'Φ25×9000',  cat: '螺纹钢', kgm: 3.850, len: 9  },
  { name: 'Φ25×12000', cat: '螺纹钢', kgm: 3.850, len: 12 },
  { name: 'Φ28×9000',  cat: '螺纹钢', kgm: 4.830, len: 9  },
  { name: 'Φ28×12000', cat: '螺纹钢', kgm: 4.830, len: 12 },
  { name: 'Φ32×9000',  cat: '螺纹钢', kgm: 6.310, len: 9  },
  { name: 'Φ32×12000', cat: '螺纹钢', kgm: 6.310, len: 12 },
  { name: '盘螺Φ6',    cat: '盘螺',   kgm: 0.222, len: 0  },
  { name: '盘螺Φ8',    cat: '盘螺',   kgm: 0.395, len: 0  },
  { name: '盘螺Φ10',   cat: '盘螺',   kgm: 0.617, len: 0  },
  { name: '盘螺Φ12',   cat: '盘螺',   kgm: 0.888, len: 0  },
  // 高线（光圆 HPB300）。直径取建龙报价单上的档位：6mm、8-10mm。
  // 根目录 specs.json 写的是 Φ6.5，但指导价目录里没有 6.5 这一档 ——
  // 加进来会造出一个「进得来、算不出钱」的死规格，正是之前高线的老毛病。
  // 建龙如果确实发 Φ6.5，指导价那边要先加一档，这里再跟。
  { name: '高线Φ6',    cat: '高线',   kgm: 0.222, len: 0  },
  { name: '高线Φ8',    cat: '高线',   kgm: 0.395, len: 0  },
  { name: '高线Φ10',   cat: '高线',   kgm: 0.617, len: 0  }
];

const SPEC_NAMES = SPECS.map(s => s.name);

// 规格归一化：结算单里的Ф是西里尔字母，手打的Φ是希腊字母，长得一样编码不同。
// 不统一，对账时一条都对不上，人还看不出哪儿错了。
function normSpec(s) {
  if (!s) return '';
  return String(s)
    // 全角先转半角：结算单里出现过「Φ３２×１２０００」，不转的话 diaOf 取不到直径，
    // 这一档永远「待定价」。settle 云函数对数字列做了全角归一，规格列一直没做。
    .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/[ФΦφфΦ⌀∅]/g, 'Φ')
    // 乘号的 х 是西里尔小写（U+0445），跟上面那个西里尔 Ф 是同一套键盘打出来的，
    // 同源同形。漏掉它，toUpperCase 之后变成 Х，入库归到 Φ32Х12000、出库归到 Φ32×12000，
    // 两个桶，先进先出永远扣不掉：结存虚高 + 凭空冒出一条超卖。
    .replace(/[×xXхХ*]/g, '×')
    .replace(/\s/g, '')
    .replace(/mm$/i, '')
    .toUpperCase()
    .replace(/Φ/g, 'Φ');
}

// 规格短显示：定尺 9000/12000 太占地方，缩成 9米/12米；盘螺等无定尺的不动。
// 只改显示，不动底层规格串（匹配、库存仍用原串）。
function specShort(s) {
  return String(s || '').replace(/×(\d+)000(?!\d)/g, '×$1米');
}

// 建龙海鑫理重表：每规格每定尺，一件(一捆)的理论吨重 t 与支数 n。
// 用于「件数 → 吨数」测算：吨 = 件数 × t。只有没有实称吨数（过磅净重）时才用它测算；
// 有实称吨数一律以实称为准。盘螺按吨、无捆重概念，不在此表。
// 注：这是测算逻辑、不是显示；磅单界面显示 2026-09-19 已撤，但过磅净重(wbWeigh)数据字段与本测算逻辑都保留。
const PIECE = {
  'Φ12×9000':  { t: 2.597, n: 325 }, 'Φ12×12000': { t: 2.344, n: 220 },
  'Φ14×9000':  { t: 2.603, n: 239 }, 'Φ14×12000': { t: 2.468, n: 170 },
  'Φ16×9000':  { t: 2.560, n: 180 }, 'Φ16×12000': { t: 2.465, n: 130 },
  'Φ18×9000':  { t: 2.520, n: 140 }, 'Φ18×12000': { t: 2.400, n: 100 },
  'Φ20×9000':  { t: 2.556, n: 115 }, 'Φ20×12000': { t: 2.519, n: 85 },
  'Φ22×12000': { t: 2.146, n: 60 },
  'Φ25×9000':  { t: 2.564, n: 74 }, 'Φ25×12000': { t: 2.541, n: 55 },
  'Φ28×9000':  { t: 2.565, n: 59 },  'Φ28×12000': { t: 2.434, n: 42 },
  'Φ32×9000':  { t: 2.556, n: 45 },  'Φ32×12000': { t: 2.499, n: 33 }
};

// 件数 → 理论吨数（件数 × 每件理重）。无对应规格(如盘螺)或件数≤0 返回 0，由调用方回退到手填/实称。
function pieceTons(spec, pieces) {
  const p = PIECE[normSpec(spec)];
  const n = Number(pieces) || 0;
  return (p && n > 0) ? Number((p.t * n).toFixed(3)) : 0;
}

// 理论吨数 → 件数（吨 ÷ 每件理重，四舍五入取整）。
// 需用计划只给吨数，提货单要填件数，就靠这个反算。
// 盘螺/高线按吨走、没有捆重概念，返回 0，由调用方留空——绝不能瞎凑一个数。
function tonsPieces(spec, tons) {
  const p = PIECE[normSpec(spec)];
  const t = Number(tons) || 0;
  if (!(p && p.t > 0 && t > 0)) return 0;
  // 不足半捆的返回 0 让调用方留空。原来 Math.max(1,…) 把 0.001 吨也凑成 1 件
  // （＝2.499 吨，比实际多两吨多），而且不给任何「我夹过」的信号 ——
  // 上面那句注释自己写着「绝不能瞎凑一个数」。
  if (t < p.t * 0.5) return 0;
  return Math.round(t / p.t);
}

// 单车上限（马超 2026-09-06 定 38 → 09-09 改 40 → 09-18 统一口径）：
// 提计划按它拦，提货页排车、判超载也按它。以前计划页 40、提货页 36 各写各的，
// 合法的 40 吨计划到提货页被标超载。要改限重只改这一处。
const MAX_CAR_TONS = 40;

// 2026-09-24 AI 开放（规格-AI开放 §七-1）：人话里的规格简写认成标准名，不靠模型猜。
// 「25×9」「25*9」「25-9」「25 的 9 米」「Φ25 9米」「Φ25×9000」→ Φ25×9000；「12×12」→ Φ12×12000；「盘螺 8」「8 的盘螺」→ 盘螺Φ8。
// 对不上不瞎猜：只说直径、两种长度都有 → specAsk 回 { ask: '是Φ12×9000还是Φ12×12000？' }（inStock 给了在库规格就先按在库的缩）；认不出 → { spec: '' }。
// resolveSpec 只回标准名字符串（认不出 / 要问的回 ''）
function resolveSpec(text, inStock) { return specAsk(text, inStock).spec || ''; }
function specAsk(text, inStock) {
  const raw = String(text || '').trim();
  if (!raw) return { spec: '' };
  const n0 = normSpec(raw);
  for (let i = 0; i < SPEC_NAMES.length; i++) if (normSpec(SPEC_NAMES[i]) === n0) return { spec: SPEC_NAMES[i] };
  const t = raw.replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
  const cat = /盘螺/.test(t) ? '盘螺' : (/高线|线材/.test(t) ? '高线' : '');
  const nums = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  if (!nums.length) return { spec: '' };
  const dia = nums[0];
  if (cat) {
    const nm = cat + 'Φ' + dia;
    return SPEC_NAMES.indexOf(nm) >= 0 ? { spec: nm } : { spec: '' };
  }
  let len = nums.length >= 2 ? nums[1] : 0;
  if (len >= 1000) len = len / 1000;
  const cands = SPECS.filter(function (x) { return x.cat === '螺纹钢' && Math.abs(x.kgm) > 0 && Number((x.name.match(/Φ(\d+)/) || [])[1]) === dia; });
  if (len) { const hit = cands.filter(function (x) { return x.len === len; })[0]; return hit ? { spec: hit.name } : { spec: '' }; }
  if (!cands.length) {
    const other = SPEC_NAMES.filter(function (x) { return /^(盘螺|高线)Φ/.test(x) && Number((x.match(/Φ(\d+)/) || [])[1]) === dia; });
    return other.length === 1 ? { spec: other[0] } : (other.length > 1 ? { ask: '是' + other.join('还是') + '？' } : { spec: '' });
  }
  if (cands.length === 1) return { spec: cands[0].name };
  const ns = inStock && inStock.length ? cands.filter(function (x) { return inStock.map(normSpec).indexOf(normSpec(x.name)) >= 0; }) : [];
  if (ns.length === 1) return { spec: ns[0].name };
  return { ask: '是' + cands.map(function (x) { return x.name; }).join('还是') + '？' };   // 2026-09-24 审核：反问句不带空格，和上面盘螺 / 高线那句一个写法
}

module.exports = {
  MAX_CAR_TONS, SPECS, SPEC_NAMES, normSpec, specShort, PIECE, pieceTons, tonsPieces, resolveSpec, specAsk };
