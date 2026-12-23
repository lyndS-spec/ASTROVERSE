// Small helpers shared by the public API and the admin API.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}
export const bad = (message) => new HttpError(400, message);
export const notFound = (message = "Not found") => new HttpError(404, message);

// Trim, collapse whitespace and check the length of a text field.
export function str(value, name, min, max) {
  if (typeof value !== "string") throw bad(`${name} must be text`);
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < min || text.length > max) throw bad(`${name} must be ${min} to ${max} characters`);
  return text;
}

export function arr(value, name, max) {
  if (!Array.isArray(value) || value.length > max) throw bad(`${name} must be a list of at most ${max} items`);
  return value;
}

export function id(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw notFound();
  return n;
}

// Remembers recent hits per key (an IP address). In memory, so it resets when the server restarts.
export function makeLimiter(max, windowMs) {
  const hits = new Map();
  const recent = (key) => {
    const now = Date.now();
    const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
    list.length ? hits.set(key, list) : hits.delete(key);
    return list;
  };
  return {
    full: (key) => recent(key).length >= max,
    add: (key) => hits.set(key, [...recent(key), Date.now()]),
  };
}

export function rateLimit(max, windowMs, message = "Too many requests. Try again later.") {
  const limiter = makeLimiter(max, windowMs);
  return (req, res, next) => {
    if (limiter.full(req.ip)) return res.status(429).json({ error: message });
    limiter.add(req.ip);
    next();
  };
}
