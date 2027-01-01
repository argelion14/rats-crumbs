import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';

// Arranca la app de verdad y prueba cada ruta por HTTP como administrador, como lector y sin sesión.
const dir = mkdtempSync(join(tmpdir(), 'migas-'));
process.env.DATA_DIR = dir;
const { db, dirs } = await import('../src/lib/server/db.ts');

const PASSWORD = 'queso curado';
type Who = 'nadie' | 'lector' | 'admin';
const cookies: Record<Who, string> = { nadie: '', lector: '', admin: '' };
let app: ChildProcess;
let url = '';
let output = '';

async function call(who: Who, method: string, path: string, body?: Record<string, string>, headers: Record<string, string> = {}) {
	return fetch(url + path, {
		method,
		redirect: 'manual',
		headers: { accept: 'text/html', cookie: cookies[who], ...(method === 'GET' ? {} : { origin: url }), ...headers },
		// Los borradores van en JSON.
		body: path.startsWith('/api/borradores') ? '{}' : body && new URLSearchParams(body)
	});
}
const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0];

/** Lo que responde cada ruta a cada uno. */
type Row = [method: string, path: string, nadie: number, lector: number, admin: number, body?: Record<string, string>];
const note = { day: '2026-12-10', body: 'Nueva', private: 'on' };
const ROUTES: Record<string, Row[]> = {
	'/health': [['GET', '/health', 200, 200, 200]],
	'/entrar': [
		['GET', '/entrar', 200, 303, 303],
		['POST', '/entrar', 400, 303, 303, { name: 'nadie', password: 'x' }]
	],
	'/empezar': [
		['GET', '/empezar', 303, 303, 303],
		['POST', '/empezar', 303, 303, 303, { code: 'x', name: 'otro', password: PASSWORD, repeat: PASSWORD }]
	],
	'/': [
		['GET', '/?mes=2026-12', 303, 200, 200],
		['POST', '/', 303, 403, 303, note]
	],
	'/buscar': [['GET', '/buscar?q=nota', 303, 200, 200]],
	'/galeria': [['GET', '/galeria', 303, 200, 200]],
	'/cuenta': [
		['GET', '/cuenta', 303, 200, 200],
		['POST', '/cuenta', 303, 400, 400, { current: 'x', password: PASSWORD, repeat: PASSWORD }]
	],
	'/api/tema': [['POST', '/api/tema', 204, 204, 204, { tema: 'oscuro' }]],
	'/media/[id]/[version]': [
		['GET', '/media/publica/mini', 401, 200, 200],
		['GET', '/media/publica/ver', 401, 200, 200],
		['GET', '/media/publica/original', 401, 404, 200],
		['GET', '/media/secreta/mini', 401, 404, 200],
		['GET', '/media/secreta/ver', 401, 404, 200],
		['GET', '/media/secreta/original', 401, 404, 200],
		['GET', '/media/suelta/mini', 401, 404, 200]
	],
	'/nota/[id]': [
		['GET', '/nota/1', 303, 200, 200],
		['GET', '/nota/2', 303, 404, 200],
		['POST', '/nota/1?/save', 303, 403, 303, { day: '2026-12-01', body: 'Nota compartida', media: 'publica' }],
		['POST', '/nota/3?/delete', 303, 403, 303, {}]
	],
	'/mapa': [['GET', '/mapa', 303, 403, 200]],
	'/mapa/[id]': [
		['GET', '/mapa/publica', 303, 403, 200],
		['POST', '/mapa/publica?/save', 303, 403, 303, { coords: '40.4, -3.7' }],
		['POST', '/mapa/publica?/remove', 303, 403, 303, {}]
	],
	'/resumenes': [
		['GET', '/resumenes', 303, 403, 200],
		['POST', '/resumenes', 303, 403, 303, { periodo: '2026-12' }]
	],
	'/resumenes/[periodo]': [
		['GET', '/resumenes/2026-12', 303, 403, 200],
		['POST', '/resumenes/2026-12?/generate', 303, 403, 200, {}]
	],
	'/resumenes/[periodo]/editar': [
		['GET', '/resumenes/2026-12/editar', 303, 403, 200],
		['POST', '/resumenes/2026-12/editar', 303, 403, 303, { note: 'x' }],
		['POST', '/resumenes/2026-12?/delete', 303, 403, 303, {}]
	],
	'/exportar': [
		['GET', '/exportar', 303, 403, 200],
		['POST', '/exportar?/create', 303, 403, 400, {}],
		['POST', '/exportar?/delete', 303, 403, 200, { id: 'x' }]
	],
	'/api/exportaciones': [['GET', '/api/exportaciones', 401, 403, 200]],
	'/api/exportaciones/[id]': [['GET', '/api/exportaciones/x', 401, 403, 404]],
	'/ajustes': [
		['GET', '/ajustes', 303, 403, 200],
		['POST', '/ajustes?/create', 303, 403, 200, { name: 'Playa', color: '#112233' }],
		['POST', '/ajustes?/update', 303, 403, 400, { id: '1', name: '', color: '#112233' }],
		['POST', '/ajustes?/delete', 303, 403, 200, { id: '9999' }],
		['POST', '/ajustes?/updates', 303, 403, 400, {}]
	],
	'/ajustes/recordatorio': [
		['GET', '/ajustes/recordatorio', 303, 403, 200],
		['POST', '/ajustes/recordatorio?/save', 303, 403, 400, {}],
		['POST', '/ajustes/recordatorio?/test', 303, 403, 502, {}],
		['POST', '/ajustes/recordatorio?/connect', 303, 403, 400, {}],
		['POST', '/ajustes/recordatorio?/disconnect', 303, 403, 200, {}]
	],
	'/acerca': [
		['GET', '/acerca', 303, 403, 200],
		['POST', '/acerca', 303, 403, 429, {}]
	],
	'/api/version': [['GET', '/api/version', 401, 403, 200]],
	'/api/etiquetas': [['POST', '/api/etiquetas', 401, 403, 201, { name: 'Campo' }]],
	'/api/borradores/[nota]': [
		['PUT', '/api/borradores/0', 401, 403, 200],
		['DELETE', '/api/borradores/0', 401, 403, 409],
		['PUT', '/api/borradores/999', 401, 403, 404]
	],
	'/api/media/[id]': [['DELETE', '/api/media/suelta', 401, 403, 204]],
	'/api/subidas/[...id]': [
		['OPTIONS', '/api/subidas', 401, 403, 204],
		['POST', '/api/subidas', 401, 403, 412],
		['PATCH', '/api/subidas/x', 401, 403, 412],
		['DELETE', '/api/subidas/x', 401, 403, 412]
	],
	'/administracion': [
		['GET', '/administracion', 303, 403, 200],
		['POST', '/administracion?/create', 303, 403, 200, { name: 'otra', password: PASSWORD, repeat: PASSWORD }],
		['POST', '/administracion?/password', 303, 403, 400, { id: '1', password: PASSWORD, repeat: PASSWORD }],
		['POST', '/administracion?/active', 303, 403, 400, { id: '1', active: 'no' }],
		['POST', '/administracion?/delete', 303, 403, 400, { id: '1' }]
	],
	'/administracion/notas': [
		['GET', '/administracion/notas', 303, 403, 200],
		['POST', '/administracion/notas', 303, 403, 400, { ver: 'lectores' }]
	],
	'/papelera': [
		['GET', '/papelera', 303, 403, 200],
		['POST', '/papelera?/restore', 303, 403, 303, { id: '3' }],
		['POST', '/papelera?/erase', 303, 403, 400, { id: '1' }],
		['POST', '/papelera?/empty', 303, 403, 200, {}],
		['POST', '/papelera?/days', 303, 403, 200, { dias: '90' }]
	],
	'/salir': [
		['GET', '/salir', 303, 303, 303],
		['POST', '/salir', 303, 303, 303, {}]
	]
};
const rows = Object.values(ROUTES).flat();

beforeAll(async () => {
	const probe = createServer().listen(0, '127.0.0.1');
	await new Promise((resolve) => probe.once('listening', resolve));
	const { port } = probe.address() as AddressInfo;
	await new Promise((resolve) => probe.close(resolve));
	url = `http://127.0.0.1:${port}`;
	app = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
		env: { ...process.env, NODE_ENV: 'development', VITEST: '', TELEGRAM_BOT_TOKEN: '', GITHUB_TOKEN: '' }
	});
	for (const stream of [app.stdout!, app.stderr!]) stream.on('data', (chunk) => (output += chunk));
	for (let i = 0; i < 240; i++) {
		if (await fetch(`${url}/health`).then((response) => response.ok, () => false)) return;
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	throw new Error(`La app no arranca:\n${output}`);
}, 70_000);

afterAll(async () => {
	const closed = new Promise((resolve) => app.once('exit', resolve));
	app.kill();
	await closed;
	db().close();
	rmSync(dir, { recursive: true, maxRetries: 5, retryDelay: 200 });
});

test('el primer arranque pide el código de los registros', async () => {
	expect((await call('nadie', 'GET', '/')).headers.get('location')).toBe('/empezar');
	const data = { name: 'ana', password: PASSWORD, repeat: PASSWORD };
	expect((await call('nadie', 'POST', '/empezar', { ...data, code: 'AAAA-AAAA' })).status).toBe(400);
	const code = output.match(/administrador: (\S{4}-\S{4})/)![1];
	const created = await call('nadie', 'POST', '/empezar', { ...data, code });
	expect(created.status).toBe(303);
	expect(created.headers.get('set-cookie')).toMatch(/^sesion=.*HttpOnly; SameSite=Lax/i);
	cookies.admin = cookieOf(created);
	expect((await call('nadie', 'POST', '/empezar', { ...data, name: 'eva', code })).headers.get('location')).toBe('/entrar');
	expect(db().prepare('SELECT name, role FROM users').all()).toEqual([{ name: 'ana', role: 'admin' }]);
}, 60_000);

test('prepara un lector y las notas', async () => {
	await call('admin', 'POST', '/administracion?/create', { name: 'luis', password: PASSWORD, repeat: PASSWORD });
	expect((await call('nadie', 'POST', '/entrar', { name: 'luis', password: 'no es esta' })).status).toBe(400);
	cookies.lector = cookieOf(await call('nadie', 'POST', '/entrar', { name: 'Luis', password: PASSWORD }));

	const addTag = db().prepare(`INSERT INTO tags (id, name, key, color) VALUES (?, ?, ?, '#112233')`);
	addTag.run(101, 'EtiquetaComun', 'etiquetacomun');
	addTag.run(102, 'EtiquetaOculta', 'etiquetaoculta');
	for (const [body, hidden, day] of [
		['Nota compartida', 0, '2026-12-01'],
		['Nota XSECRETAX', 1, '2026-12-02'],
		['Nota XSECRETAX para borrar', 1, '2026-11-03']
	])
		db().prepare('INSERT INTO entries (day, body, private, created_at, updated_at) VALUES (?, ?, ?, 0, 0)').run(day, body, hidden);
	db().exec('INSERT INTO entry_tags VALUES (1, 101), (2, 102)');
	for (const [id, entry] of [['publica', 1], ['secreta', 2], ['suelta', null]]) {
		db()
			.prepare(`INSERT INTO media (id, entry_id, kind, name, file, status, width, height, lat, lon, info_read, created_at)
			          VALUES (?, ?, 'image', 'a.jpg', ?, 'ready', 8, 8, 40.5, -3.5, 1, ?)`)
			.run(id, entry, `${id}.jpg`, Date.now());
		writeFileSync(join(dirs.originals, `${id}.jpg`), 'original');
		for (const name of [`${id}.webp`, `${id}-mini.webp`]) writeFileSync(join(dirs.derived, name), 'ligera');
	}
}, 60_000);

test('la tabla incluye todas las rutas y todas sus acciones', () => {
	const files = readdirSync('src/routes', { recursive: true, encoding: 'utf8' }).map((file) => file.replaceAll('\\', '/'));
	const routes = files.filter((file) => /\+(page\.svelte|page\.server\.ts|server\.ts)$/.test(file));
	const idOf = (file: string) => `/${file.split('/').slice(0, -1).join('/')}`;
	expect(Object.keys(ROUTES).sort()).toEqual([...new Set(routes.map(idOf))].sort());
	for (const file of routes.filter((name) => name.endsWith('.ts'))) {
		const code = readFileSync(join('src/routes', file), 'utf8');
		const actions = code.split('export const actions')[1];
		if (!actions) continue;
		const names = [...actions.matchAll(/^\t(\w+): /gm)].map(([, name]) => name);
		expect(names.length, file).toBeGreaterThan(0);
		const base = idOf(file).replace('[id]', '[^/?]+').replace('[periodo]', '[^/?]+');
		for (const name of names) {
			const wanted = new RegExp(`^${base}${name === 'default' ? '$' : `\\?/${name}$`}`);
			expect(rows.some(([method, path]) => method === 'POST' && wanted.test(path)), `${file}: ${name}`).toBe(true);
		}
	}
});

const contents = () =>
	JSON.stringify(
		['entries', 'media', 'tags', 'entry_tags', 'summaries', 'settings'].map((table) => db().prepare(`SELECT * FROM ${table}`).all())
	);

test('sin sesión solo se puede entrar, y un lector solo puede leer lo compartido', async () => {
	const before = contents();
	for (const [i, who] of (['nadie', 'lector'] as const).entries())
		for (const [method, path, ...rest] of rows) {
			if (who === 'lector' && path === '/salir') continue;
			const response = await call(who, method, path, rest[3] as Record<string, string>);
			expect(response.status, `${who}: ${method} ${path}`).toBe(rest[i]);
			if (who === 'nadie' && response.status === 303 && path !== '/salir') expect(response.headers.get('location')).toBe('/entrar');
		}
	expect(contents()).toBe(before);
	expect(db().prepare('SELECT count(*) FROM users').pluck().get()).toBe(2);
}, 120_000);

test('nada de lo que recibe un lector menciona lo que es solo para mí', async () => {
	const pages = ['/', '/?mes=2026-12', '/?mes=2026-11', '/buscar', '/buscar?q=XSECRETAX', '/buscar?etiqueta=102', '/buscar?animo=1', '/galeria', '/nota/1', '/nota/2', '/cuenta'];
	for (const page of pages) {
		const [path, query] = page.split('?');
		const data = `${path === '/' ? '' : path}/__data.json${query ? `?${query}` : ''}`;
		for (const address of [page, data]) {
			const text = await (await call('lector', 'GET', address)).text();
			// En el buscador se repite la palabra buscada; la nota diría «Nota XSECRETAX».
			const leaked = text.match(/Nota XSECRETAX|EtiquetaOculta|secreta|40\.5|Administración|\/original/g);
			expect(leaked, address).toBeNull();
		}
	}
	const month = await (await call('lector', 'GET', '/?mes=2026-12')).text();
	expect(month).toContain('Nota compartida');
	// En noviembre solo hay una nota oculta: ni siquiera se ofrece ese mes.
	expect(month.includes('mes=2026-11')).toBe(false);
	expect((await (await call('admin', 'GET', '/?mes=2026-12')).text()).includes('Nota XSECRETAX')).toBe(true);
	for (const path of ['/mapa', '/ajustes', '/administracion', '/resumenes', '/exportar'])
		expect((await call('lector', 'GET', `${path}/__data.json`)).status, path).toBe(403);
}, 60_000);

test('el navegador vuelve a preguntar por los archivos guardados', async () => {
	const etag = (await call('lector', 'GET', '/media/publica/mini')).headers.get('etag')!;
	expect((await call('lector', 'GET', '/media/publica/mini', undefined, { 'if-none-match': etag })).status).toBe(304);
	db().exec('UPDATE entries SET private = 1 WHERE id = 1');
	expect((await call('lector', 'GET', '/media/publica/mini', undefined, { 'if-none-match': etag })).status).toBe(404);
	db().exec('UPDATE entries SET private = 0 WHERE id = 1');
});

test('rechaza formularios de otra web en todas las rutas', async () => {
	for (const [method, path, , , , body] of rows.filter(([method]) => !['GET', 'OPTIONS'].includes(method)))
		expect((await call('admin', method, path, body, { origin: 'https://otra.example' })).status, path).toBe(403);
});

test('el tema elegido va en el HTML de todas las pantallas, también sin sesión', async () => {
	const html = async (who: Who, path: string, theme = '') =>
		(await call(who, 'GET', path, undefined, { cookie: `${cookies[who]}; ${theme}` })).text();
	expect(await html('nadie', '/entrar')).toContain('data-theme="auto"');
	const saved = await call('nadie', 'POST', '/api/tema', { tema: 'oscuro' });
	expect(saved.headers.get('set-cookie')).toMatch(/^tema=oscuro; Max-Age=31536000.*HttpOnly; SameSite=Lax/i);
	for (const [who, path] of [
		['nadie', '/entrar'],
		['admin', '/administracion'],
		['admin', '/no-existe']
	] as const) {
		const page = await html(who, path, 'tema=oscuro');
		expect(page).toContain('data-theme="oscuro"');
		expect(page).toContain('name="color-scheme" content="dark"');
	}
	const forbidden = await html('lector', '/mapa', 'tema=oscuro');
	expect(forbidden).toContain('data-theme="oscuro"');
	expect(forbidden).toContain('solo la puede abrir el administrador');
	expect(await html('nadie', '/entrar', 'tema="><script>')).toContain('data-theme="auto"');
});

test('el token y el chat de Telegram guardados no vuelven al navegador', async () => {
	const page = '/ajustes/recordatorio';
	const typed = { token: '777:XTOKENX', chat: '5550001' };
	const answers = [
		await call('admin', 'POST', `${page}?/connect`, { ...typed, token: 'XTOKENX' }),
		await call('admin', 'POST', `${page}?/connect`, typed),
		await call('admin', 'GET', page),
		await call('admin', 'GET', `${page}/__data.json`)
	];
	expect(answers.map(({ status }) => status)).toEqual([400, 200, 200, 200]);
	expect(contents()).toContain('XTOKENX');
	for (const answer of answers) expect(await answer.text()).not.toMatch(/XTOKENX|5550001/);
	expect(output).not.toMatch(/XTOKENX|5550001/);
	await call('admin', 'POST', `${page}?/disconnect`, {});
	expect(contents()).not.toContain('XTOKENX');
});

test('el administrador puede usar todo', async () => {
	const wrong: string[] = [];
	for (const [method, path, , , wanted, body] of rows) {
		const { status } = await call('admin', method, path, body);
		if (status !== wanted) wrong.push(`${method} ${path}: ${status} en vez de ${wanted}`);
	}
	expect(wrong).toEqual([]);
	expect((await call('admin', 'GET', '/')).headers.get('location')).toBe('/entrar');
}, 120_000);

test('al cambiar su contraseña, el lector sigue dentro solo en ese navegador', async () => {
	const other = cookies.lector;
	const changed = await call('lector', 'POST', '/cuenta', { current: PASSWORD, password: 'tortilla francesa', repeat: 'tortilla francesa' });
	expect(changed.status).toBe(200);
	cookies.lector = cookieOf(changed);
	expect((await call('lector', 'GET', '/')).status).toBe(200);
	cookies.lector = other;
	expect((await call('lector', 'GET', '/')).status).toBe(303);
});
