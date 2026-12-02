/**
 * Hint ladder rules (D2). Hints are stored as newline-separated text on the problem,
 * at most three, and shown one at a time. Reading one never costs points.
 */
export const MAX_HINTS = 3;
export const MAX_HINT_LEN = 500;
export const HINT_SEP = String.fromCharCode(10);

/** Text -> every trimmed, non-empty line (the editor checks the count). */
export const splitHints = (text) => String(text || '').split(/\r?\n/).map((h) => h.trim()).filter(Boolean);

/** Text -> up to three hints. */
export const parseHints = (text) => splitHints(text).slice(0, MAX_HINTS);
