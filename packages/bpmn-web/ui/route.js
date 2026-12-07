// Where a page is (#<name>?<params>) and going elsewhere: the shell's (shell.js) and the page builder's (page/), so a
// page module (pages/*.js) works in either. The shell sets how a name it does not know falls back (setRouteResolver).

let resolver = null;
/** The page and its params in the hash (#catalog?model=x). */
export function hashRoute(fallback = '') {
  const [name, query] = (location.hash.slice(1) || fallback).split('?');
  return { name, params: Object.fromEntries(new URLSearchParams(query ?? '')) };
}
export function setRouteResolver(fn) { resolver = fn; }
export function route() { return resolver ? resolver() : hashRoute(); }
/** Goes to a page with its params (replacing them). */
export function go(name, params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '')).toString();
  location.hash = name + (q ? '?' + q : '');
}
