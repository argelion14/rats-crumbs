import type { User } from '#lib/types.ts';

/** all: todas las notas. shared: las que no son «Solo para mí», que es lo único que puede leer un lector. */
export type Scope = 'all' | 'shared';

const PUBLIC = ['/entrar', '/empezar', '/health'];

/**
 * Lo único que puede usar un lector. Una ruta nueva queda cerrada para ellos mientras no se añada aquí.
 * read: solo consultar. all: también enviar.
 */
const READER: Record<string, 'read' | 'all'> = {
	'/': 'read',
	'/buscar': 'read',
	'/galeria': 'read',
	'/nota/[id]': 'read',
	'/media/[id]/[version]': 'read',
	'/cuenta': 'all',
	'/salir': 'all',
	'/api/tema': 'all'
};

export function access(user: User | null, route: string | null, method: string): 'ok' | 'login' | 'forbidden' {
	if (route && PUBLIC.includes(route)) return 'ok';
	if (!user) return 'login';
	// Sin ruta es una dirección que no existe: que responda 404.
	if (user.role === 'admin' || !route) return 'ok';
	const allowed = Object.hasOwn(READER, route) ? READER[route] : null;
	return allowed === 'all' || (allowed === 'read' && ['GET', 'HEAD'].includes(method)) ? 'ok' : 'forbidden';
}
