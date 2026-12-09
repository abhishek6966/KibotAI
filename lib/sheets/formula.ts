export type CellValue = string | number | boolean;
export type FormulaError = { error: string };
export type CalcValue = CellValue | FormulaError;
export type CellData = { v?: CellValue; f?: string };
export type SheetData = { name: string; cells: Record<string, CellData> };
export type BookData = { sheets: SheetData[] };

const ERR = (error: string): FormulaError => ({ error });
export const isError = (value: CalcValue): value is FormulaError => typeof value === "object" && value !== null && "error" in value;

export function colName(index: number) {
  let n = index + 1;
  let name = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

export function colIndex(name: string) {
  let n = 0;
  for (const char of name.toUpperCase()) n = n * 26 + (char.charCodeAt(0) - 64);
  return n - 1;
}

export function a1(col: number, row: number) {
  return `${colName(col)}${row + 1}`;
}

export function parseA1(ref: string): { sheet?: string; col: number; row: number; colAbs: boolean; rowAbs: boolean } | null {
  const match = ref.trim().match(/^(?:(?:'([^']+)'|([^!]+))!)?(\$?)([A-Za-z]+)(\$?)(\d+)$/);
  if (!match) return null;
  return {
    sheet: match[1] || match[2],
    colAbs: match[3] === "$",
    col: colIndex(match[4]),
    rowAbs: match[5] === "$",
    row: Number(match[6]) - 1,
  };
}

export function shiftFormula(formula: string, dCol: number, dRow: number) {
  return formula.replace(/(?:'[^']+'|[A-Za-z][\w ]*)!|\$?[A-Za-z]+\$?\d+/g, (token) => {
    if (token.endsWith("!")) return token;
    const parsed = parseA1(token);
    if (!parsed) return token;
    const col = parsed.colAbs ? parsed.col : parsed.col + dCol;
    const row = parsed.rowAbs ? parsed.row : parsed.row + dRow;
    if (col < 0 || row < 0) return "#REF!";
    return `${parsed.sheet ? `${parsed.sheet}!` : ""}${parsed.colAbs ? "$" : ""}${colName(col)}${parsed.rowAbs ? "$" : ""}${row + 1}`;
  });
}

function num(value: CalcValue): number {
  if (isError(value)) throw value;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === "" || value == null) return 0;
  const n = Number(value);
  if (Number.isNaN(n)) throw ERR("#VALUE!");
  return n;
}

function text(value: CalcValue): string {
  if (isError(value)) throw value;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(value ?? "");
}

function flatten(values: CalcValue[]): number[] {
  const out: number[] = [];
  for (const value of values) {
    if (isError(value)) throw value;
    if (value === "" || value == null) continue;
    if (typeof value === "number") out.push(value);
    else if (typeof value === "boolean") out.push(value ? 1 : 0);
    else {
      const n = Number(value);
      if (!Number.isNaN(n)) out.push(n);
    }
  }
  return out;
}

export function evaluateCell(book: BookData, sheetName: string, ref: string, visiting = new Set<string>()): CalcValue {
  const key = `${sheetName}!${ref}`;
  if (visiting.has(key)) return ERR("#REF!");
  const sheet = book.sheets.find((item) => item.name.toLowerCase() === sheetName.toLowerCase()) ?? book.sheets[0];
  if (!sheet) return ERR("#REF!");
  const cell = sheet.cells[ref];
  if (!cell) return "";
  if (!cell.f) return cell.v ?? "";
  visiting.add(key);
  try {
    const parser = new Parser(book, sheet.name, visiting);
    return parser.parse(cell.f.replace(/^=/, ""));
  } catch (error) {
    if (isError(error as CalcValue)) return error as FormulaError;
    return ERR("#VALUE!");
  } finally {
    visiting.delete(key);
  }
}

export function evaluateBook(book: BookData) {
  const out: Record<string, Record<string, CalcValue>> = {};
  for (const sheet of book.sheets) {
    out[sheet.name] = {};
    for (const ref of Object.keys(sheet.cells)) out[sheet.name][ref] = evaluateCell(book, sheet.name, ref);
  }
  return out;
}

class Parser {
  i = 0;
  constructor(private book: BookData, private sheet: string, private visiting: Set<string>, private src = "") {}

  parse(src: string) {
    this.src = src;
    this.i = 0;
    const value = this.expr();
    this.skip();
    if (this.i < this.src.length) throw ERR("#NAME?");
    return value;
  }

  skip() {
    while (this.src[this.i] === " ") this.i += 1;
  }

  peek() {
    this.skip();
    return this.src[this.i] || "";
  }

  eat(char: string) {
    this.skip();
    if (this.src[this.i] !== char) throw ERR("#NAME?");
    this.i += 1;
  }

  expr(): CalcValue {
    let left = this.concat();
    while (["<", ">", "="].includes(this.peek()) || this.src.slice(this.i, this.i + 2) === "<>") {
      const op = this.src.slice(this.i, this.i + 2) === ">=" || this.src.slice(this.i, this.i + 2) === "<=" || this.src.slice(this.i, this.i + 2) === "<>" ? this.src.slice(this.i, this.i + 2) : this.src[this.i];
      this.i += op.length;
      const right = this.concat();
      const cmp = compare(left, right);
      left = op === "=" ? cmp === 0 : op === "<>" ? cmp !== 0 : op === ">" ? cmp > 0 : op === "<" ? cmp < 0 : op === ">=" ? cmp >= 0 : cmp <= 0;
    }
    return left;
  }

  concat(): CalcValue {
    let left = this.add();
    while (this.peek() === "&") {
      this.eat("&");
      left = `${text(left)}${text(this.add())}`;
    }
    return left;
  }

  add(): CalcValue {
    let left = this.mul();
    while (this.peek() === "+" || this.peek() === "-") {
      const op = this.peek();
      this.eat(op);
      const right = this.mul();
      left = op === "+" ? num(left) + num(right) : num(left) - num(right);
    }
    return left;
  }

  mul(): CalcValue {
    let left = this.pow();
    while (this.peek() === "*" || this.peek() === "/") {
      const op = this.peek();
      this.eat(op);
      const right = this.pow();
      if (op === "/") {
        const d = num(right);
        if (d === 0) return ERR("#DIV/0!");
        left = num(left) / d;
      } else left = num(left) * num(right);
    }
    return left;
  }

  pow(): CalcValue {
    let left = this.unary();
    if (this.peek() === "^") {
      this.eat("^");
      left = num(left) ** num(this.unary());
    }
    return left;
  }

  unary(): CalcValue {
    if (this.peek() === "+") {
      this.eat("+");
      return this.unary();
    }
    if (this.peek() === "-") {
      this.eat("-");
      return -num(this.unary());
    }
    return this.primary();
  }

  primary(): CalcValue {
    this.skip();
    if (this.peek() === "(") {
      this.eat("(");
      const value = this.expr();
      this.eat(")");
      return value;
    }
    if (this.peek() === '"') return this.string();
    if (/[0-9.]/.test(this.peek())) return this.number();
    if (this.src.slice(this.i, this.i + 4).toUpperCase() === "TRUE") {
      this.i += 4;
      return true;
    }
    if (this.src.slice(this.i, this.i + 5).toUpperCase() === "FALSE") {
      this.i += 5;
      return false;
    }
    const quoted = this.src.slice(this.i).match(/^'([^']+)'/);
    if (quoted) {
      this.i += quoted[0].length;
      this.eat("!");
      const rest = this.src.slice(this.i).match(/^\$?[A-Za-z]+\$?\d+(?::\$?[A-Za-z]+\$?\d+)?/);
      if (!rest) throw ERR("#REF!");
      this.i += rest[0].length;
      return this.lookup(`${quoted[1]}!${rest[0]}`);
    }
    const sheetRef = this.src.slice(this.i).match(/^([A-Za-z_][\w.]*)!(\$?[A-Za-z]+\$?\d+(?::\$?[A-Za-z]+\$?\d+)?)/);
    if (sheetRef) {
      this.i += sheetRef[0].length;
      return this.lookup(`${sheetRef[1]}!${sheetRef[2]}`);
    }
    const cell = this.src.slice(this.i).match(/^\$?[A-Za-z]+\$?\d+(?::\$?[A-Za-z]+\$?\d+)?/);
    if (cell && this.src[this.i + cell[0].length] !== "(") {
      this.i += cell[0].length;
      return this.lookup(cell[0]);
    }
    const fn = this.src.slice(this.i).match(/^[A-Za-z_][A-Za-z0-9_.]*/);
    if (fn) {
      this.i += fn[0].length;
      this.skip();
      if (this.peek() === "(") return this.call(fn[0].toUpperCase().replace(".", ""));
    }
    throw ERR("#NAME?");
  }

  string() {
    this.eat('"');
    let out = "";
    while (this.i < this.src.length) {
      if (this.src[this.i] === '"' && this.src[this.i + 1] === '"') {
        out += '"';
        this.i += 2;
        continue;
      }
      if (this.src[this.i] === '"') {
        this.i += 1;
        return out;
      }
      out += this.src[this.i];
      this.i += 1;
    }
    throw ERR("#VALUE!");
  }

  number() {
    const match = this.src.slice(this.i).match(/^\d*\.?\d+(?:e[+-]?\d+)?/i);
    if (!match) throw ERR("#VALUE!");
    this.i += match[0].length;
    return Number(match[0]);
  }

  lastCols = 1;

  args(): { values: CalcValue[]; cols: number }[] {
    this.eat("(");
    const list: { values: CalcValue[]; cols: number }[] = [];
    if (this.peek() === ")") {
      this.eat(")");
      return list;
    }
    while (true) {
      list.push(this.arg());
      if (this.peek() === ",") {
        this.eat(",");
        continue;
      }
      this.eat(")");
      return list;
    }
  }

  arg(): { values: CalcValue[]; cols: number } {
    const start = this.i;
    const ident = this.src.slice(this.i).match(/^(?:(?:'[^']+'|[A-Za-z_][\w.]*)!)?\$?[A-Za-z]+\$?\d+:\$?[A-Za-z]+\$?\d+/);
    if (ident && this.src[this.i + ident[0].length] !== "(") {
      this.i += ident[0].length;
      const values = this.range(ident[0]);
      return { values, cols: this.lastCols };
    }
    this.i = start;
    return { values: [this.expr()], cols: 1 };
  }

  lookup(ref: string): CalcValue {
    if (ref.includes(":")) return this.range(ref)[0] ?? "";
    const parsed = parseA1(ref);
    if (!parsed) return ERR("#REF!");
    return evaluateCell(this.book, parsed.sheet || this.sheet, a1(parsed.col, parsed.row), this.visiting);
  }

  range(spec: string): CalcValue[] {
    const parts = spec.split(":");
    const start = parseA1(parts[0]);
    const end = parseA1(parts[1] || parts[0]);
    if (!start || !end) throw ERR("#REF!");
    const sheet = start.sheet || this.sheet;
    const c0 = Math.min(start.col, end.col);
    const c1 = Math.max(start.col, end.col);
    const r0 = Math.min(start.row, end.row);
    const r1 = Math.max(start.row, end.row);
    const values: CalcValue[] = [];
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) values.push(evaluateCell(this.book, sheet, a1(c, r), this.visiting));
    }
    this.lastCols = c1 - c0 + 1;
    return values;
  }

  call(name: string): CalcValue {
    const args = this.args();
    const vals = args.map((item) => item.values);
    const flat = vals.flat();
    const fn = name.replace("_", "");
    if (fn === "SUM") return flatten(flat).reduce((a, b) => a + b, 0);
    if (fn === "AVERAGE") {
      const n = flatten(flat);
      if (!n.length) return ERR("#DIV/0!");
      return n.reduce((a, b) => a + b, 0) / n.length;
    }
    if (fn === "MIN") return Math.min(...flatten(flat));
    if (fn === "MAX") return Math.max(...flatten(flat));
    if (fn === "COUNT") return flatten(flat).length;
    if (fn === "COUNTA") return flat.filter((value) => value !== "" && value != null && !isError(value)).length;
    if (fn === "ABS") return Math.abs(num(flat[0]));
    if (fn === "ROUND") return Number(num(flat[0]).toFixed(num(flat[1] ?? 0)));
    if (fn === "IF") return truthy(flat[0]) ? (flat[1] ?? true) : (flat[2] ?? false);
    if (fn === "IFERROR") return isError(flat[0]) ? (flat[1] ?? "") : flat[0];
    if (fn === "AND") return flat.every(truthy);
    if (fn === "OR") return flat.some(truthy);
    if (fn === "NOT") return !truthy(flat[0]);
    if (fn === "LEN") return text(flat[0]).length;
    if (fn === "LEFT") return text(flat[0]).slice(0, num(flat[1] ?? 1));
    if (fn === "RIGHT") return text(flat[0]).slice(-num(flat[1] ?? 1));
    if (fn === "MID") return text(flat[0]).slice(num(flat[1]) - 1, num(flat[1]) - 1 + num(flat[2]));
    if (fn === "UPPER") return text(flat[0]).toUpperCase();
    if (fn === "LOWER") return text(flat[0]).toLowerCase();
    if (fn === "TRIM") return text(flat[0]).trim();
    if (fn === "CONCAT" || fn === "CONCATENATE") return flat.map(text).join("");
    if (fn === "TODAY") {
      const d = new Date();
      return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 + 25569;
    }
    if (fn === "YEAR") return new Date((num(flat[0]) - 25569) * 86400000).getUTCFullYear();
    if (fn === "MONTH") return new Date((num(flat[0]) - 25569) * 86400000).getUTCMonth() + 1;
    if (fn === "DAY") return new Date((num(flat[0]) - 25569) * 86400000).getUTCDate();
    if (fn === "DATE") return Date.UTC(num(flat[0]), num(flat[1]) - 1, num(flat[2])) / 86400000 + 25569;
    if (fn === "TEXT") return formatText(num(flat[0]), text(flat[1] ?? "0"));
    if (fn === "SUMIF") return this.sumIf(vals, false);
    if (fn === "SUMIFS") return this.sumIfs(vals);
    if (fn === "COUNTIF") return this.sumIf(vals, true);
    if (fn === "COUNTIFS") return this.countIfs(vals);
    if (fn === "VLOOKUP" || fn === "XLOOKUP") return this.lookupTable(args, fn === "XLOOKUP");
    if (fn === "INDEX") return this.index(args);
    if (fn === "MATCH") return this.match(vals);
    throw ERR("#NAME?");
  }

  sumIf(args: CalcValue[][], countOnly: boolean) {
    const range = args[0] ?? [];
    const crit = text(args[1]?.[0] ?? "");
    const sumRange = args[2] ?? range;
    let total = 0;
    let count = 0;
    for (let i = 0; i < range.length; i += 1) {
      if (matches(range[i], crit)) {
        count += 1;
        total += flatten([sumRange[i] ?? 0])[0] ?? 0;
      }
    }
    return countOnly ? count : total;
  }

  sumIfs(args: CalcValue[][]) {
    const sumRange = args[0] ?? [];
    let total = 0;
    for (let i = 0; i < sumRange.length; i += 1) {
      let ok = true;
      for (let a = 1; a < args.length; a += 2) {
        if (!matches(args[a][i], text(args[a + 1]?.[0] ?? ""))) ok = false;
      }
      if (ok) total += flatten([sumRange[i] ?? 0])[0] ?? 0;
    }
    return total;
  }

  countIfs(args: CalcValue[][]) {
    const first = args[0] ?? [];
    let count = 0;
    for (let i = 0; i < first.length; i += 1) {
      let ok = true;
      for (let a = 0; a < args.length; a += 2) {
        if (!matches(args[a][i], text(args[a + 1]?.[0] ?? ""))) ok = false;
      }
      if (ok) count += 1;
    }
    return count;
  }

  lookupTable(args: { values: CalcValue[]; cols: number }[], xlookup: boolean) {
    const lookup = args[0]?.values[0];
    const table = args[1]?.values ?? [];
    const width = Math.max(1, args[1]?.cols ?? 1);
    const col = xlookup ? 1 : Math.max(1, Math.floor(num(args[2]?.values[0] ?? 1)));
    for (let i = 0; i < table.length; i += width) {
      if (compare(table[i], lookup ?? "") === 0) return table[i + col - 1] ?? "";
    }
    return ERR("#N/A");
  }

  index(args: { values: CalcValue[]; cols: number }[]) {
    const values = args[0]?.values ?? [];
    const row = Math.max(1, Math.floor(num(args[1]?.values[0] ?? 1)));
    const col = args[2] ? Math.max(1, Math.floor(num(args[2].values[0]))) : 1;
    const width = Math.max(1, args[0]?.cols ?? 1);
    return values[(row - 1) * width + (col - 1)] ?? ERR("#REF!");
  }

  match(args: CalcValue[][]) {
    const lookup = args[0]?.[0];
    const values = args[1] ?? [];
    const idx = values.findIndex((value) => compare(value, lookup ?? "") === 0);
    return idx >= 0 ? idx + 1 : ERR("#N/A");
  }
}

function truthy(value: CalcValue) {
  if (isError(value)) throw value;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  return String(value ?? "").length > 0;
}

function compare(a: CalcValue, b: CalcValue) {
  if (isError(a) || isError(b)) throw isError(a) ? a : b;
  const an = typeof a === "number" || (typeof a === "string" && a !== "" && !Number.isNaN(Number(a)));
  const bn = typeof b === "number" || (typeof b === "string" && b !== "" && !Number.isNaN(Number(b)));
  if (an && bn) return num(a) - num(b);
  return text(a).localeCompare(text(b), undefined, { sensitivity: "base" });
}

function matches(value: CalcValue, crit: string) {
  const op = crit.match(/^(>=|<=|<>|>|<|=)(.*)$/);
  if (op) {
    const cmp = compare(value, isNaN(Number(op[2])) ? op[2] : Number(op[2]));
    if (op[1] === "=") return cmp === 0;
    if (op[1] === "<>") return cmp !== 0;
    if (op[1] === ">") return cmp > 0;
    if (op[1] === "<") return cmp < 0;
    if (op[1] === ">=") return cmp >= 0;
    if (op[1] === "<=") return cmp <= 0;
  }
  return compare(value, isNaN(Number(crit)) ? crit : Number(crit)) === 0;
}

function formatText(value: number, pattern: string) {
  if (pattern.includes("%")) return `${(value * 100).toFixed(0)}%`;
  if (pattern.includes("$") || pattern.toLowerCase().includes("usd")) return `$${value.toFixed(2)}`;
  const decimals = (pattern.split(".")[1] || "").replace(/[^0#]/g, "").length;
  return value.toFixed(decimals);
}

export function displayValue(value: CalcValue, format?: string) {
  if (isError(value)) return value.error;
  if (format === "currency" && typeof value === "number") return `$${value.toFixed(2)}`;
  if (format === "percent" && typeof value === "number") return `${(value * 100).toFixed(1)}%`;
  if (format === "date" && typeof value === "number") return new Date((value - 25569) * 86400000).toISOString().slice(0, 10);
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(value ?? "");
}
