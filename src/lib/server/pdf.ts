import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import template from './export.typ?raw';

const exec = promisify(execFile);
const TIMEOUT = 20 * 60_000;

/** Compone el PDF de `dir`, donde ya están las fotos. Es un proceso aparte: al acabar devuelve toda la memoria. */
export async function compile(dir: string, data: unknown, signal: AbortSignal) {
	await writeFile(join(dir, 'main.typ'), template);
	await writeFile(join(dir, 'data.json'), JSON.stringify(data));
	const output = join(dir, 'salida.pdf');
	await exec('nice', ['-n', '10', 'typst', 'compile', '--jobs', '1', '--root', dir, join(dir, 'main.typ'), output], {
		signal,
		timeout: TIMEOUT,
		// Sin las variables de la app: Typst no necesita los tokens.
		env: { PATH: process.env.PATH }
	});
	return output;
}

/**
 * Mete un JPEG en un PDF de una página. Typst descomprime los JPEG y los conserva en memoria
 * (unos 2,5 MB por foto); los PDF los copia tal cual.
 */
export function jpegPdf(jpeg: Buffer, width: number, height: number, channels: number) {
	const parts: Buffer[] = [];
	const offsets: number[] = [];
	let size = 0;
	const add = (chunk: string | Buffer) => {
		const bytes = Buffer.from(chunk as string);
		parts.push(bytes);
		size += bytes.length;
	};
	const object = (dict: string, stream?: string | Buffer) => {
		offsets.push(size);
		add(`${offsets.length} 0 obj\n${dict}\n`);
		if (stream) {
			add('stream\n');
			add(stream);
			add('\nendstream\n');
		}
		add('endobj\n');
	};
	const content = `${width} 0 0 ${height} 0 0 cm /I Do`;
	add('%PDF-1.4\n');
	object('<</Type/Catalog/Pages 2 0 R>>');
	object('<</Type/Pages/Kids[3 0 R]/Count 1>>');
	object(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${width} ${height}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`);
	object(
		`<</Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/${channels === 1 ? 'DeviceGray' : 'DeviceRGB'}` +
			`/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>`,
		jpeg
	);
	object(`<</Length ${content.length}>>`, content);
	const start = size;
	add(
		`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n` +
			offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('') +
			`trailer\n<</Size ${offsets.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`
	);
	return Buffer.concat(parts);
}
