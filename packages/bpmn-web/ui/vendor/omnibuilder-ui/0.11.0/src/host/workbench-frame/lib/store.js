// What the frame remembers in this browser (localStorage), under "mde-wb:". Storage may be unavailable (a private
// window, a policy): then nothing is remembered and nothing fails.
const PREFIX = "mde-wb:";

export function load(key, fallback = null) {
  try {
    const text = localStorage.getItem(PREFIX + key);
    return text === null ? fallback : JSON.parse(text);
  } catch { return fallback; }
}

export function save(key, value) {
  try {
    if (value === undefined || value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* not remembered */ }
}
