// The raw colours in a style sheet: what a product's check finds outside the tokens (phase 1: no product's CSS has a
// raw colour; each takes them from the framework's --ui-color-* tokens). Plain functions, no DOM: a product's test
// imports this module from its copy of the framework and runs it over its own CSS.

const NAMED = ['white', 'black', 'red', 'green', 'blue', 'yellow', 'orange', 'purple', 'gray', 'grey', 'silver', 'navy', 'teal', 'maroon', 'olive', 'lime', 'aqua', 'fuchsia', 'pink', 'brown', 'gold', 'beige', 'ivory', 'tan', 'crimson', 'coral', 'salmon', 'khaki', 'indigo', 'violet', 'cyan', 'magenta', 'darkred', 'darkgreen', 'darkblue', 'lightgray', 'lightgrey', 'darkgray', 'darkgrey', 'whitesmoke', 'gainsboro', 'aliceblue', 'ghostwhite'];
const COLOR = new RegExp(String.raw`#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|\b(?:${NAMED.join('|')})\b`, 'g');

/**
 * Each raw colour in `css`, as { line, text, value }: a hex value, a colour function, or a named colour, in a
 * declaration's value. Comments, selectors, url(...) and the token definitions themselves (--ui-*) are left out;
 * `allowCustom` (a RegExp) leaves out other custom properties' definitions too (a product's own aliases while it
 * moves to the tokens).
 */
export function rawColors(css, { allowCustom = null } = {}) {
  const out = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  // declarations: property: value; inside braces (a selector is never read)
  const re = /([{;]\s*)([-\w]+)\s*:\s*([^;{}]*)/g;
  let m;
  while ((m = re.exec(text))) {
    const [, , prop, value] = m;
    if (prop.startsWith('--ui-')) continue;
    if (allowCustom && prop.startsWith('--') && allowCustom.test(prop)) continue;
    const clean = value.replace(/url\([^)]*\)/g, '').replace(/var\(--[\w-]+/g, '');
    for (const c of clean.matchAll(COLOR)) {
      const at = m.index + m[0].indexOf(value);
      out.push({ line: text.slice(0, at).split('\n').length, text: `${prop}: ${value.trim()}`, value: c[0].replace(/\($/, '(…)') });
    }
  }
  return out;
}
