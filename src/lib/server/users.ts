import type { Reader, User } from '#lib/types.ts';
import { randomInt, timingSafeEqual } from 'node:crypto';
import { hashPassword, verifyPassword } from '../../../scripts/contrasena.js';
import { db, plain } from './db.ts';

export const MIN_PASSWORD = 10;
const MAX_PASSWORD = 200;

/** Fallo previsto, con un mensaje para mostrar. */
export class UserError extends Error {}

type Row = User & { password: string; active: number };

const adminExists = () => !!db().prepare(`SELECT 1 FROM users WHERE role = 'admin'`).get();
const oldPassword = () =>
	db().prepare(`SELECT value FROM settings WHERE key = 'password'`).pluck().get() as string | undefined;

/**
 * setup: diario nuevo, falta crear el administrador. adopt: viene de cuando solo había una contraseña y falta
 * elegir el nombre de usuario. ready: lo normal.
 */
export const accessState = () => (adminExists() ? 'ready' : oldPassword() ? 'adopt' : 'setup');

export function checkName(name: string) {
	const clean = name.normalize('NFC').trim();
	if (!/^[\p{L}\p{N}._-]{2,30}$/u.test(clean))
		throw new UserError('El nombre de usuario lleva de 2 a 30 letras, números, puntos o guiones, sin espacios.');
	return clean;
}

export function checkNewPassword(password: string, repeat: string) {
	if (password.length < MIN_PASSWORD) throw new UserError(`La contraseña necesita al menos ${MIN_PASSWORD} caracteres.`);
	if (password.length > MAX_PASSWORD) throw new UserError(`La contraseña puede tener ${MAX_PASSWORD} caracteres como mucho.`);
	if (password !== repeat) throw new UserError('Las contraseñas no coinciden.');
	return password;
}

function insert(name: string, role: User['role'], hash: string): User {
	const { changes, lastInsertRowid } = db()
		.prepare('INSERT OR IGNORE INTO users (name, key, role, password, created_at) VALUES (?, ?, ?, ?, ?)')
		.run(name, plain(name), role, hash, Date.now());
	if (!changes) throw new UserError(role === 'admin' ? 'El administrador ya está creado.' : `Ya hay un usuario «${name}».`);
	return { id: Number(lastInsertRowid), name, role };
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let setupCode: string | null = null;

/** Sin administrador, cualquiera de la red podría crearlo: el código solo lo ve quien puede leer los registros. */
export function startSetup() {
	if (accessState() !== 'setup') return;
	setupCode = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
	console.log(`\nCódigo para crear el administrador: ${setupCode.slice(0, 4)}-${setupCode.slice(4)}\nSirve una vez y cambia al reiniciar.\n`);
	return setupCode;
}

export async function createAdmin(code: string, name: string, password: string) {
	const given = Buffer.from(code.toUpperCase().replace(/[^A-Z\d]/g, ''));
	const right = () => !!setupCode && given.length === setupCode.length && timingSafeEqual(given, Buffer.from(setupCode));
	if (!right()) throw new UserError('Ese no es el código. Búscalo en los registros del contenedor.');
	const hash = await hashPassword(password);
	// Entretanto ha podido usarlo otra petición.
	if (!right() || accessState() !== 'setup') throw new UserError('El administrador ya está creado.');
	const admin = insert(name, 'admin', hash);
	setupCode = null;
	return admin;
}

/** Convierte la contraseña única de antes en el administrador. Devuelve null si no es esa. */
export async function adoptPassword(name: string, password: string) {
	const stored = oldPassword();
	if (!stored || !(await verifyPassword(password, stored))) return null;
	const hash = await hashPassword(password);
	return db().transaction(() => {
		const admin = insert(name, 'admin', hash);
		db().prepare(`DELETE FROM settings WHERE key = 'password'`).run();
		return admin;
	})();
}

let decoy: Promise<string> | undefined;

/** Comprueba usuario y contraseña. Tarda lo mismo si el usuario no existe, para no revelar cuáles hay. */
export async function authenticate(name: string, password: string): Promise<User | null> {
	const row = db().prepare('SELECT * FROM users WHERE key = ?').get(plain(name.trim())) as Row | undefined;
	const valid = await verifyPassword(password.slice(0, MAX_PASSWORD + 1), row?.password ?? (await (decoy ??= hashPassword('señuelo'))));
	return row && valid && row.active ? { id: row.id, name: row.name, role: row.role } : null;
}

const closeSessions = (id: number) => db().prepare('DELETE FROM sessions WHERE user_id = ?').run(id);

/** Cambia la contraseña y cierra todas sus sesiones, en todos los navegadores. */
export async function setPassword(id: number, password: string) {
	const hash = await hashPassword(password);
	db().transaction(() => {
		db().prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, id);
		closeSessions(id);
	})();
}

export const listReaders = () =>
	(
		db()
			.prepare(`SELECT id, name, active, last_seen AS lastSeen FROM users WHERE role = 'reader' ORDER BY key`)
			.all() as (Omit<Reader, 'active'> & { active: number })[]
	).map((reader) => ({ ...reader, active: !!reader.active }) as Reader);

/** Solo encuentra lectores: el administrador no se puede desactivar ni borrar. */
export function getReader(id: number) {
	const reader = listReaders().find((item) => item.id === id);
	if (!reader) throw new UserError('Ese usuario ya no existe.');
	return reader;
}

export const createReader = async (name: string, password: string) => insert(name, 'reader', await hashPassword(password));

export function setActive(id: number, active: boolean) {
	const reader = getReader(id);
	db().transaction(() => {
		db().prepare('UPDATE users SET active = ? WHERE id = ?').run(Number(active), reader.id);
		if (!active) closeSessions(reader.id);
	})();
}

/** Sus sesiones se borran con él. */
export const deleteReader = (id: number) => db().prepare('DELETE FROM users WHERE id = ?').run(getReader(id).id);
