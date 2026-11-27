// Safe calculator for Yuki Command. Recursive-descent parser — never uses eval/Function.
// Supports + - * / ^ %, parentheses, unary minus, constants (pi, e) and functions.

const FN = {
  sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10, exp: Math.exp,
};
const CONST = { pi: Math.PI, e: Math.E };

export function tokenize(src) {
  const s = String(src).toLowerCase().replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '');
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/);
      if (!m) throw new SyntaxError('bad number');
      out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
    }
    if (/[a-z]/.test(c)) {
      const m = s.slice(i).match(/^[a-z]+/)[0];
      if (m in FN) out.push({ t: 'fn', v: m });
      else if (m in CONST) out.push({ t: 'num', v: CONST[m] });
      else throw new SyntaxError('unknown name ' + m);
      i += m.length; continue;
    }
    if ('+-*/^%()'.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw new SyntaxError('unexpected ' + c);
  }
  return out;
}

export function evaluate(src) {
  const tk = tokenize(src);
  let p = 0;
  const peek = () => tk[p], eat = v => { if (tk[p]?.v === v) { p++; return true; } return false; };
  function expr() { let v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } }
  function term() { let v = unary(); for (;;) { if (eat('*')) v *= unary(); else if (eat('/')) { const d = unary(); if (d === 0) throw new RangeError('division by zero'); v /= d; } else return v; } }
  // Unary minus binds looser than ^ (so -3^2 = -9), exponent may itself be signed (2^-1 = 0.5).
  function unary() { if (eat('-')) return -unary(); if (eat('+')) return unary(); return power(); }
  function power() { const b = postfix(); if (eat('^')) return b ** unary(); return b; }
  function postfix() { let v = primary(); while (eat('%')) v /= 100; return v; }
  function primary() {
    const t = peek();
    if (!t) throw new SyntaxError('unexpected end');
    if (t.t === 'num') { p++; return t.v; }
    if (t.t === 'fn') { p++; if (!eat('(')) throw new SyntaxError('( expected'); const v = expr(); if (!eat(')')) throw new SyntaxError(') expected'); return FN[t.v](v); }
    if (eat('(')) { const v = expr(); if (!eat(')')) throw new SyntaxError(') expected'); return v; }
    throw new SyntaxError('unexpected ' + t.v);
  }
  const v = expr();
  if (p !== tk.length) throw new SyntaxError('unexpected ' + tk[p].v);
  if (!Number.isFinite(v)) throw new RangeError('not a finite number');
  return v;
}

/** Looks like maths (has a digit and an operator or function), so Command can offer a result. */
export function looksLikeMath(q) {
  const s = q.trim().toLowerCase();
  return /\d/.test(s) && (/[+\-*/^%×÷()]/.test(s) || /\b(sqrt|sin|cos|tan|ln|log|abs|round)\b/.test(s)) && !/\b(to|in)\b/.test(s);
}

export function format(n) {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return n.toLocaleString('en-US');
  const r = +n.toPrecision(12);
  return Math.abs(r) >= 1e15 || (Math.abs(r) < 1e-6 && r !== 0) ? r.toExponential(6) : String(r);
}
