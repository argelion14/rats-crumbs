// Lo usan la app y el comando de recuperar el acceso: las dos tienen que guardar la contraseña igual.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const COST = 2 ** 15;
const PARALLEL = 3;

/**
 * @param {string} password
 * @param {Buffer} salt
 * @param {number} N
 * @param {number} p
 * @returns {Promise<Buffer>}
 */
const derive = (password, salt, N, p) =>
	new Promise((resolve, reject) =>
		scrypt(password, salt, 64, { N, r: 8, p, maxmem: 128 * 1024 * 1024 }, (error, key) =>
			error ? reject(error) : resolve(key)
		)
	);

/** @param {string} password */
export async function hashPassword(password) {
	const salt = randomBytes(16);
	const key = await derive(password.normalize('NFC'), salt, COST, PARALLEL);
	return [salt.toString('hex'), key.toString('hex'), COST, PARALLEL].join(':');
}

/**
 * Sin coste apuntado es de una versión anterior, que usaba el que trae Node.
 * @param {string} password
 * @param {string} stored
 */
export async function verifyPassword(password, stored) {
	const [salt, key, cost, parallel] = stored.split(':');
	const expected = Buffer.from(key, 'hex');
	const actual = await derive(
		cost ? password.normalize('NFC') : password,
		Buffer.from(salt, 'hex'),
		Number(cost ?? 2 ** 14),
		Number(parallel ?? 1)
	);
	return expected.length === actual.length && timingSafeEqual(actual, expected);
}
