import type { Cookies } from '@sveltejs/kit';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.ts';

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const COOKIE = 'sesion';
const SESSION_DAYS = 90;
export const MIN_PASSWORD = 10;

const sha = (token: string) => createHash('sha256').update(token).digest('hex');

export function hasPassword() {
	return !!db().prepare(`SELECT 1 FROM settings WHERE key = 'password'`).get();
}

/** Guarda la primera contraseña. Devuelve false si ya había una. */
export async function createPassword(password: string) {
	const salt = randomBytes(16);
	const hash = await derive(password, salt, 64);
	const value = `${salt.toString('hex')}:${hash.toString('hex')}`;
	return (
		db().prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('password', ?)`).run(value)
			.changes === 1
	);
}

export async function checkPassword(password: string) {
	const row = db().prepare(`SELECT value FROM settings WHERE key = 'password'`).get() as
		| { value: string }
		| undefined;
	if (!row) return false;
	const [salt, hash] = row.value.split(':').map((part) => Buffer.from(part, 'hex'));
	return timingSafeEqual(await derive(password, salt, 64), hash);
}

const WINDOW = 15 * 60_000;
const MAX_ATTEMPTS = 10;
const attempts = new Map<string, number[]>();

/** Cuenta un intento de entrada. Devuelve false cuando hay demasiados en 15 minutos. */
export function allowAttempt(ip: string, now = Date.now()) {
	const recent = (attempts.get(ip) ?? []).filter((at) => now - at < WINDOW);
	const allowed = recent.length < MAX_ATTEMPTS;
	if (allowed) recent.push(now);
	attempts.set(ip, recent);
	return allowed;
}
export const clearAttempts = (ip: string) => attempts.delete(ip);

export function startSession(cookies: Cookies, request: Request) {
	const token = randomBytes(32).toString('base64url');
	const maxAge = SESSION_DAYS * 86_400;
	db().prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
	db().prepare('INSERT INTO sessions VALUES (?, ?)').run(sha(token), Date.now() + maxAge * 1000);
	cookies.set(COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		// En la red de casa se entra por http, y el navegador descartaría una cookie "secure".
		secure: request.headers.get('origin')?.startsWith('https://') ?? false,
		maxAge
	});
}

export function isLoggedIn(cookies: Cookies) {
	const token = cookies.get(COOKIE);
	if (!token) return false;
	return !!db()
		.prepare('SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?')
		.get(sha(token), Date.now());
}

export function endSession(cookies: Cookies) {
	const token = cookies.get(COOKIE);
	if (token) db().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
	cookies.delete(COOKIE, { path: '/' });
}
