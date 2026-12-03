/** Minimal parser for Valve KeyValues text (.vdf / .acf). Keys are lower-cased. */
export type VdfNode = { [key: string]: string | VdfNode };

export function parseVdf(text: string): VdfNode {
  let i = 0;
  const n = text.length;

  function skip(): void {
    while (i < n) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '﻿') i++;
      else if (c === '/' && text[i + 1] === '/') {
        while (i < n && text[i] !== '\n') i++;
      } else break;
    }
  }

  function token(): string | null {
    skip();
    if (i >= n) return null;
    const c = text[i];
    if (c === '{' || c === '}') {
      i++;
      return c;
    }
    if (c === '"') {
      i++;
      let out = '';
      while (i < n && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < n) {
          const e = text[i + 1];
          out += e === 'n' ? '\n' : e === 't' ? '\t' : e;
          i += 2;
        } else out += text[i++];
      }
      i++;
      return out;
    }
    let out = '';
    while (i < n && !/[\s{}"]/.test(text[i])) out += text[i++];
    return out;
  }

  function block(): VdfNode {
    const node: VdfNode = {};
    for (;;) {
      const k = token();
      if (k === null || k === '}') return node;
      const v = token();
      if (v === null) return node;
      // skip conditionals like [$WIN32]
      skip();
      if (text[i] === '[') {
        while (i < n && text[i] !== ']') i++;
        i++;
      }
      node[k.toLowerCase()] = v === '{' ? block() : v;
    }
  }

  return block();
}

export function child(node: VdfNode | string | undefined, key: string): VdfNode | undefined {
  if (!node || typeof node === 'string') return undefined;
  const v = node[key.toLowerCase()];
  return typeof v === 'object' ? v : undefined;
}

export function str(node: VdfNode | string | undefined, key: string): string | undefined {
  if (!node || typeof node === 'string') return undefined;
  const v = node[key.toLowerCase()];
  return typeof v === 'string' ? v : undefined;
}
