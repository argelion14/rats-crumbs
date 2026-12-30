/**
 * Impide que otra web envíe formularios o subidas en nombre de quien tiene la sesión abierta:
 * lo que modifica algo debe salir de una página servida en esta misma dirección.
 */
export function isForeignRequest(request: Request, host: string | null) {
	if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return false;
	const origin = request.headers.get('origin');
	if (!origin || !host || !URL.canParse(origin)) return true;
	return new URL(origin).host !== host;
}
