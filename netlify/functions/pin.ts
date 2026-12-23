// PIN hashing + session tokens (Web Crypto; runs in Netlify Functions and Node 20+).

export interface PinConfig {
  enabled: boolean;
  salt?: string;
  hash?: string;
  sessions?: string[];
  updatedAt?: string | null;
}

const ITERATIONS = 120_000;
const MAX_SESSIONS = 20;

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function randomHex(bytes = 16): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4}$/.test(pin);
}

export async function hashPin(pin: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: fromHex(saltHex) as BufferSource, iterations: ITERATIONS },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPin(pin: string, config: PinConfig): Promise<boolean> {
  if (!config.enabled || !config.salt || !config.hash) return false;
  const h = await hashPin(pin, config.salt);
  return timingSafeEqual(h, config.hash);
}

export async function createPinConfig(pin: string): Promise<PinConfig> {
  const salt = randomHex(16);
  return { enabled: true, salt, hash: await hashPin(pin, salt), sessions: [], updatedAt: new Date().toISOString() };
}

export async function issueSession(config: PinConfig): Promise<{ token: string; config: PinConfig }> {
  const token = randomHex(32);
  const hashed = await sha256Hex(token);
  const sessions = [...(config.sessions ?? []), hashed].slice(-MAX_SESSIONS);
  return { token, config: { ...config, sessions } };
}

export async function isValidSession(token: string | null, config: PinConfig): Promise<boolean> {
  if (!token) return false;
  const hashed = await sha256Hex(token);
  return (config.sessions ?? []).some((s) => timingSafeEqual(s, hashed));
}

export async function revokeSession(token: string | null, config: PinConfig): Promise<PinConfig> {
  if (!token) return config;
  const hashed = await sha256Hex(token);
  return { ...config, sessions: (config.sessions ?? []).filter((s) => !timingSafeEqual(s, hashed)) };
}
