/** Los colores de cada tema están en src/app.css. «auto» sigue al sistema. */
export const THEMES = {
	auto: 'Automático',
	claro: 'Claro',
	oscuro: 'Oscuro',
	invernal: 'Invernal',
	primaveral: 'Primaveral'
} as const;
export type Theme = keyof typeof THEMES;

export const THEME_COOKIE = 'tema';

export const isTheme = (value: unknown): value is Theme =>
	typeof value === 'string' && Object.hasOwn(THEMES, value);
export const themeOr = (value: unknown): Theme => (isTheme(value) ? value : 'auto');
