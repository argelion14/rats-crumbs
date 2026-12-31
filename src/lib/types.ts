export type User = { id: number; name: string; role: 'admin' | 'reader' };

export type Reader = { id: number; name: string; active: boolean; lastSeen: number | null };

export type Media = {
	id: string;
	entryId: number | null;
	kind: 'image' | 'video';
	name: string;
	status: 'pending' | 'ready' | 'error';
	width: number | null;
	height: number | null;
	duration: number | null;
};

/** Un PDF que se está creando o ya se puede descargar. */
export type ExportJob = {
	id: string;
	title: string;
	/** Nombre del archivo al descargarlo. */
	name: string;
	status: 'waiting' | 'photos' | 'composing' | 'ready' | 'failed';
	/** Fotos preparadas y fotos en total. */
	done: number;
	total: number;
	/** Fotos y vídeos que no salen porque no se pudieron leer. */
	missing: number;
	/** Bytes del PDF terminado. */
	size: number;
};

export type Tag = { id: number; name: string; color: string };

export type Entry = {
	id: number;
	day: string;
	body: string;
	/** Del 1 (muy mal) al 5 (muy bien). */
	mood: number | null;
	/** «Solo para mí»: los lectores no la ven. */
	private: boolean;
	tags: Tag[];
	media: Media[];
};
