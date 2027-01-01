import { spawnSync } from 'node:child_process';
import { expect, test } from 'vitest';

/** Si el hook de Claude Code deja pasar la llamada. */
function allowed(command: string, tool = 'Bash', input: object = { command }) {
	const { status, stderr } = spawnSync(process.execPath, ['.claude/hooks/ramas.mjs'], {
		input: JSON.stringify({ tool_name: tool, tool_input: input, cwd: process.cwd() }),
		encoding: 'utf8'
	});
	expect([0, 2], stderr).toContain(status);
	return status === 0;
}

test.each([
	'git checkout -b claude/algo',
	'git checkout -qb algo',
	'cd wt && git checkout -q -b algo origin/main',
	'git -C "D:/una carpeta" switch -c algo',
	'git switch --create=algo',
	'git checkout --orphan algo',
	'git branch algo',
	'git branch -m development algo',
	'git branch "$RAMA"',
	'git worktree add ../algo',
	'git worktree add -b algo ../x',
	'git push origin HEAD:rama-que-no-existe',
	'git push -u origin rama-que-no-existe 2>&1 | tail -1',
	'git update-ref refs/heads/algo HEAD',
	'bash -c "git checkout -b algo"',
	'timeout 60 git branch algo'
])('bloquea: %s', (command) => expect(allowed(command)).toBe(false));

test.each([
	'git checkout -b development origin/development',
	'git switch -c development',
	'git checkout development',
	'git checkout -- src/app.css',
	'git branch',
	'git branch -a',
	'git branch -vv',
	'git branch --show-current',
	'git branch -D algo',
	'git push origin development',
	'git push origin HEAD:development',
	'git push origin --delete algo',
	'git push origin :algo',
	'git push',
	'git commit -m "no uses git checkout -b algo"',
	'git log --oneline -5 && git status',
	'git fetch origin',
	'grep -rn "git branch algo" README.md',
	'npm test'
])('deja pasar: %s', (command) => expect(allowed(command)).toBe(true));

test('tampoco crea ramas con worktrees de Claude', () => {
	expect(allowed('', 'EnterWorktree', {})).toBe(false);
	expect(allowed('', 'Agent', { isolation: 'worktree' })).toBe(false);
	expect(allowed('', 'Agent', { prompt: 'x' })).toBe(true);
	expect(allowed('git checkout -b algo', 'PowerShell')).toBe(false);
});
