/** Del 1 al 5: el valor que se guarda es la posición más uno. */
export const MOODS = ['Muy mal', 'Mal', 'Normal', 'Bien', 'Muy bien'] as const;

export const moodName = (mood: number) => MOODS[mood - 1];

/** Lee el valor de un formulario o de la dirección. Lo que no sea un nivel da null. */
export function parseMood(value: unknown) {
	const mood = Number(value);
	return Number.isInteger(mood) && mood >= 1 && mood <= MOODS.length ? mood : null;
}
