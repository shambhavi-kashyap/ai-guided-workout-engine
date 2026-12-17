import { OPENUI_LIBRARY } from "./openui-library.js";
import type { Vocabulary, StatementNode, ParsedDocument } from "./openui-model.js";

type Value =
  | { k: "str"; v: string }
  | { k: "num"; v: number }
  | { k: "bool"; v: boolean }
  | { k: "null" }
  | { k: "arr"; v: Value[] }
  | { k: "obj"; v: Record<string, Value> }
  | { k: "ref"; v: string }
  | { k: "call"; name: string; args: Value[] };


type Punct = "(" | ")" | "[" | "]" | "{" | "}" | "," | ":" | "=";

type Token =
  | { t: "ident"; v: string }
  | { t: "str"; v: string }
  | { t: "num"; v: number }
  | { t: "punct"; v: Punct };

const PUNCT = new Set<string>(["(", ")", "[", "]", "{", "}", ",", ":", "="]);

class Bail extends Error {
  constructor(readonly why: string) {
    super(why);
  }
}

const bail = (why = "unexpected token"): never => {
  throw new Bail(why);
};

function lex(line: string): Token[] {
  const out: Token[] = [];
  let i = 0;

  while (i < line.length) {
    const c = line[i]!;

    if (c === " " || c === "\t" || c === "\r") {
      i += 1;
      continue;
    }

    if (PUNCT.has(c)) {
      out.push({ t: "punct", v: c as Punct });
      i += 1;
      continue;
    }

    if (c === '"' || c === "'") {
      const quote = c;
      let s = "";
      let closed = false;
      i += 1;
      while (i < line.length) {
        const ch = line[i]!;
      
        if (ch === "\\" && i + 1 < line.length) {
          const esc = line[i + 1]!;
          s += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
          i += 2;
          continue;
        }
        if (ch === quote) {
          closed = true;
          i += 1;
          break;
        }
        s += ch;
        i += 1;
      }
     
      if (!closed) bail("unterminated string");
      out.push({ t: "str", v: s });
      continue;
    }

    if (c === "-" || (c >= "0" && c <= "9")) {
      let j = i + 1;
      while (j < line.length && /[0-9._eE+-]/.test(line[j]!)) j += 1;
      const n = Number(line.slice(i, j));
      if (!Number.isFinite(n)) bail("bad number");
      out.push({ t: "num", v: n });
      i = j;
      continue;
    }


    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < line.length && /[A-Za-z0-9_$.]/.test(line[j]!)) j += 1;
      out.push({ t: "ident", v: line.slice(i, j) });
      i = j;
      continue;
    }

    bail(`stray character ${JSON.stringify(c)}`);
  }

  return out;
}

class Cursor {
  private i = 0;

  constructor(private readonly toks: readonly Token[]) {}

  next(): Token {
    const t = this.toks[this.i];
    if (!t) bail("ends mid-statement");
    this.i += 1;
    return t!;
  }

  atPunct(v: Punct): boolean {
    const t = this.toks[this.i];
    return !!t && t.t === "punct" && t.v === v;
  }

  eatPunct(v: Punct): void {
    const t = this.next();
    if (t.t !== "punct" || t.v !== v) bail(`expected "${v}"`);
  }

  done(): boolean {
    return this.i >= this.toks.length;
  }
}

function parseList(c: Cursor, close: Punct): Value[] {
  const items: Value[] = [];
  if (!c.atPunct(close)) {
    for (;;) {
      items.push(parseValue(c));
      if (!c.atPunct(",")) break;
      c.eatPunct(",");
      if (c.atPunct(close)) break;
    }
  }
  c.eatPunct(close);
  return items;
}

function parseValue(c: Cursor): Value {
  const t = c.next();

  if (t.t === "str") return { k: "str", v: t.v };
  if (t.t === "num") return { k: "num", v: t.v };

  if (t.t === "punct" && t.v === "[") {
    return { k: "arr", v: parseList(c, "]") };
  }

  if (t.t === "punct" && t.v === "{") {
    const obj: Record<string, Value> = {};
    if (!c.atPunct("}")) {
      for (;;) {
        const key = c.next();
        if (key.t !== "ident" && key.t !== "str") bail("bad object key");
        c.eatPunct(":");
        obj[key.v as string] = parseValue(c);
        if (!c.atPunct(",")) break;
        c.eatPunct(",");
        if (c.atPunct("}")) break;
      }
    }
    c.eatPunct("}");
    return { k: "obj", v: obj };
  }

  if (t.t === "ident") {
    if (t.v === "true") return { k: "bool", v: true };
    if (t.v === "false") return { k: "bool", v: false };
    if (t.v === "null") return { k: "null" };
    if (c.atPunct("(")) {
      c.eatPunct("(");
      return { k: "call", name: t.v, args: parseList(c, ")") };
    }
    return { k: "ref", v: t.v };
  }

  return bail();
}

interface Stmt {
  id: string;
  value: Value;
}

function parseLineOrWhy(line: string): Stmt | string {
  try {
    const toks = lex(line);
    if (toks.length === 0) return "empty";
    const c = new Cursor(toks);
    const id = c.next();
    if (id.t !== "ident") return "no statement head";
    c.eatPunct("=");
    const value = parseValue(c);
    if (!c.done()) return "tokens after the statement";

    return { id: id.v, value };
  } catch (error) {
    return error instanceof Bail ? error.why : "threw";
  }
}

function parseLine(line: string): Stmt | null {
  const out = parseLineOrWhy(line);
  return typeof out === "string" ? null : out;
}

const LINE_CACHE = new Map<string, Stmt | null>();
const LINE_CACHE_MAX = 600;

function parseLineCached(line: string): Stmt | null {
  const hit = LINE_CACHE.get(line);
  if (hit !== undefined) {
  
    LINE_CACHE.delete(line);
    LINE_CACHE.set(line, hit);
    return hit;
  }
  const stmt = parseLine(line);
  if (LINE_CACHE.size >= LINE_CACHE_MAX) {
    const oldest = LINE_CACHE.keys().next().value;
    if (oldest !== undefined) LINE_CACHE.delete(oldest);
  }
  LINE_CACHE.set(line, stmt);
  return stmt;
}

function tailIndex(code: string, lines: readonly string[]): number {
  return code.endsWith("\n") ? -1 : lines.length - 1;
}

export function bindsBareRef(line: string): boolean {
  return parseLineCached(line.trim())?.value.k === "ref";
}

export function linesById(code: string): Map<string, string> {
  const out = new Map<string, string>();
  const lines = code.split("\n");
  const tailAt = tailIndex(code, lines);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim();
    if (line.length === 0) continue;
    const stmt = parseLineCached(line);
    if (!stmt) continue;
    if (i === tailAt && stmt.value.k === "ref" && out.has(stmt.id)) continue;
    out.set(stmt.id, line);
  }
  return out;
}

export function statementWrites(code: string, id: string): number {
  const lines = code.split("\n");
  const tailAt = tailIndex(code, lines);
  let writes = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim();
    if (line.length === 0) continue;
    const stmt = parseLineCached(line);
    if (stmt?.id !== id) continue;
    if (i === tailAt && stmt.value.k === "ref" && writes > 0) continue;
    writes += 1;
  }
  return writes;
}

const MAX_DEPTH = 24;

const NODE_CACHE = new WeakMap<Value, StatementNode>();


function sameProps(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  return (
    keysA.length === keysB.length &&
    keysA.every((k) => {
      return Object.is(a[k], b[k]);
    })
  );
}

function materialize(
  value: Value,
  stmts: Map<string, Value>,
  seen: Set<string>,
  key: string,
  depth: number,
  unknown: Set<string>,
  library: Vocabulary,
): unknown {
  if (depth > MAX_DEPTH) return null;

  switch (value.k) {
    case "str":
    case "num":
    case "bool":
      return value.v;

    case "null":
      return null;

    case "arr":
      return value.v.map((item, i) => {
        return materialize(
          item,
          stmts,
          seen,
          `${key}.${i}`,
          depth + 1,
          unknown,
          library,
        );
      });

    case "obj": {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value.v)) {
        out[k] = materialize(
          v,
          stmts,
          seen,
          `${key}.${k}`,
          depth + 1,
          unknown,
          library,
        );
      }
      return out;
    }

    case "ref": {
      const target = stmts.get(value.v);
      if (!target || seen.has(value.v)) return null;
      seen.add(value.v);
    
      const out = materialize(
        target,
        stmts,
        seen,
        value.v,
        depth + 1,
        unknown,
        library,
      );
      seen.delete(value.v);
      return out;
    }

    case "call": {
     
      const spec = library[value.name];
      if (!spec) {
        unknown.add(value.name);
        return null;
      }
      const props: Record<string, unknown> = {};

      spec.args.forEach((argName, i) => {
        const arg = value.args[i];
        if (arg === undefined) return;
        props[argName] = materialize(
          arg,
          stmts,
          seen,
          `${key}.${argName}`,
          depth + 1,
          unknown,
          library,
        );
      });
     
      const cached = NODE_CACHE.get(value);
      if (cached && cached.key === key && sameProps(cached.props, props)) {
        return cached;
      }
      const node: StatementNode = {
        type: "node",
        name: value.name,
        props,
        key,
      } satisfies StatementNode;
      NODE_CACHE.set(value, node);
      return node;
    }
  }
}

const isNode = (v: unknown): v is StatementNode => {
  return !!v && typeof v === "object" && (v as StatementNode).type === "node";
};


export function parseDocument(
  code: string,
  library: Vocabulary = OPENUI_LIBRARY,
): ParsedDocument {
  const stmts = new Map<string, Value>();
  let first: string | null = null;
  let dropped = 0;

  const lines = code.split("\n");
  const tailAt = tailIndex(code, lines);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim();
    if (line.length === 0) continue;
    const stmt = parseLineCached(line);
    if (!stmt) {
      dropped += 1;
      continue;
    }
    if (i === tailAt && stmt.value.k === "ref" && stmts.has(stmt.id)) continue;
    stmts.set(stmt.id, stmt.value);
    if (first === null) first = stmt.id;
  }

  const entryId = stmts.has("root") ? "root" : first;
  if (entryId === null) return { root: null, unknown: [], dropped };

  const unknown = new Set<string>();
  const out = materialize(
    stmts.get(entryId)!,
    stmts,
    new Set([entryId]),
    entryId,
    0,
    unknown,
    library,
  );

  return { root: isNode(out) ? out : null, unknown: [...unknown], dropped };
}

export const statementIdOf = (line: string): string | null => {
  return parseLineCached(line.trim())?.id ?? null;
};

export const statementCallOf = (line: string): string | null => {
  const value = parseLineCached(line.trim())?.value;
  return value?.k === "call" ? value.name : null;
};

export type LangArg =
  | { k: "str"; v: string }
  | { k: "num"; v: number }
  | { k: "bool"; v: boolean }
  | { k: "null" }
  | { k: "ref"; v: string }
  | { k: "list"; v: LangArg[] };

function asArg(value: Value): LangArg | null {
  switch (value.k) {
    case "str":
      return { k: "str", v: value.v };
    case "num":
      return { k: "num", v: value.v };
    case "bool":
      return { k: "bool", v: value.v };
    case "null":
      return { k: "null" };
    case "ref":
      return { k: "ref", v: value.v };
    case "arr": {
      const items = value.v.map(asArg);

      return items.every((item): item is LangArg => {
        return item !== null;
      })
        ? { k: "list", v: items }
        : null;
    }
    default:

      return null;
  }
}

export function callArgsOf(
  line: string,
): { name: string; args: (LangArg | null)[] } | null {
  const value = parseLineCached(line.trim())?.value;
  if (value?.k !== "call") {
    return null;
  }
  return { name: value.name, args: value.args.map(asArg) };
}

export function reachableStatements(code: string): Set<string> | null {
  const stmts = new Map<string, Value>();
  const lines = code.split("\n");
  const tailAt = tailIndex(code, lines);
  for (let i = 0; i < lines.length; i += 1) {
    const stmt = parseLineCached(lines[i]!.trim());
 
    if (!stmt) continue;
    if (i === tailAt && stmt.value.k === "ref" && stmts.has(stmt.id)) continue;
    stmts.set(stmt.id, stmt.value);
  }

  const entry = stmts.get("root");
  if (entry === undefined) {
    return null;
  }

  const reached = new Set<string>(["root"]);
  const pending: Value[] = [entry];
  while (pending.length > 0) {
    const value = pending.pop() as Value;
    switch (value.k) {
      case "ref": {
        if (!reached.has(value.v)) {
          reached.add(value.v);
          const target = stmts.get(value.v);
          if (target !== undefined) {
            pending.push(target);
          }
        }
        break;
      }
      case "arr":
        pending.push(...value.v);
        break;
      case "obj":
        pending.push(...Object.values(value.v));
        break;
      case "call":
        pending.push(...value.args);
        break;
      default:
        break;
    }
  }
  return reached;
}
