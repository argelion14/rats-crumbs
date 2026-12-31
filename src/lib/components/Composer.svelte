<script lang="ts">
	import { enhance } from '$app/forms';
	import { beforeNavigate } from '$app/navigation';
	import { isDay, today } from '#lib/dates.ts';
	import type { Entry, Tag } from '#lib/types.ts';
	import { onMount, untrack } from 'svelte';
	import { Upload } from 'tus-js-client';
	import MoodPicker from './MoodPicker.svelte';
	import TagPicker from './TagPicker.svelte';

	let {
		entry,
		tags,
		action,
		message
	}: { entry?: Entry; tags: Tag[]; action?: string; message?: string } = $props();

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
	let items = $state<Item[]>(
		(start?.media ?? []).map((media) => ({
			key: nextKey++,
			id: media.id,
			name: media.name,
			kind: media.kind,
			preview: media.status === 'ready' ? `/media/${media.id}/mini` : undefined,
			progress: 1
		}))
	);
	let saving = $state(false);
	let dirty = $state(false);
	const uploading = $derived(items.filter((item) => !item.id && !item.error).length);
	const canSave = $derived(!saving && !uploading && (!!body.trim() || items.some((item) => item.id)));

	// El servidor puede estar en otra zona horaria: la fecha buena es la del navegador.
	onMount(() => {
		if (!start) day = today();
	});

	beforeNavigate((navigation) => {
		if (!dirty || saving) return;
		if (navigation.willUnload || !confirm('Esta nota no está guardada. ¿Salir sin guardarla?'))
			navigation.cancel();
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
		dirty = true;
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
		dirty = true;
		const isSaved = start?.media.some((media) => media.id === item.id);
		if (item.id && !isSaved) fetch(`/api/media/${item.id}`, { method: 'DELETE' });
		if (!item.id) {
			item.upload?.abort(true).catch(() => {});
			cancelled.get(item.key)?.();
		}
	}
</script>

<form
	method="POST"
	{action}
	{@attach enhance(() => {
		saving = true;
		return async ({ result, update }) => {
			if (result.type === 'redirect') {
				dirty = false;
				if (!entry) {
					body = '';
					mood = null;
					hidden = true;
					selected = [];
					items = [];
					day = today();
				}
			}
			await update({ reset: false });
			saving = false;
		};
	})}
>
	<label class="hidden" for="body">Nota</label>
	<textarea
		id="body"
		name="body"
		rows={entry ? 8 : 3}
		placeholder="¿Qué ha pasado hoy?"
		bind:value={body}
		oninput={() => (dirty = true)}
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
		<MoodPicker bind:mood onchange={() => (dirty = true)} />
		<TagPicker {tags} bind:selected onchange={() => (dirty = true)} />
		<label class="check">
			<input type="checkbox" name="private" bind:checked={hidden} onchange={() => (dirty = true)} />
			<span>Solo para mí <span class="hint">{hidden ? '' : 'Los lectores podrán ver esta nota'}</span></span>
		</label>
	</div>

	{#if message}<p class="error" role="alert">{message}</p>{/if}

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
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.75rem;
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
