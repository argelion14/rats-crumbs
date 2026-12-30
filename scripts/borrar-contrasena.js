// Quita la contraseña y cierra todas las sesiones. Las notas y los archivos no se tocan.
import Database from 'better-sqlite3';
import { join } from 'node:path';

const db = new Database(join(process.env.DATA_DIR ?? 'datos', 'diario.db'), { fileMustExist: true });
db.exec(`DELETE FROM settings WHERE key = 'password'; DELETE FROM sessions;`);
console.log('Contraseña borrada. Abre el diario ahora mismo para crear otra.');
