const parse = (day: string) => new Date(`${day}T00:00:00Z`);
const format = (day: string, options: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat('es-ES', { ...options, timeZone: 'UTC' }).format(parse(day));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const isDay = (value: string) =>
	/^\d{4}-\d{2}-\d{2}$/.test(value) &&
	!Number.isNaN(parse(value).getTime()) &&
	parse(value).toISOString().startsWith(value);
export const isMonth = (value: string) => isDay(`${value}-01`);

/** Hoy en la zona horaria de quien ejecuta el código (navegador o servidor). */
export function today(now = new Date()) {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const dayTitle = (day: string) => capital(format(day, { weekday: 'long', day: 'numeric' }));
export const fullDate = (day: string) =>
	capital(format(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
export const dayMonthYear = (day: string) => format(day, { day: 'numeric', month: 'long', year: 'numeric' });
export const monthTitle = (month: string) =>
	capital(format(`${month}-01`, { month: 'long', year: 'numeric' }));

/** Casillas del mes en semanas de lunes a domingo; null son los huecos del principio. */
export function monthCells(month: string): (string | null)[] {
	const first = parse(`${month}-01`);
	const blanks = (first.getUTCDay() + 6) % 7;
	const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
	return [
		...Array<null>(blanks).fill(null),
		...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
	];
}

export function clock(seconds: number) {
	const s = Math.round(seconds);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
