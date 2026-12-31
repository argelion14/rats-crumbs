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

export type Tag = { id: number; name: string; color: string };

export type Entry = {
	id: number;
	day: string;
	body: string;
	/** Del 1 (muy mal) al 5 (muy bien). */
	mood: number | null;
	tags: Tag[];
	media: Media[];
};
