/** Interpreta la cabecera Range. null: enviar todo; 'invalid': fuera del archivo. */
export function parseRange(header: string | null, size: number) {
	const match = header?.match(/^bytes=(\d*)-(\d*)$/);
	if (!match || (!match[1] && !match[2])) return null;
	const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
	const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
	return start > end || start >= size ? 'invalid' : { start, end };
}
