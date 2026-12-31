// Pone una contraseña nueva al administrador y cierra sus sesiones. Las notas y los archivos no se tocan.
import Database from 'better-sqlite3';
import { randomInt } from 'node:crypto';
import { join } from 'node:path';
import { hashPassword } from './contrasena.js';

const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const password = Array.from({ length: 4 }, () =>
	Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
).join('-');

const db = new Database(join(process.env.DATA_DIR ?? 'datos', 'diario.db'), { fileMustExist: true });
const hash = await hashPassword(password);
const admin = db.prepare(`SELECT id, name FROM users WHERE role = 'admin'`).get();
if (admin) {
	db.transaction(() => {
		db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, admin.id);
		db.prepare('DELETE FROM sessions WHERE user_id = ?').run(admin.id);
	})();
	console.log(`Usuario: ${admin.name}\nContraseña nueva: ${password}\n\nEntra con ella y cámbiala en Ajustes → Mi cuenta.`);
} else if (db.prepare(`UPDATE settings SET value = ? WHERE key = 'password'`).run(hash).changes) {
	console.log(`Contraseña nueva: ${password}\n\nEntra con ella y elige tu nombre de usuario.`);
} else {
	console.log('Todavía no hay administrador. Reinicia el contenedor y busca en sus registros el código para crearlo.');
}
