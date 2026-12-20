#!/usr/bin/env node
/*
 * Spektra · generátor tmavého režimu.
 * Z existujúceho CSS odvodí tmavé varianty farieb (zachová odtieň, stmaví plochy, zosvetlí text a čiary)
 * a vypíše ich ako pravidlá html[data-theme="dark"] … v @media screen. Tlač ostáva svetlá.
 *
 *   node tools/dark-theme.cjs vstup.css > tmavy.css
 *   node tools/dark-theme.cjs --exclude "report|page|preview" vstup.css
 *
 * Pravidlá, ktorých selektor zodpovedá --exclude (napr. dokumenty a PDF náhľady), sa vynechajú.
 * Výstup je deterministický, takže ho možno overiť testom, že je aktuálny.
 */
'use strict';
const fs = require('node:fs');

const NAMED = { white: '#ffffff', black: '#000000' };
const PREFIX = 'html[data-theme="dark"]';

function parseColor(token) {
  const t = token.toLowerCase();
  if (NAMED[t]) return parseColor(NAMED[t]);
  let m = t.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  m = t.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  return null;
}
function toHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}
function fromHsl({ h, s, l }, a) {
  const k = n => (n + h / 30) % 12, f = n => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  const hex = v => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + hex(f(0)) + hex(f(8)) + hex(f(4)) + (a < 1 ? hex(a) : '');
}
/** role: 'surface' (pozadia), 'text' (písmo), 'line' (okraje). Vráti null, ak farbu netreba meniť. */
function darken(token, role) {
  const c = parseColor(token);
  if (!c || c.a === 0) return null;
  const { h, s, l } = toHsl(c);
  if (role === 'surface') {
    if (l < 0.75) return null; // farebné tlačidlá, udalosti v kalendári a tmavé plochy ostávajú
    // Karty (biele) sú o niečo svetlejšie než pozadie stránky, ako v tmavých rozhraniach býva zvykom.
    const neutral = s < 0.12;
    return fromHsl({ h: neutral ? 210 : h, s: neutral ? 0.22 : Math.min(s, 0.45) * 0.55, l: Math.max(0.085, 0.165 - (1 - l) * 1.0) }, c.a);
  }
  if (role === 'line') {
    if (l < 0.7) return null;
    const neutral = s < 0.12;
    return fromHsl({ h: neutral ? 210 : h, s: neutral ? 0.16 : Math.min(s, 0.3) * 0.5, l: 0.25 + (1 - l) * 0.3 }, c.a);
  }
  if (l > 0.55 || (s > 0.55 && l > 0.3)) return null; // svetlý text na farbe a výrazné akcenty ostávajú
  return fromHsl({ h, s: Math.min(s, 0.5) * 0.7, l: 0.93 - l * 0.45 }, c.a);
}
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;
function roleOf(prop, name) {
  if (prop.startsWith('--')) {
    if (/bg|paper|surface|soft|panel|card|pink|light|background/i.test(name)) return 'surface';
    if (/line|border|rule/i.test(name)) return 'line';
    if (/ink|text|muted|fg|^--t$|^--m$|dark/i.test(name)) return 'text';
    return null;
  }
  if (prop === 'background' || prop === 'background-color' || prop === 'background-image') return 'surface';
  if (prop === 'color' || prop === '-webkit-text-fill-color' || prop === 'caret-color') return 'text';
  if (/^border(-(top|right|bottom|left))?(-color)?$/.test(prop) || prop === 'outline-color' || prop === 'column-rule-color') return 'line';
  return null;
}
function convertDeclarations(body) {
  const out = [];
  for (const decl of body.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim().toLowerCase(), value = decl.slice(i + 1).trim();
    const role = roleOf(prop, prop);
    if (!role || /url\(/i.test(value)) continue;
    let changed = false;
    const next = value.replace(COLOR, token => { const d = darken(token, role); if (d) { changed = true; return d; } return token; });
    if (changed) out.push(`${prop}:${next}`);
  }
  return out.join(';');
}
function prefixSelector(sel) {
  return sel.split(',').map(s => {
    s = s.trim();
    if (!s) return s;
    if (/^:root\b/.test(s)) return PREFIX + s.slice(5);
    if (/^html\b/.test(s)) return PREFIX + s.slice(4);
    // :where() nepridáva váhu, takže tmavá verzia nahradí len rovnako konkrétne pravidlo a stavy (.active, :hover) fungujú ďalej.
    return `:where(${PREFIX}) ${s}`;
  }).join(',');
}
/** Prejde CSS po blokoch; @media print a @keyframes vynechá, ostatné @media zachová. */
function walk(css, exclude, out, depth = 0) {
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const head = css.slice(i, open).replace(/\/\*[\s\S]*?\*\//g, '').trim();
    let level = 1, j = open + 1;
    while (j < css.length && level) { if (css[j] === '{') level++; else if (css[j] === '}') level--; j++; }
    const body = css.slice(open + 1, j - 1);
    i = j;
    if (head.startsWith('@')) {
      if (/^@media\b/.test(head) && !/\bprint\b/.test(head) && !/prefers-color-scheme/.test(head)) {
        const inner = []; walk(body, exclude, inner, depth + 1);
        if (inner.length) out.push(`${head}{${inner.join('\n')}}`);
      }
      continue;
    }
    if (!head || /data-theme/.test(head) || (exclude && exclude.test(head))) continue; // ručné tmavé pravidlá ostávajú v pôvodnom CSS
    const decls = convertDeclarations(body);
    if (decls) out.push(`${prefixSelector(head)}{${decls}}`);
  }
  return out;
}
function generate(css, { exclude, header = '' } = {}) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = walk(css, exclude ? new RegExp(exclude, 'i') : null, []);
  return `/* Vygenerované nástrojom tools/dark-theme.cjs – neupravujte ručne. ${header}*/\n@media screen{\n${PREFIX}{color-scheme:dark}\n${rules.join('\n')}\n}\n`;
}
module.exports = { generate, darken };
if (require.main === module) {
  const args = process.argv.slice(2); let exclude;
  const k = args.indexOf('--exclude'); if (k >= 0) { exclude = args[k + 1]; args.splice(k, 2); }
  const file = args[0];
  if (!file) { console.error('Použitie: node tools/dark-theme.cjs [--exclude regex] vstup.css'); process.exit(2); }
  let css = fs.readFileSync(file, 'utf8');
  if (/\.html?$/.test(file)) css = (css.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || []).map(s => s.replace(/<\/?style[^>]*>/gi, '')).join('\n');
  process.stdout.write(generate(css, { exclude }));
}
