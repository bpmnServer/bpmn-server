// Versions and ranges, as a manifest gives them (semver): `1.2.3`, `^1.2.0`, `~1.2.0`, `>=1.0.0 <2.0.0`, `1.x`, `*`,
// and `||` between alternatives. Enough for the framework's and the host services' versions; no dependency.

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** [major, minor, patch, prerelease] of a version, or null. */
export function parse(v) {
  const m = VERSION.exec(String(v).trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] || ''] : null;
}

/** -1, 0 or 1; a prerelease is below its release. */
export function compare(a, b) {
  const x = parse(a), y = parse(b);
  if (!x || !y) throw new Error(`not a version: ${!x ? a : b}`);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  if (x[3] === y[3]) return 0;
  if (!x[3]) return 1;
  if (!y[3]) return -1;
  return x[3] < y[3] ? -1 : 1;
}

/** A partial version (`1`, `1.2`, `1.x`) as its lowest version and which parts were given. */
function partial(p) {
  const parts = String(p).replace(/^v/, '').split('.');
  const nums = parts.map((n) => (/^[x*X]$/.test(n) || n === '' ? null : n));
  const given = nums.findIndex((n) => n === null);
  const count = given < 0 ? Math.min(3, nums.length) : given;
  const base = [0, 1, 2].map((i) => (i < count ? Number(String(nums[i]).split('-')[0]) : 0));
  const pre = count === 3 && String(nums[2]).includes('-') ? String(nums[2]).slice(String(nums[2]).indexOf('-')) : '';
  if (base.some((n) => Number.isNaN(n))) throw new Error(`not a version: ${p}`);
  return { v: `${base.join('.')}${pre}`, count, base };
}
const bump = (base, i) => base.map((n, k) => (k < i ? n : k === i ? n + 1 : 0)).join('.');

/** One comparator set ("^1.2.0", ">=1 <2") as tests of a version. */
function comparators(set) {
  const out = [];
  for (const tok of set.trim().split(/\s+/).filter(Boolean)) {
    if (tok === '*' || /^[xX*]$/.test(tok)) continue;
    const m = /^(\^|~|>=|<=|>|<|=)?(.+)$/.exec(tok);
    const op = m[1] || '', p = partial(m[2]);
    if (op === '^') {
      const i = p.base[0] > 0 || p.count < 2 ? 0 : p.base[1] > 0 || p.count < 3 ? 1 : 2;
      out.push((v) => compare(v, p.v) >= 0 && compare(v, bump(p.base, i)) < 0);
    } else if (op === '~') {
      const i = p.count < 2 ? 0 : 1;
      out.push((v) => compare(v, p.v) >= 0 && compare(v, bump(p.base, i)) < 0);
    } else if (op === '>=') out.push((v) => compare(v, p.v) >= 0);
    else if (op === '>') out.push((v) => (p.count < 3 ? compare(v, bump(p.base, p.count - 1)) >= 0 : compare(v, p.v) > 0));
    else if (op === '<=') out.push((v) => (p.count < 3 ? compare(v, bump(p.base, p.count - 1)) < 0 : compare(v, p.v) <= 0));
    else if (op === '<') out.push((v) => compare(v, p.v) < 0);
    else if (p.count < 3) out.push((v) => compare(v, p.v) >= 0 && compare(v, bump(p.base, p.count - 1)) < 0);
    else out.push((v) => compare(v, p.v) === 0);
  }
  return out;
}

/** Whether `version` is in `range`. A prerelease matches only a range that names a prerelease of the same version. */
export function satisfies(version, range) {
  const v = parse(version);
  if (!v) return false;
  return String(range).split('||').some((set) => {
    const tests = comparators(set);
    if (v[3] && !/-/.test(set)) return false;
    return tests.every((t) => t(version));
  });
}

/** Whether `range` is a range this module reads. */
export function validRange(range) {
  try { String(range).split('||').forEach(comparators); return String(range).trim() !== ''; } catch { return false; }
}
