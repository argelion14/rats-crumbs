/** Los colores de cada tema están en src/app.css. «auto» sigue al dispositivo y es el de por defecto. */
export const THEMES = {
	auto: 'Según el dispositivo',
	claro: 'Claro',
	oscuro: 'Oscuro',
	invernal: 'Invernal',
	primaveral: 'Primaveral'
} as const;
export type Theme = keyof typeof THEMES;

/** Para el <meta>: el navegador pinta ese fondo antes de tener la hoja de estilos. */
export const schemeOf = (theme: Theme) => (theme === 'auto' ? 'light dark' : theme === 'oscuro' ? 'dark' : 'light');

export const THEME_COOKIE = 'tema';

export const isTheme = (value: unknown): value is Theme =>
	typeof value === 'string' && Object.hasOwn(THEMES, value);
export const themeOr = (value: unknown): Theme => (isTheme(value) ? value : 'auto');
