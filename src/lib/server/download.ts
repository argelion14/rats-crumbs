/** Valor de Content-Disposition. encodeURIComponent deja pasar signos, como el apóstrofo, que aquí separan campos. */
export const attachment = (name: string) =>
	`attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`)}`;
