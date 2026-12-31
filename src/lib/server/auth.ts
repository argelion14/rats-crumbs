import type { User } from '#lib/types.ts';
import type { Cookies } from '@sveltejs/kit';
import { createHash, randomBytes } from 'node:crypto';
import { db } from './db.ts';

const COOKIE = 'sesion';
const SESSION_DAYS = 90;
const MINUTE = 60_000;

const sha = (token: string) => createHash('sha256').update(token).digest('hex');

const WINDOW = 15 * MINUTE;
const MAX_PER_USER = 10;
const MAX_PER_IP = 40;
const attempts = new Map<string, number[]>();

export const TOO_MANY = 'Demasiados intentos. Espera 15 minutos y vuelve a probar.';

/**
 * Cuenta un intento por usuario y otro por dirección. Devuelve null si ya hay demasiados en 15 minutos y, si no,
 * una función que lo retira cuando la contraseña era buena. Se cuenta antes de comprobarla: si no, muchas
 * peticiones a la vez se saltarían el límite.
 */
export function takeAttempt(ip: string, name: string, now = Date.now()) {
	for (const [key, times] of attempts) if (now - times.at(-1)! >= WINDOW) attempts.delete(key);
	const user = `${ip} ${name.trim().toLowerCase().slice(0, 60)}`;
	const recent = (key: string) => (attempts.get(key) ?? []).filter((at) => now - at < WINDOW);
	const [byUser, byIp] = [recent(user), recent(ip)];
	if (byUser.length >= MAX_PER_USER || byIp.length >= MAX_PER_IP) return null;
	attempts.set(user, [...byUser, now]);
	attempts.set(ip, [...byIp, now]);
	return () => {
		attempts.delete(user);
		// Los fallos con otros usuarios siguen contando: un lector no puede ponerlos a cero entrando con el suyo.
		const left = attempts.get(ip) ?? [];
		left.splice(left.indexOf(now), 1);
		if (!left.length) attempts.delete(ip);
	};
}

export function startSession(user: User, cookies: Cookies, request: Request) {
	const token = randomBytes(32).toString('base64url');
	const maxAge = SESSION_DAYS * 86_400;
	const now = Date.now();
	db().prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
	db()
		.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
		.run(sha(token), user.id, now + maxAge * 1000);
	db().prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now, user.id);
	cookies.set(COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		// En la red de casa se entra por http, y el navegador descartaría una cookie "secure".
		secure: request.headers.get('origin')?.startsWith('https://') ?? false,
		maxAge
	});
}

/** Quién abre la página. Se mira en cada petición: desactivar a alguien tiene efecto al momento. */
export function currentUser(cookies: Cookies, now = Date.now()): User | null {
	const token = cookies.get(COOKIE);
	if (!token) return null;
	const row = db()
		.prepare(
			`SELECT u.id, u.name, u.role, u.last_seen AS seen FROM sessions s JOIN users u ON u.id = s.user_id
			 WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`
		)
		.get(sha(token), now) as (User & { seen: number | null }) | undefined;
	if (!row) return null;
	const { seen, ...user } = row;
	if (now - (seen ?? 0) > 5 * MINUTE) db().prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now, user.id);
	return user;
}

export function endSession(cookies: Cookies) {
	const token = cookies.get(COOKIE);
	if (token) db().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
	cookies.delete(COOKIE, { path: '/' });
}
