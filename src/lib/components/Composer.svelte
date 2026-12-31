<script lang="ts">
	import { enhance } from '$app/forms';
	import { beforeNavigate } from '$app/navigation';
	import { Autosave, type SaveState } from '#lib/autosave.ts';
	import { isDay, today } from '#lib/dates.ts';
	import type { Draft, DraftContent, Entry, Media, Tag } from '#lib/types.ts';
	import { onMount, untrack } from 'svelte';
	import { Upload } from 'tus-js-client';
	import MoodPicker from './MoodPicker.svelte';
	import TagPicker from './TagPicker.svelte';

	let {
		entry,
		tags,
		draft,
		action,
		message
	}: { entry?: Entry; tags: Tag[]; draft: Draft | null; action?: string; message?: string } = $props();

	type Item = {
		key: number;
		id?: string;
		name: string;
		kind: 'image' | 'video';
		preview?: string;
		progress: number;
		error?: string;
		upload?: Upload;
	};

	let nextKey = 0;
	// La nota de partida solo se lee al abrir el formulario: después manda lo que se escribe.
	const start = untrack(() => entry);
	let body = $state(start?.body ?? '');
	let mood = $state(start?.mood ?? null);
	let hidden = $state(start?.private ?? true);
	let selected = $state(start?.tags.map((tag) => tag.id) ?? []);
	let day = $state(start?.day ?? today());
	const toItem = (media: Media): Item => ({
		key: nextKey++,
		id: media.id,
		name: media.name,
		kind: media.kind,
		preview: media.status === 'ready' ? `/media/${media.id}/mini` : undefined,
		progress: 1
	});
	let items = $state<Item[]>((start?.media ?? []).map(toItem));
	let saving = $state(false);
	const uploading = $derived(items.filter((item) => !item.id && !item.error).length);
	const canSave = $derived(!saving && !uploading && (!!body.trim() || items.some((item) => item.id)));

	const content = $derived<DraftContent>({
		body,
		day,
		mood,
		private: hidden,
		tags: [...selected].sort((a, b) => a - b),
		media: items.flatMap((item) => item.id ?? [])
	});
	/** Lo que había antes de tocar nada: si se vuelve a ello, no hace falta borrador. */
	const untouched = start && JSON.stringify(untrack(() => content));
	const isEmpty = (value: DraftContent) => !value.body.trim() && !value.media.length && !value.tags.length && !value.mood;

	let status = $state<SaveState>({ kind: 'idle' });
	/** Borrador encontrado al abrir. Hasta decidir qué hacer con él no se puede escribir encima. */
	let found = $state<(Omit<Draft, 'token'> & { known: string[]; local?: boolean }) | null>(untrack(() => draft && { ...draft, known: [draft.token] }));
	/** La nota publicada, cuando otro dispositivo la ha cambiado mientras se editaba aquí. */
	let newer = $state<Entry>();
	let autosave: Autosave | undefined;
	let known = $state('');
	let base = $state(start?.revision ?? null);

	function apply(value: DraftContent, media: Media[]) {
		body = value.body;
		day = value.day || today();
		mood = value.mood;
		hidden = value.private;
		selected = value.tags.filter((id) => tags.some((tag) => tag.id === id));
		items = media.map(toItem);
	}

	onMount(() => {
		// El servidor puede estar en otra zona horaria: la fecha buena es la del navegador.
		if (!start) day = today();
		let storage: Storage | null = null;
		try {
			storage = localStorage;
		} catch {
			// El navegador no deja guardar nada: queda el borrador del servidor.
		}
		autosave = new Autosave({
			note: start?.id ?? 0,
			base,
			storage,
			onstate: (next) => {
				status = next;
				known = autosave!.known.join(' ');
			}
		});
		const local = autosave.readLocal();
		if (local) {
			// Lo último de este navegador no llegó al servidor.
			const names = new Map([...(draft?.media ?? []), ...(start?.media ?? [])].map((media) => [media.id, media]));
			found = {
				known: local.known,
				base: local.base,
				content: local.content,
				media: local.content.media.map(
					(id) => names.get(id) ?? { id, entryId: null, kind: 'image', name: 'Archivo subido', status: 'pending', width: null, height: null, duration: null }
				),
				when: new Date(local.at).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' }),
				local: true
			};
		}
		const leave = () => document.visibilityState === 'hidden' && autosave!.flush(true);
		const online = () => autosave!.flush();
		document.addEventListener('visibilitychange', leave);
		addEventListener('online', online);
		return () => {
			document.removeEventListener('visibilitychange', leave);
			removeEventListener('online', online);
			void autosave!.flush(true);
			autosave!.stop();
		};
	});

	let last = untrack(() => JSON.stringify(content));
	$effect(() => {
		const now = JSON.stringify(content);
		if (now === last) return;
		last = now;
		if (found) return;
		autosave?.update(untouched ? (now === untouched ? null : content) : isEmpty(content) ? null : content);
	});

	function recover() {
		const { content: value, media, known: versions, base: from, local } = found!;
		found = null;
		apply(value, media);
		last = JSON.stringify(content);
		autosave!.adopt($state.snapshot(versions), from);
		base = from;
		known = versions.join(' ');
		// Lo que solo estaba en este navegador se envía ya.
		if (local) autosave!.update($state.snapshot(content));
	}
	async function discard() {
		const { local, known: versions } = found!;
		const token = draft?.token ?? '';
		autosave!.adopt([token], start?.revision ?? null);
		if (local && draft && !versions.includes(token)) {
			// El del servidor lo escribió otro dispositivo: se pregunta por él aparte.
			found = { ...draft, known: [token] };
			return;
		}
		found = null;
		if (token) {
			autosave!.update(null);
			await autosave!.flush();
		}
	}

	function takeOther() {
		if (status.kind !== 'conflict') return;
		const { other } = status;
		if (!other) {
			// Lo publicado puede haber cambiado: se empieza con lo último.
			autosave!.adopt([''], null);
			location.reload();
			return;
		}
		apply(other.content, other.media);
		last = JSON.stringify(content);
		base = other.base;
		autosave!.adopt([other.token], base);
		known = other.token;
	}

	function clear() {
		body = '';
		mood = null;
		hidden = true;
		selected = [];
		items = [];
		day = today();
	}

	beforeNavigate((navigation) => {
		if (saving || (!uploading && !autosave?.atRisk)) return;
		const text = uploading ? 'Hay archivos subiéndose. ¿Salir sin terminar?' : 'Esta nota no está guardada. ¿Salir sin guardarla?';
		if (navigation.willUnload || !confirm(text)) navigation.cancel();
	});

	let queue = Promise.resolve();
	const cancelled = new Map<number, () => void>();

	function add(event: Event & { currentTarget: HTMLInputElement }) {
		for (const file of event.currentTarget.files ?? []) {
			const key = nextKey++;
			const kind = file.type.startsWith('video/') ? 'video' : 'image';
			items.push({
				key,
				name: file.name,
				kind,
				preview: kind === 'image' ? URL.createObjectURL(file) : undefined,
				progress: 0
			});
			queue = queue.then(() => send(key, file));
		}
		event.currentTarget.value = '';
	}

	function send(key: number, file: File) {
		const find = () => items.find((item) => item.key === key);
		if (!find()) return Promise.resolve();
		return new Promise<void>((resolve) => {
			const upload = new Upload(file, {
				endpoint: '/api/subidas',
				chunkSize: 8 * 1024 * 1024,
				retryDelays: [0, 1000, 3000, 5000, 10_000, 20_000, 30_000, 60_000],
				metadata: { filename: file.name },
				removeFingerprintOnSuccess: true,
				onProgress: (sent, total) => {
					const item = find();
					if (item) item.progress = total ? sent / total : 0;
				},
				onSuccess: () => {
					const item = find();
					if (item) item.id = upload.url!.split('/').pop();
					resolve();
				},
				onError: (error) => {
					const item = find();
					const status = 'originalResponse' in error ? error.originalResponse?.getStatus() : undefined;
					if (item)
						item.error =
							status === 415
								? 'Este tipo de archivo no se admite'
								: status === 401
									? 'La sesión ha caducado. Vuelve a entrar'
									: 'No se ha podido subir. Quítalo y vuelve a añadirlo';
					resolve();
				}
			});
			find()!.upload = upload;
			// Al quitar un archivo a medias, la cola pasa al siguiente.
			cancelled.set(key, resolve);
			upload.findPreviousUploads().then((previous) => {
				if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
				if (find()) upload.start();
			});
		});
	}

	function remove(item: Item) {
		items = items.filter((other) => other.key !== item.key);
		const isSaved = start?.media.some((media) => media.id === item.id);
		if (item.id && !isSaved) fetch(`/api/media/${item.id}`, { method: 'DELETE' });
		if (!item.id) {
			item.upload?.abort(true).catch(() => {});
			cancelled.get(item.key)?.();
		}
	}
</script>

{#if found}
	<div class="notice" role="region" aria-label="Borrador sin guardar">
		<p><strong>Tienes un borrador sin guardar{found.local ? ' en este navegador' : ''}</strong>, del {found.when}.</p>
		<p class="excerpt">{found.content.body.trim() || (found.media.length === 1 ? '1 archivo, sin texto' : `${found.media.length} archivos, sin texto`)}</p>
		<div class="choices">
			<button class="button" type="button" onclick={recover}>Recuperar borrador</button>
			<button class="button quiet" type="button" onclick={discard}>Descartar</button>
		</div>
	</div>
{/if}
{#if status.kind === 'conflict'}
	<div class="notice" role="alert">
		{#if status.other}
			<p><strong>Otro dispositivo ha cambiado este borrador</strong>, el {status.other.when}. Elige cuál conservar:</p>
			<p class="excerpt">{status.other.content.body.trim() || 'Sin texto'}</p>
			<div class="choices">
				<button class="button" type="button" onclick={takeOther}>Usar el del otro dispositivo</button>
				<button class="button quiet" type="button" onclick={() => autosave!.keepMine()}>Quedarme con el de aquí</button>
			</div>
		{:else}
			<p><strong>Este borrador ya se guardó o se descartó en otro dispositivo.</strong> Lo que has escrito aquí sigue abajo.</p>
			<div class="choices">
				<button class="button" type="button" onclick={takeOther}>Descartar lo de aquí</button>
				<button class="button quiet" type="button" onclick={() => autosave!.keepMine()}>Seguir escribiendo</button>
			</div>
		{/if}
	</div>
{/if}
<form
	method="POST"
	{action}
	inert={!!found}
	{@attach enhance(async ({ formData }) => {
		saving = true;
		await autosave?.pause();
		formData.set('draft', autosave?.known.join(' ') ?? '');
		return async ({ result, update }) => {
			if (result.type === 'redirect') {
				// El borrador ya no hace falta: se ha convertido en la nota.
				autosave?.adopt([''], null);
				if (!entry) clear();
				last = JSON.stringify(content);
			}
			newer = result.type === 'failure' ? (result.data?.current as Entry | undefined) : undefined;
			await update({ reset: false });
			saving = false;
			autosave?.resume();
		};
	})}
>
	<input type="hidden" name="draft" value={known} />
	{#if base}<input type="hidden" name="base" value={base} />{/if}
	<label class="hidden" for="body">Nota</label>
	<textarea
		id="body"
		name="body"
		rows={entry ? 8 : 3}
		placeholder="¿Qué ha pasado hoy?"
		bind:value={body}
	></textarea>

	{#if items.length}
		<ul>
			{#each items as item (item.key)}
				<li>
					{#if item.id}<input type="hidden" name="media" value={item.id} />{/if}
					{#if item.preview}<img src={item.preview} alt="" />{:else}<span class="kind">{item.kind === 'video' ? 'Vídeo' : 'Foto'}</span>{/if}
					<div class="what">
						<span class="name">{item.name}</span>
						{#if item.error}
							<span class="error" role="alert">{item.error}</span>
						{:else if !item.id}
							<progress value={item.progress} aria-label="Subiendo {item.name}"></progress>
						{:else}
							<span class="done">Subido</span>
						{/if}
					</div>
					<button type="button" onclick={() => remove(item)} aria-label="Quitar {item.name}">Quitar</button>
				</li>
			{/each}
		</ul>
	{/if}

	<div class="about">
		<MoodPicker bind:mood />
		<TagPicker {tags} bind:selected />
		<label class="check">
			<input type="checkbox" name="private" bind:checked={hidden} />
			<span>Solo para mí <span class="hint">{hidden ? '' : 'Los lectores podrán ver esta nota'}</span></span>
		</label>
	</div>

	{#if message}<p class="error" role="alert">{message}</p>{/if}
	{#if newer}
		<div class="newer" role="alert">
			<p><strong>Esta nota ha cambiado en otro dispositivo</strong> desde que la abriste. Si guardas, lo de aquí sustituirá a esto:</p>
			<p class="excerpt">{newer.body || 'Sin texto'}</p>
			<div class="choices">
				<button class="button danger" name="overwrite" value={newer.revision}>Guardar lo de aquí</button>
				<a class="button quiet" href="/?mes={newer.day.slice(0, 7)}#dia-{newer.day}">Ver la nota en el diario</a>
			</div>
		</div>
	{/if}

	<p class="saved" role="status">
		{#if status.kind === 'saved'}Guardado como borrador
		{:else if status.kind === 'offline' || status.kind === 'session'}
			{status.kind === 'session' ? 'La sesión ha caducado.' : 'Sin conexión con el diario.'}
			{status.stored ? 'Guardado en este navegador.' : 'Sin guardar: no cierres esta página.'}
			{#if status.kind === 'session'}<a href="/entrar">Vuelve a entrar</a>{/if}
		{/if}
	</p>
	<div class="actions">
		<label class="button quiet add">
			Añadir fotos o vídeos
			<input
				class="hidden"
				type="file"
				multiple
				accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif,video/*,.mkv"
				onchange={add}
			/>
		</label>
		<label class="day">
			<span class="hidden">Fecha</span>
			<input class="field" type="date" name="day" required bind:value={day} />
		</label>
		<button class="button save" disabled={!canSave || !isDay(day)}>
			{#if uploading}Subiendo {uploading}{:else if saving}Guardando{:else}Guardar nota{/if}
		</button>
	</div>
</form>

<style>
	form {
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--sheet);
	}
	form:focus-within {
		box-shadow: 0 0 0 2px var(--line);
	}
	textarea {
		display: block;
		width: 100%;
		min-height: 5rem;
		padding: 0;
		border: 0;
		background: none;
		font: 1.125rem/1.6 var(--text);
		resize: vertical;
		field-sizing: content;
	}
	textarea:focus-visible {
		outline: none;
	}
	textarea::placeholder {
		color: var(--fur);
		opacity: 1;
	}
	ul {
		margin: 0.75rem 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.375rem 0;
	}
	li img,
	.kind {
		display: grid;
		place-items: center;
		flex: none;
		width: 3.5rem;
		height: 3.5rem;
		border-radius: 0.375rem;
		background: var(--line);
		font-size: 0.8125rem;
		object-fit: cover;
	}
	.what {
		flex: 1;
		min-width: 0;
		font-size: 0.9375rem;
	}
	.what > * {
		display: block;
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.done {
		color: var(--fur);
	}
	progress {
		width: 100%;
		accent-color: var(--crumb);
	}
	li button {
		min-height: 2.75rem;
		border: 0;
		background: none;
		text-decoration: underline;
	}
	.about {
		display: grid;
		gap: 0.75rem;
		margin-top: 0.75rem;
		padding-top: 0.75rem;
		border-top: 1.5px solid var(--line);
	}
	.check {
		align-items: center;
		min-height: 2.75rem;
	}
	.check input {
		margin: 0;
	}
	.hint {
		margin-left: 0.5rem;
		color: var(--fur);
		font-size: 0.9375rem;
	}
	form[inert] {
		opacity: 0.5;
	}
	.notice,
	.newer {
		margin-bottom: 0.75rem;
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--sheet);
		box-shadow: inset 0 0 0 2px var(--crumb);
	}
	.newer {
		margin: 0.75rem 0 0;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.excerpt {
		display: -webkit-box;
		overflow: hidden;
		margin: 0.5rem 0 0.75rem;
		color: var(--fur);
		font: 1rem/1.5 var(--text);
		overflow-wrap: anywhere;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
	}
	.saved {
		min-height: 1.5rem;
		margin-top: 0.5rem;
		color: var(--fur);
		font-size: 0.875rem;
		text-align: right;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}
	.add {
		position: relative;
		cursor: pointer;
	}
	.add:focus-within {
		outline: 3px solid var(--tail);
		outline-offset: 2px;
	}
	.save {
		margin-left: auto;
	}
	@media (max-width: 34rem) {
		.day {
			flex: 1;
		}
		.add,
		.save {
			width: 100%;
		}
	}
</style>
