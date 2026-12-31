import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { isTheme, schemeOf, THEMES, type Theme, themeOr } from '../src/lib/themes.ts';

const css = readFileSync(new URL('../src/app.css', import.meta.url), 'utf8');
const errorPage = readFileSync(new URL('../src/error.html', import.meta.url), 'utf8');
type Palette = Record<string, string>;
const ON_CRUMB = css.match(/--on-crumb: (#\w{6})/)![1];

const block = (selector: string) => css.split(`${selector} {`)[1]?.split('}')[0] ?? '';
/** Colores de un bloque. De light-dark() se queda con el lado que toque. */
const colours = (text: string, dark: boolean): Palette =>
	Object.fromEntries(
		[...text.matchAll(/--([a-z]+): (?:light-dark\((#\w{6}), (#\w{6})\)|(#\w{6}));/g)].map(
			([, name, light, night, single]) => [name, single ?? (dark ? night : light)]
		)
	);

function palette(theme: string, dark = false): Palette {
	const own = block(`:root[data-theme='${theme}']`);
	return { ...colours(block(':root'), dark || own.includes('color-scheme: dark')), ...colours(own, dark) };
}

function contrast(a: string, b: string) {
	const light = [a, b].map((hex) => {
		const [red, green, blue] = [1, 3, 5].map((at) => {
			const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
			return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
	});
	return (Math.max(...light) + 0.05) / (Math.min(...light) + 0.05);
}

test('solo acepta temas que existen', () => {
	expect(isTheme('invernal')).toBe(true);
	expect(isTheme('toString')).toBe(false);
	expect(themeOr('"><script>')).toBe('auto');
	expect(themeOr(undefined)).toBe('auto');
});

test.each([['auto', true], ...Object.keys(THEMES).map((theme) => [theme, false] as const)] as const)(
	'el tema %s se lee bien (noche: %s)',
	(theme, dark) => {
		if (theme !== 'auto') expect(block(`:root[data-theme='${theme}']`)).toContain('color-scheme');
		const scheme = theme === 'auto' ? block(':root') : block(`:root[data-theme='${theme}']`);
		expect(scheme).toContain(`color-scheme: ${schemeOf(theme as Theme)};`);
		expect(errorPage).toMatch(theme === 'auto' ? /%tema%/ : `data-theme='${theme}'`);
		const p = palette(theme, dark);
		for (const [text, back] of [
			['ink', 'ground'],
			['ink', 'sheet'],
			['fur', 'ground'],
			['fur', 'sheet'],
			['tail', 'ground'],
			['tail', 'sheet']
		])
			expect(contrast(p[text], p[back]), `${text} sobre ${back}`).toBeGreaterThanOrEqual(4.5);
		for (const back of ['ground', 'sheet'])
			expect(contrast(p.edge, p[back]), `borde sobre ${back}`).toBeGreaterThanOrEqual(3);
		expect(contrast(p.ground, p.ink), 'texto de los botones').toBeGreaterThanOrEqual(4.5);
		// Número del día y estado de ánimo elegido, sobre la miga.
		expect(contrast(ON_CRUMB, p.crumb), 'número sobre crumb').toBeGreaterThanOrEqual(4.5);
	}
);
