import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { bumpFor, nextVersion, releasePlan } from '../.github/scripts/version.ts';
import { isNewer, noticeOf, noticeText, parseVersion, type VersionInfo } from '../src/lib/version.ts';

const dir = mkdtempSync(join(tmpdir(), 'version-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test('los commits deciden qué número sube', () => {
	expect(bumpFor(['fix: a', 'docs: b', 'sin formato'])).toBe('patch');
	expect(bumpFor(['fix: a', 'feat: b'])).toBe('minor');
	expect(bumpFor(['feat(fotos): b'])).toBe('minor');
	expect(bumpFor(['feature: no es feat'])).toBe('patch');
	expect(bumpFor(['feat: b', 'fix(api)!: c'])).toBe('major');
	expect(bumpFor(['fix: a\n\nBREAKING CHANGE: quita algo'])).toBe('major');
	expect(bumpFor(['docs: explica qué es un BREAKING CHANGE', 'fix: cuidado!: no'])).toBe('patch');
	expect(nextVersion(null, ['feat!: todo'])).toEqual({ version: '0.1.0', bump: 'inicial' });
	expect(nextVersion('v1.9.9', ['feat: b']).version).toBe('1.10.0');
	expect(nextVersion('v0.4.2', ['feat!: b']).version).toBe('1.0.0');
});

// Lanza git muchas veces: en un equipo ocupado puede pasar de los 5 segundos por defecto.
test('calcula la versión desde el historial de git', { timeout: 30_000 }, () => {
	const git = (...args: string[]) =>
		execFileSync(
			'git',
			['-c', 'user.name=CI', '-c', 'user.email=ci@example.com', '-c', 'commit.gpgSign=false', '-c', 'tag.gpgSign=false', ...args],
			{ cwd: dir, stdio: 'pipe' }
		);
	const commit = (message: string) => git('commit', '--allow-empty', '-m', message);
	git('init', '-q');
	commit('feat: primera');
	expect(releasePlan('HEAD', dir)).toMatchObject({ base: null, version: '0.1.0', released: null });
	git('tag', 'v0.9.0');
	commit('fix: una');
	git('tag', 'v0.10.0');
	expect(releasePlan('HEAD', dir).released).toBe('v0.10.0');
	// Un commit anterior ya va incluido en la última versión.
	expect(releasePlan('HEAD~1', dir).released).toBeTruthy();
	commit('fix: otra');
	git('tag', 'v0.11.0-rc.1');
	expect(releasePlan('HEAD', dir)).toEqual({ base: 'v0.10.0', version: '0.10.1', bump: 'patch', released: null });
	commit('feat: algo');
	commit('docs: algo');
	expect(releasePlan('HEAD', dir).version).toBe('0.11.0');
	commit('refactor!: algo');
	expect(releasePlan('HEAD', dir).version).toBe('1.0.0');
});

test('compara como SemVer y no como texto', () => {
	expect(isNewer('0.9.0', 'v0.10.0')).toBe(true);
	expect(isNewer('0.10.0', '0.9.0')).toBe(false);
	expect(isNewer('1.0.0', 'v1.0.0')).toBe(false);
	expect(isNewer('1.0.0-rc.1', '1.0.0')).toBe(true);
	expect(isNewer('1.0.0', '1.0.1-rc.1')).toBe(true);
	expect(isNewer('dev', '1.0.0')).toBe(false);
	expect(isNewer('1.0.0', null)).toBe(false);
	expect(parseVersion('1.2')).toBeNull();
	expect(parseVersion('v1.2.3')).toBe('1.2.3');
});

test('estados del aviso', () => {
	const info: VersionInfo = {
		current: '1.0.0',
		latest: '1.0.0',
		updateAvailable: false,
		releaseUrl: null,
		checkedAt: null,
		error: null
	};
	expect(noticeText(info)).toBe('Al día');
	expect(noticeText({ ...info, latest: '1.1.0', updateAvailable: true })).toBe('Actualización disponible: v1.1.0');
	expect(noticeText({ ...info, error: 'x' })).toBe('No se pudo comprobar');
	expect(noticeText({ ...info, current: 'dev', error: 'x' })).toBe('Compilación de desarrollo');
	expect(noticeOf({ ...info, latest: null })).toBe('unchecked');
	expect(noticeOf({ ...info, latest: '1.1.0', updateAvailable: true, error: 'x' })).toBe('available');
});
