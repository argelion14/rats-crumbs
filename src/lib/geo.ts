export type Coords = { lat: number; lon: number };

/** Punto de una foto en el mapa. */
export type Place = Coords & {
	id: string;
	entryId: number;
	/** Día de la nota. */
	day: string;
	/** Fecha y hora de la cámara, sin zona horaria: «2026-12-06T18:20». */
	takenAt: string | null;
};

/** Muchas cámaras sin señal escriben 0, 0, que es un punto en medio del Atlántico. */
export const isCoords = (lat: number, lon: number) =>
	Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0);

/** Lee «40.4168, -3.7038», que es como las copian los mapas. */
export function parseCoords(text: string): Coords | null {
	const match = text.trim().match(/^(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
	if (!match) return null;
	const [lat, lon] = [Number(match[1]), Number(match[2])];
	return isCoords(lat, lon) ? { lat, lon } : null;
}

/** Cinco decimales son más o menos un metro. */
export const writeCoords = ({ lat, lon }: Coords) => `${lat.toFixed(5)}, ${lon.toFixed(5)}`;

export const mapLink = ({ lat, lon }: Coords) =>
	`https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=16/${lat.toFixed(5)}/${lon.toFixed(5)}`;
