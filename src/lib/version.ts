import semver from 'semver';

export type VersionInfo = {
	/** Versión instalada sin la «v», o «dev». */
	current: string;
	latest: string | null;
	updateAvailable: boolean;
	releaseUrl: string | null;
	checkedAt: string | null;
	error: string | null;
};
export type Notice = 'dev' | 'available' | 'error' | 'current' | 'unchecked';

/** Acepta «1.2.3» y «v1.2.3». Lo que no sea SemVer da null. */
export const parseVersion = (value: unknown) =>
	typeof value === 'string' ? (semver.valid(value.trim()) ?? null) : null;

export function isNewer(current: string, latest: string | null) {
	const installed = parseVersion(current);
	const candidate = parseVersion(latest);
	return !!installed && !!candidate && semver.gt(candidate, installed);
}

/** Una versión nueva ya conocida se sigue avisando aunque la última consulta haya fallado. */
export function noticeOf(info: VersionInfo): Notice {
	if (info.current === 'dev') return 'dev';
	if (info.updateAvailable) return 'available';
	if (info.error) return 'error';
	return info.latest ? 'current' : 'unchecked';
}

export const noticeText = (info: VersionInfo) =>
	({
		dev: 'Compilación de desarrollo',
		available: `Actualización disponible: v${info.latest}`,
		error: 'No se pudo comprobar',
		current: 'Al día',
		unchecked: 'Sin comprobar'
	})[noticeOf(info)];

export const UPDATE_COMMAND = 'docker compose pull && docker compose up -d';
