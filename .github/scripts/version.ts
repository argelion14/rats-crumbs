/** Calcula la versión siguiente a partir del último tag estable y los commits posteriores. */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

export type Bump = 'inicial' | 'major' | 'minor' | 'patch';
export type Plan = { base: string | null; version: string; bump: Bump; released: string | null };

const STABLE = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function bumpFor(messages: string[]): Exclude<Bump, 'inicial'> {
	const subjects = messages.map((message) => message.trimStart().split('\n', 1)[0]);
	if (
		subjects.some((subject) => /^[a-z]+(\([^)]+\))?!:/i.test(subject)) ||
		messages.some((message) => /^BREAKING[ -]CHANGE: /m.test(message))
	)
		return 'major';
	return subjects.some((subject) => /^feat(\([^)]+\))?:/i.test(subject)) ? 'minor' : 'patch';
}

export function nextVersion(base: string | null, messages: string[]): { version: string; bump: Bump } {
	if (!base) return { version: '0.1.0', bump: 'inicial' };
	const [major, minor, patch] = STABLE.exec(base)!.slice(1).map(Number);
	const bump = bumpFor(messages);
	const version = {
		major: `${major + 1}.0.0`,
		minor: `${major}.${minor + 1}.0`,
		patch: `${major}.${minor}.${patch + 1}`
	}[bump];
	return { version, bump };
}

export function releasePlan(sha: string, cwd = process.cwd()): Plan {
	const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
	const stable = (...filter: string[]) =>
		git('tag', '--sort=-v:refname', ...filter).split('\n').filter((tag) => STABLE.test(tag));

	const base = stable('--merged', sha)[0] ?? null;
	const messages = base ? git('log', '--format=%B%x00', `${base}..${sha}`).split('\0') : [];
	return { base, ...nextVersion(base, messages), released: stable('--contains', sha)[0] ?? null };
}

if (import.meta.main) {
	const { SHA, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
	const { base, version, bump, released } = releasePlan(SHA!);
	appendFileSync(GITHUB_OUTPUT!, `version=${version}\nreleased=${released ?? ''}\n`);
	appendFileSync(
		GITHUB_STEP_SUMMARY!,
		released
			? `Este commit ya está incluido en ${released}. No hay nada que publicar.\n`
			: `## ${base ?? 'Sin versión previa'} → v${version} (${bump})\n\nCommit ${SHA}\n`
	);
}
