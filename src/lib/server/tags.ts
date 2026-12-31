import type { Tag } from '#lib/types.ts';
import { db, plain } from './db.ts';

const COLOURS = ['#3f8fc4', '#d9822b', '#8a63c9', '#c9476b', '#3e9b6e', '#b08a1e', '#2f9c9c', '#a8553a'];
const MAX_NAME = 40;

export class TagError extends Error {}

export const allTags = () => db().prepare('SELECT id, name, color FROM tags ORDER BY key').all() as Tag[];

/** Las que llevan las notas compartidas: un lector no debe ver ni el nombre de las demás. */
export const sharedTags = () =>
	db()
		.prepare(
			`SELECT id, name, color FROM tags
			 WHERE id IN (SELECT tag_id FROM entry_tags JOIN notes ON notes.id = entry_id WHERE private = 0) ORDER BY key`
		)
		.all() as Tag[];

export const tagsWithCount = () =>
	db()
		.prepare(
			`SELECT id, name, color, (SELECT count(*) FROM entry_tags JOIN notes ON notes.id = entry_id WHERE tag_id = tags.id) AS count
			 FROM tags ORDER BY key`
		)
		.all() as (Tag & { count: number })[];

function checkName(name: string, id = 0) {
	const clean = name.replace(/\s+/g, ' ').trim();
	if (!clean) throw new TagError('Escribe el nombre de la etiqueta.');
	if (clean.length > MAX_NAME) throw new TagError(`El nombre puede tener ${MAX_NAME} caracteres como mucho.`);
	if (db().prepare('SELECT 1 FROM tags WHERE key = ? AND id <> ?').get(plain(clean), id))
		throw new TagError(`Ya hay una etiqueta «${clean}».`);
	return clean;
}

function checkColour(color: string) {
	if (!/^#[\da-f]{6}$/i.test(color)) throw new TagError('Ese color no es válido.');
	return color.toLowerCase();
}

export function createTag(name: string, color?: string): Tag {
	const clean = checkName(name);
	const { total } = db().prepare('SELECT count(*) AS total FROM tags').get() as { total: number };
	const chosen = color ? checkColour(color) : COLOURS[total % COLOURS.length];
	const { lastInsertRowid } = db()
		.prepare('INSERT INTO tags (name, key, color) VALUES (?, ?, ?)')
		.run(clean, plain(clean), chosen);
	return { id: Number(lastInsertRowid), name: clean, color: chosen };
}

export function updateTag(id: number, name: string, color: string) {
	const clean = checkName(name, id);
	const { changes } = db()
		.prepare('UPDATE tags SET name = ?, key = ?, color = ? WHERE id = ?')
		.run(clean, plain(clean), checkColour(color), id);
	if (!changes) throw new TagError('Esa etiqueta ya no existe.');
}

/** Las notas se quedan: solo pierden la etiqueta. */
export const deleteTag = (id: number) => db().prepare('DELETE FROM tags WHERE id = ?').run(id);
