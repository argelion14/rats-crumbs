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

export type Entry = { id: number; day: string; body: string; media: Media[] };
