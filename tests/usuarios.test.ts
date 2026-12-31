import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { scryptSync } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Cookies } from '@sveltejs/kit';
import { afterAll, expect, test, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;

// Un diario tal como lo deja la versión sin usuarios, con su contraseña y una sesión abierta.
const salt = Buffer.alloc(16, 7);
const old = new Database(join(dir, 'diario.db'));
old.exec(`
	CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
	CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
	CREATE TABLE entries (
		id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, body TEXT NOT NULL,
		created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
	);
	INSERT INTO sessions VALUES ('abc', 9999999999999);
	INSERT INTO entries VALUES (7, '2026-10-05', 'Nota antigua', 1, 2);
`);
old
	.prepare(`INSERT INTO settings VALUES ('password', ?)`)
	.run(`${salt.toString('hex')}:${scryptSync('queso curado', salt, 64).toString('hex')}`);
old.close();

const { db } = await import('../src/lib/server/db.ts');
const auth = await import('../src/lib/server/auth.ts');
const users = await import('../src/lib/server/users.ts');
const { access } = await import('../src/lib/server/access.ts');
const entries = await import('../src/lib/server/entries.ts');

afterAll(() => {
	db().close();
	rmSync(dir, { recursive: true });
});

const request = new Request('http://casa/', { method: 'POST', headers: { origin: 'http://casa' } });
function browser() {
	const jar = new Map<string, string>();
	return {
		get: (name: string) => jar.get(name),
		set: (name: string, value: string) => void jar.set(name, value),
		delete: (name: string) => void jar.delete(name)
	} as unknown as Cookies;
}
const open = (user: Parameters<typeof auth.startSession>[0]) => {
	const cookies = browser();
	auth.startSession(user, cookies, request);
	return cookies;
};

test('la migración conserva las notas, las deja «Solo para mí» y cierra las sesiones antiguas', () => {
	expect(entries.getEntry(7, 'all')).toMatchObject({ body: 'Nota antigua', private: true });
	expect(entries.getEntry(7, 'shared')).toBeUndefined();
	expect(db().prepare('SELECT count(*) FROM sessions').pluck().get()).toBe(0);
	expect(users.accessState()).toBe('adopt');
	// Con una contraseña antigua no se puede empezar de cero.
	expect(users.startSetup()).toBeUndefined();
});

test('la contraseña de antes sirve para elegir el nombre del administrador, una vez', async () => {
	expect(await users.adoptPassword('ana', 'otra distinta')).toBeNull();
	expect(users.accessState()).toBe('adopt');
	expect(await users.adoptPassword('Ana', 'queso curado')).toMatchObject({ name: 'Ana', role: 'admin' });
	expect(users.accessState()).toBe('ready');
	expect(await users.adoptPassword('Eva', 'queso curado')).toBeNull();
	expect(await users.authenticate('ANA', 'queso curado')).toMatchObject({ role: 'admin' });
	expect(await users.authenticate('ana', 'queso Curado')).toBeNull();
	expect(await users.authenticate('nadie', 'queso curado')).toBeNull();
	expect(db().prepare(`SELECT 1 FROM settings WHERE key = 'password'`).get()).toBeUndefined();
});

test('solo puede haber un administrador', () => {
	expect(() =>
		db().prepare(`INSERT INTO users (name, key, role, password, created_at) VALUES ('x', 'x', 'admin', '', 0)`).run()
	).toThrow('UNIQUE');
});

test('revisa nombres y contraseñas', async () => {
	expect(users.checkName(' Íñigo.R ')).toBe('Íñigo.R');
	for (const bad of ['', 'a', 'dos palabras', '<b>', 'x'.repeat(31)]) expect(() => users.checkName(bad)).toThrow('nombre');
	expect(() => users.checkNewPassword('corta', 'corta')).toThrow('10');
	expect(() => users.checkNewPassword('bastante larga', 'distinta')).toThrow('coinciden');
	await users.createReader('José', 'tortilla francesa');
	await expect(users.createReader('jose', 'tortilla francesa')).rejects.toThrow('Ya hay un usuario');
});

test('desactivar, cambiar la contraseña y borrar cierran todas las sesiones de ese usuario y ninguna otra', async () => {
	const admin = (await users.authenticate('ana', 'queso curado'))!;
	const mine = open(admin);
	const reader = await users.createReader('luis', 'tortilla francesa');
	let two = [open(reader), open(reader)];
	const seen = () => two.map((cookies) => auth.currentUser(cookies)?.name);
	expect(seen()).toEqual(['luis', 'luis']);

	users.setActive(reader.id, false);
	expect(seen()).toEqual([undefined, undefined]);
	expect(await users.authenticate('luis', 'tortilla francesa')).toBeNull();
	users.setActive(reader.id, true);
	expect(seen()).toEqual([undefined, undefined]);

	two = [open(reader), open(reader)];
	await users.setPassword(reader.id, 'otra contraseña');
	expect(seen()).toEqual([undefined, undefined]);
	expect(await users.authenticate('luis', 'tortilla francesa')).toBeNull();
	expect(await users.authenticate('luis', 'otra contraseña')).toMatchObject({ role: 'reader' });

	two = [open(reader)];
	users.deleteReader(reader.id);
	expect(seen()).toEqual([undefined]);
	expect(auth.currentUser(mine)?.name).toBe('Ana');
	expect(() => users.setActive(admin.id, false)).toThrow('no existe');
	expect(() => users.deleteReader(admin.id)).toThrow('no existe');
});

test('apunta el último acceso y las sesiones caducan', async () => {
	const reader = await users.createReader('eva', 'tortilla francesa');
	expect(users.getReader(reader.id).lastSeen).toBeNull();
	const cookies = open(reader);
	const later = Date.now() + 60 * 60_000;
	auth.currentUser(cookies, later);
	expect(users.getReader(reader.id).lastSeen).toBe(later);
	expect(auth.currentUser(cookies, Date.now() + 91 * 86_400_000)).toBeNull();
});

test('frena los intentos por usuario y por dirección', () => {
	for (let i = 0; i < 10; i++) expect(auth.takeAttempt('ip', 'ana', 1000)).not.toBeNull();
	expect(auth.takeAttempt('ip', 'ANA ', 1000)).toBeNull();
	expect(auth.takeAttempt('otra', 'ana', 1000)).not.toBeNull();
	// Acertar con otro usuario no perdona los fallos anteriores.
	auth.takeAttempt('ip', 'luis', 1000)!();
	expect(auth.takeAttempt('ip', 'ana', 1000)).toBeNull();
	for (let i = 0; i < 30; i++) expect(auth.takeAttempt('ip', `n${i}`, 1000)).not.toBeNull();
	expect(auth.takeAttempt('ip', 'uno más', 1000)).toBeNull();
	expect(auth.takeAttempt('ip', 'ana', 1000 + 16 * 60_000)).not.toBeNull();
});

test('una ruta que nadie ha apuntado queda cerrada para los lectores', () => {
	const reader = { id: 1, name: 'x', role: 'reader' } as const;
	expect(access(reader, '/algo-nuevo', 'GET')).toBe('forbidden');
	expect(access(reader, 'constructor', 'GET')).toBe('forbidden');
	expect(access(reader, '/', 'POST')).toBe('forbidden');
	expect(access(null, null, 'GET')).toBe('login');
	expect(access({ ...reader, role: 'admin' }, '/algo-nuevo', 'POST')).toBe('ok');
});

test('cambia varias notas a la vez', async () => {
	const id = await entries.saveEntry({ day: '2026-10-06', body: 'Otra', media: [] });
	expect(entries.getEntry(id, 'all')!.private).toBe(true);
	expect(entries.setPrivate([7, id, 999], false)).toBe(2);
	expect(entries.setPrivate([7, id], false)).toBe(0);
	expect(entries.entriesOfPeriod('2026', 'shared')).toHaveLength(2);
	expect(entries.setPrivate([7], true)).toBe(1);
	expect(entries.neighbours('2026-11', 'shared')).toEqual({ previous: '2026-10', next: null });
	expect(entries.searchEntries({ query: 'antigua' }, 'shared')).toEqual([]);
});

test('el comando de recuperar el acceso da una contraseña nueva y cierra las sesiones', async () => {
	const admin = (await users.authenticate('ana', 'queso curado'))!;
	const cookies = open(admin);
	const output = execFileSync(process.execPath, ['scripts/recuperar-acceso.js'], { env: { ...process.env, DATA_DIR: dir } }).toString();
	expect(output).toContain('Usuario: Ana');
	const password = output.match(/nueva: (\S+)/)![1];
	expect(auth.currentUser(cookies)).toBeNull();
	expect(await users.authenticate('ana', 'queso curado')).toBeNull();
	expect(await users.authenticate('ana', password)).toMatchObject({ role: 'admin' });
});

test('en un diario nuevo hace falta el código, que sirve una vez', async () => {
	db().exec('DELETE FROM users');
	const log = vi.spyOn(console, 'log').mockImplementation(() => {});
	await expect(users.createAdmin('', 'ana', 'queso curado')).rejects.toThrow('código');
	const code = users.startSetup()!;
	expect(log.mock.calls.flat().join()).toContain(`${code.slice(0, 4)}-${code.slice(4)}`);
	log.mockRestore();
	await expect(users.createAdmin('AAAA-AAAA', 'ana', 'queso curado')).rejects.toThrow('código');
	const twice = await Promise.allSettled([
		users.createAdmin(`${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`, 'ana', 'queso curado'),
		users.createAdmin(code, 'eva', 'queso curado')
	]);
	expect(twice.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
	await expect(users.createAdmin(code, 'luis', 'queso curado')).rejects.toThrow();
});
