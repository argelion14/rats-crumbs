// Regla del proyecto: Claude no crea ramas, salvo que se llamen «development».
// Claude Code ejecuta esto antes de cada comando; salir con 2 lo bloquea y le enseña el motivo.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

const ALLOWED = 'development';

/** Parte un comando en órdenes y cada orden en palabras, respetando las comillas. */
function split(text) {
	const orders = [[]];
	let word = null;
	const endWord = () => {
		if (word !== null) orders.at(-1).push(word);
		word = null;
	};
	const pattern = /'([^']*)'|"((?:\\.|[^"\\])*)"|\\\r?\n|\\(.)|([;&|\n(){}`])|(\s)|([^])/g;
	for (const [, single, double, escaped, end, space, char] of text.matchAll(pattern)) {
		const piece = single ?? double?.replace(/\\(["\\$`])/g, '$1') ?? (escaped && (/\w/.test(escaped) ? `\\${escaped}` : escaped)) ?? char;
		if (piece !== undefined) word = (word ?? '') + piece;
		else endWord();
		if (end && !space) orders.push([]);
	}
	endWord();
	return orders.filter((order) => order.length);
}

/** Valor de una opción: «-b x», «-bx», «-qb x» o «--create=x». */
function option(args, short, long) {
	for (const [i, arg] of args.entries()) {
		if (arg === '--') return;
		const [name, value] = arg.split('=');
		if (long.includes(name)) return value ?? args[i + 1] ?? '';
		const at = /^-[a-zA-Z]/.test(arg) ? [...arg].findIndex((letter, j) => j && short.includes(letter)) : -1;
		if (at > 0) return arg.slice(at + 1) || (args[i + 1] ?? '');
	}
}

const names = (args) => args.filter((arg) => !arg.startsWith('-') && !/^\d*[<>]/.test(arg));
const isHead = (ref) => ref?.startsWith('refs/heads/');

/** Ramas que crearía una orden de git. */
function created(args, exists) {
	// Opciones generales, como «-C carpeta».
	while (args[0]?.startsWith('-')) args = args.slice(/^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(args[0]) ? 2 : 1);
	const [command, ...rest] = args;
	const free = names(rest);
	if (command === 'checkout') return [option(rest, 'bB', ['--orphan'])];
	if (command === 'switch') return [option(rest, 'cC', ['--create', '--force-create', '--orphan'])];
	if (command === 'branch') {
		if (rest.some((arg) => /^(-[mMcC]|--move|--copy)$/.test(arg))) return [free.at(-1)];
		// Listar, borrar o cambiar de seguimiento no crea nada.
		if (rest.some((arg) => /^(-[a-z]*[ladDruv][a-z]*|--(list|all|remotes|delete|show-current|verbose|(no-)?merged|(no-)?contains|points-at|set-upstream-to.*|unset-upstream|edit-description|sort.*|format.*))$/.test(arg))) return [];
		return [free[0]];
	}
	if (command === 'worktree' && rest[0] === 'add') {
		const name = option(rest.slice(1), 'bB', ['--orphan']);
		if (name !== undefined) return [name];
		// Sin decir la rama, git crea una con el nombre de la carpeta.
		return free.length === 2 && !rest.some((arg) => /^(-d|--detach)$/.test(arg)) ? [basename(free[1])] : [];
	}
	if (command === 'stash' && rest[0] === 'branch') return [free[1]];
	if (command === 'update-ref') return isHead(free[0]) && !rest.includes('-d') ? [free[0].slice(11)] : [];
	if (command === 'symbolic-ref') return isHead(free[1]) ? [free[1].slice(11)] : [];
	if (command === 'push' && !rest.some((arg) => /^(-d|--delete)$/.test(arg)))
		return free.slice(1).flatMap((spec) => {
			const [from, to = from] = spec.replace(/^\+/, '').split(':');
			const name = to.replace(/^refs\/heads\//, '');
			// Se puede subir a una rama que ya está en GitHub. Las etiquetas no son ramas.
			return !from || name === 'HEAD' || to.startsWith('refs/tags/') || exists(name) ? [] : [name];
		});
	if (command === 'fetch') return free.slice(1).flatMap((spec) => spec.split(':')[1]?.replace(/^refs\/heads\//, '') ?? []).filter((name) => !name.startsWith('refs/'));
	return [];
}

function branches(text, exists) {
	return split(text).flatMap((order) => {
		// Órdenes dentro de otra: bash -c "…", eval "…", powershell -Command "…".
		const inner = order.flatMap((word, i) => (/^(-\w*c|-command|eval)$/i.test(order[i - 1] ?? '') && /\s/.test(word) ? branches(word, exists) : []));
		// Delante puede haber variables o programas como «timeout 60».
		const at = order.findIndex((word) => /(^|[\\/])git(\.exe)?$/i.test(word));
		const direct = at >= 0 && order.slice(0, at).every((word) => /^(\w+=.*|-.*|\d+\w?|sudo|env|time|timeout|nohup|exec|command|then|do|else|if|while|!)$/.test(word));
		return [...inner, ...(direct ? created(order.slice(at + 1), exists) : [])];
	});
}

const { tool_name: tool, tool_input: input = {}, cwd } = JSON.parse(readFileSync(0, 'utf8'));
const exists = (name) => {
	try {
		execFileSync('git', ['show-ref', '--verify', '--quiet', `refs/remotes/origin/${name}`], { cwd, stdio: 'ignore' });
		return true;
	} catch {
		return false;
	}
};
const wanted =
	tool === 'EnterWorktree' && !input.path
		? ['(la del worktree)']
		: tool === 'Agent' && input.isolation === 'worktree'
			? ['(la del worktree)']
			: branches(String(input.command ?? ''), exists);
const wrong = wanted.filter((name) => name !== undefined && name !== ALLOWED);
if (wrong.length) {
	console.error(`Regla del proyecto: no se crean ramas nuevas, solo «${ALLOWED}». Bloqueada: ${wrong.join(', ')}. Trabaja en ${ALLOWED}.`);
	process.exit(2);
}
