/**
 * Parse product dimensions out of free text such as
 * "H55 x W200 x D40cm", "Width: 120 cm", "Overall: 75cm H x 120cm W x 60cm D",
 * "160 x 230 cm" or "Diameter 80cm". Everything is returned in centimetres.
 *
 * Retailers write dimensions in many ways, so this is deliberately conservative:
 * labelled values are trusted, unlabelled "a x b x c" triples are used only when
 * nothing labelled was found and are flagged as having an assumed order.
 */

export type Axis = "width" | "depth" | "height";

export interface DimensionResult {
  widthCm?: number;
  depthCm?: number;
  heightCm?: number;
  diameterCm?: number;
  /** A labelled "length". IKEA and others use length for the long side and width for front to back. */
  lengthCm?: number;
  seatHeightCm?: number;
  seatDepthCm?: number;
  /** The text the main values came from, for showing the user. */
  snippet?: string;
  /** True when the order of an unlabelled "a x b x c" was assumed (W x D x H). */
  orderAssumed?: boolean;
  /** True when no unit was written and centimetres were assumed. */
  unitAssumed?: boolean;
}

const UNIT = String.raw`(?:cm|centimet(?:re|er)s?|mm|millimet(?:re|er)s?|m(?![a-z])|met(?:re|er)s?|in(?:ch(?:es)?)?(?![a-z])|"|”|ft|feet|foot|')`;
const NUM = String.raw`(\d{1,4}(?:[.,]\d{1,2})?)`;

const TO_CM: Array<[RegExp, number]> = [
  [/^(mm|millimet)/i, 0.1],
  [/^(cm|centimet)/i, 1],
  [/^(m|met)/i, 100],
  [/^(in|"|”)/i, 2.54],
  [/^(ft|feet|foot|')/i, 30.48],
];

export function unitFactor(unit: string | undefined | null): number | null {
  if (!unit) return null;
  const u = unit.trim();
  for (const [re, f] of TO_CM) if (re.test(u)) return f;
  return null;
}

const num = (s: string) => Number(s.replace(",", "."));
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Words that, just before a label, mean the value is not the overall size. */
const PART_WORDS = /(seat|pile|arm|armrest|leg|cushion|back(?:rest)?|internal|interior|inside|drawer|shelf|shelves|headboard|footboard|mattress|clearance|box|package|packag|parcel|carton|shade|base|top|frame|opening|compartment|door|panel|cable|cord|flex|drop|max|min|minimum|maximum|weight)\s*$/i;
const PACKAGE_LINE = /(package|packaging|packed|parcel|carton|boxed|box size|shipping|delivery)/i;
const OVERALL_LINE = /(overall|dimensions|product size|external|assembled|size)/i;

const LABELS: Array<[RegExp, Axis | "diameter" | "length"]> = [
  [/^(?:width|wide|w)$/i, "width"],
  [/^(?:depth|deep|d)$/i, "depth"],
  [/^(?:height|high|tall|h)$/i, "height"],
  [/^(?:length|long|l)$/i, "length"],
  [/^(?:diameter|dia|ø|⌀)$/i, "diameter"],
];
const labelKind = (s: string) => LABELS.find(([re]) => re.test(s.trim()))?.[1] ?? null;

interface Token {
  kind: Axis | "diameter" | "length";
  cm: number;
  unitAssumed: boolean;
  part?: string;
}

/** Labelled values in one line of text. */
function labelledTokens(line: string): Token[] {
  const tokens: Token[] = [];
  const lineUnit = line.match(new RegExp(String.raw`\d\s*(${UNIT})`, "i"))?.[1];
  const push = (label: string, value: string, unit: string | undefined, index: number) => {
    const kind = labelKind(label);
    if (!kind) return;
    const before = line.slice(Math.max(0, index - 18), index);
    const part = before.match(PART_WORDS)?.[1]?.toLowerCase();
    const f = unitFactor(unit) ?? unitFactor(lineUnit);
    tokens.push({ kind, cm: r1(num(value) * (f ?? 1)), unitAssumed: f === null, part });
  };
  // "Width: 120 cm", "W120", "H 55cm", "Ø 80 cm"
  const labelFirst = new RegExp(
    String.raw`(?<![a-z])(width|depth|height|length|diameter|dia|w|d|h|l|ø|⌀)\.?\s*(?:\((?:cm|mm|in)\))?\s*[:=-]?\s*(?:approx\.?\s*)?${NUM}\s*(${UNIT})?`,
    "gi",
  );
  for (const m of line.matchAll(labelFirst)) {
    // single letters must sit right against the number ("W120", "W 120", "W: 120") to avoid matching words
    if (m[1].length === 1 && !/^[a-zø⌀]\s*[:=]?\s*\d/i.test(m[0])) continue;
    push(m[1], m[2], m[3], m.index ?? 0);
  }
  // "120cm W", "75 cm high", "120W"
  const numberFirst = new RegExp(String.raw`${NUM}\s*(${UNIT})?\s*\(?(width|depth|height|length|wide|deep|high|tall|long|w|d|h|l)\)?(?![a-z])`, "gi");
  for (const m of line.matchAll(numberFirst)) {
    if (m[3].length === 1 && /\s{2,}/.test(m[0])) continue;
    // skip if this number was already consumed by a label-first match ("W120 D40" -> "120 D" would double count)
    const at = m.index ?? 0;
    const prev = line.slice(Math.max(0, at - 6), at);
    if (/(?<![a-z])[whdlø⌀]\s*[:=]?\s*$/i.test(prev)) continue;
    push(m[3], m[1], m[2], at);
  }
  return tokens;
}

/** "200 x 40 x 55 cm" (or two values for rugs). */
function unlabelledTuple(line: string): { values: number[]; unitAssumed: boolean } | null {
  const sep = String.raw`\s*(?:${UNIT})?\s*[x×*]\s*`;
  const re3 = new RegExp(String.raw`(?<![\d.])${NUM}${sep}${NUM}${sep}${NUM}\s*(${UNIT})?`, "i");
  const re2 = new RegExp(String.raw`(?<![\d.])${NUM}${sep}${NUM}\s*(${UNIT})?`, "i");
  const m3 = line.match(re3);
  const m = m3 ?? line.match(re2);
  if (!m) return null;
  const unit = (m3 ? m[4] : m[3]) ?? line.match(new RegExp(String.raw`\d\s*(${UNIT})`, "i"))?.[1];
  const f = unitFactor(unit);
  const values = (m3 ? [m[1], m[2], m[3]] : [m[1], m[2]]).map((v) => r1(num(v) * (f ?? 1)));
  return { values, unitAssumed: f === null };
}

const plausible = (cm: number) => cm >= 0.5 && cm <= 1500;

/**
 * Find the best overall dimensions in a list of text lines (for example the
 * rows of a specifications table). Lines are scored so that a single line
 * giving all three labelled values wins over scattered values.
 */
export function parseDimensions(lines: string[], opts: { category?: string } = {}): DimensionResult {
  type Cand = { line: string; tokens: Token[]; score: number };
  const cands: Cand[] = [];
  const result: DimensionResult = {};
  let pileCm: number | undefined;

  for (const raw of lines) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line || line.length > 400 || !/\d/.test(line)) continue;
    const tokens = labelledTokens(line).filter((t) => plausible(t.cm));
    // seat measurements are useful for sofas even though they are not the overall size
    for (const t of tokens) {
      if (t.part === "seat" && t.kind === "height" && result.seatHeightCm === undefined) result.seatHeightCm = t.cm;
      if (t.part === "seat" && t.kind === "depth" && result.seatDepthCm === undefined) result.seatDepthCm = t.cm;
      if (t.part === "pile" && t.kind === "height") pileCm ??= t.cm;
    }
    const overall = tokens.filter((t) => !t.part);
    if (!overall.length) continue;
    const kinds = new Set(overall.map((t) => (t.kind === "length" ? "width" : t.kind)));
    let score = kinds.size * 10;
    if (OVERALL_LINE.test(line)) score += 4;
    if (PACKAGE_LINE.test(line)) score -= 40;
    cands.push({ line, tokens: overall, score });
  }

  cands.sort((a, b) => b.score - a.score);
  const set = (kind: Token["kind"], cm: number, unitAssumed: boolean) => {
    const isRug = opts.category === "rug";
    if (kind === "diameter") {
      // applied after the loop so explicit width/depth/height win
      result.diameterCm ??= cm;
    } else if (kind === "length") {
      // rugs: length runs the other way to width; furniture: resolved after the loop
      if (isRug) result.depthCm ??= cm;
      else result.lengthCm ??= cm;
    } else if (kind === "width") result.widthCm ??= cm;
    else if (kind === "depth") result.depthCm ??= cm;
    else result.heightCm ??= cm;
    if (unitAssumed) result.unitAssumed = true;
  };
  for (const c of cands) {
    if (c.score < 0) continue;
    for (const t of c.tokens) set(t.kind, t.cm, t.unitAssumed);
    result.snippet ??= c.line;
    if ((result.widthCm !== undefined || result.lengthCm !== undefined) && result.depthCm !== undefined && result.heightCm !== undefined) break;
  }

  if (result.lengthCm !== undefined) {
    // "Length 118, Width 78, Height 45" (IKEA): length is side to side, width is front to back
    if (result.widthCm !== undefined && result.depthCm === undefined) {
      result.depthCm = result.widthCm;
      result.widthCm = result.lengthCm;
    } else result.widthCm ??= result.lengthCm;
  }

  if (result.diameterCm !== undefined) {
    // wall-hung round things (mirrors, art) are a diameter across and high; everything else across and deep
    const flat = opts.category === "mirror" || opts.category === "decoration";
    result.widthCm ??= result.diameterCm;
    if (flat) result.heightCm ??= result.diameterCm;
    else result.depthCm ??= result.diameterCm;
  }

  // Fill gaps from an unlabelled "a x b (x c)" size, e.g. a rug's "160 x 230cm" next to a labelled pile height.
  if (result.widthCm === undefined || result.depthCm === undefined || result.heightCm === undefined) {
    for (const raw of lines) {
      const line = raw.replace(/\s+/g, " ").trim();
      if (!line || line.length > 400 || PACKAGE_LINE.test(line)) continue;
      const t = unlabelledTuple(line);
      if (!t || !t.values.every(plausible)) continue;
      const before = { ...result };
      result.widthCm ??= t.values[0];
      result.depthCm ??= t.values[1];
      if (t.values.length === 3) result.heightCm ??= t.values[2];
      if (before.widthCm === result.widthCm && before.depthCm === result.depthCm && before.heightCm === result.heightCm) continue;
      result.snippet = before.snippet ? `${before.snippet} · ${line}` : line;
      result.orderAssumed = true;
      if (t.unitAssumed) result.unitAssumed = true;
      break;
    }
  }
  if (opts.category === "rug" && pileCm !== undefined) result.heightCm ??= pileCm;
  return result;
}

/** schema.org QuantitativeValue ({ value, unitCode | unitText }) or a string like "200 cm". */
export function quantityToCm(q: unknown): number | undefined {
  if (q === null || q === undefined) return undefined;
  if (typeof q === "number") return plausible(q) ? q : undefined;
  if (typeof q === "string") {
    const m = q.match(new RegExp(String.raw`${NUM}\s*(${UNIT})?`, "i"));
    if (!m) return undefined;
    const v = r1(num(m[1]) * (unitFactor(m[2]) ?? 1));
    return plausible(v) ? v : undefined;
  }
  if (typeof q === "object") {
    const o = q as Record<string, unknown>;
    const value = typeof o.value === "number" ? o.value : typeof o.value === "string" ? num(o.value) : NaN;
    if (!Number.isFinite(value)) return typeof o.value === "string" ? quantityToCm(o.value) : undefined;
    const code = String(o.unitCode ?? o.unitText ?? "").toUpperCase();
    const f = { CMT: 1, CM: 1, MMT: 0.1, MM: 0.1, MTR: 100, M: 100, INH: 2.54, IN: 2.54, INCH: 2.54, INCHES: 2.54, FOT: 30.48, FT: 30.48 }[code] ?? unitFactor(code.toLowerCase()) ?? 1;
    const v = r1(value * f);
    return plausible(v) ? v : undefined;
  }
  return undefined;
}

export interface DimensionWarning {
  field: Axis | "all";
  message: string;
}

/** Sanity checks for dimensions the user is about to save. Warnings only. */
export function checkDimensions(d: { widthCm: number; depthCm: number; heightCm: number }, category: string): DimensionWarning[] {
  const w: DimensionWarning[] = [];
  const typical: Record<string, { w: [number, number]; d: [number, number]; h: [number, number] }> = {
    sofa: { w: [120, 400], d: [70, 200], h: [60, 110] },
    armchair: { w: [55, 130], d: [60, 120], h: [60, 120] },
    coffeeTable: { w: [40, 180], d: [35, 120], h: [20, 60] },
    tvUnit: { w: [60, 300], d: [25, 60], h: [30, 120] },
    sideboard: { w: [70, 250], d: [30, 60], h: [50, 120] },
    diningTable: { w: [60, 320], d: [60, 140], h: [65, 80] },
    diningChair: { w: [35, 70], d: [40, 70], h: [70, 110] },
    bed: { w: [90, 230], d: [190, 240], h: [25, 160] },
    bedsideTable: { w: [30, 70], d: [25, 55], h: [35, 75] },
    wardrobe: { w: [50, 400], d: [40, 70], h: [150, 260] },
    shelf: { w: [20, 250], d: [8, 40], h: [2, 150] },
    bookcase: { w: [30, 250], d: [20, 50], h: [60, 240] },
    cabinet: { w: [30, 200], d: [15, 65], h: [35, 220] },
    chestOfDrawers: { w: [40, 180], d: [30, 60], h: [50, 150] },
    rug: { w: [50, 400], d: [50, 500], h: [0.3, 4] },
    sideTable: { w: [30, 80], d: [30, 80], h: [35, 75] },
    barStool: { w: [30, 60], d: [30, 60], h: [55, 115] },
    tv: { w: [50, 220], d: [2, 40], h: [30, 130] },
    mirrorCabinet: { w: [30, 140], d: [8, 25], h: [40, 100] },
  };
  const t = typical[category];
  if (t) {
    const check = (field: Axis, v: number, [lo, hi]: [number, number]) => {
      if (v < lo / 3 || v > hi * 3)
        w.push({ field, message: `${field[0].toUpperCase()}${field.slice(1)} of ${v} cm is unusual for this kind of item (typically ${lo}–${hi} cm). Check it was read in centimetres.` });
      else if (v < lo || v > hi) w.push({ field, message: `${field[0].toUpperCase()}${field.slice(1)} of ${v} cm is outside the usual ${lo}–${hi} cm. That may be right; worth a check.` });
    };
    check("width", d.widthCm, t.w);
    check("depth", d.depthCm, t.d);
    check("height", d.heightCm, t.h);
  }
  if (category !== "rug" && category !== "mirror" && category !== "curtains" && category !== "decoration" && d.depthCm > d.widthCm * 3 && d.widthCm < 60)
    w.push({ field: "all", message: "Depth is much larger than width. Width and depth may be the wrong way round." });
  return w;
}
