import type { OPENUI_LIBRARY } from "./openui-library.js";

export type StatementName = keyof typeof OPENUI_LIBRARY;

export interface StatementSpec {
  readonly args: readonly string[];
  readonly required: number;

  readonly desc?: string;
  
  readonly childArg?: string;
}

export interface GapNode {
  readonly name: string;
  readonly props?: Record<string, unknown>;
}

export type Vocabulary = Readonly<Record<string, StatementSpec>>;

export interface StatementNode {
  type: "node";
  name: string;
  props: Record<string, unknown>;
  key: string;
}

export interface ParsedDocument {
  root: StatementNode | null;
  unknown: string[];
  dropped: number;
}

export function isStatementNode(value: unknown): value is StatementNode {
  return (
    !!value &&
    typeof value === "object" &&
    (value as StatementNode).type === "node"
  );
}
