import type { Scope } from '#lib/server/access.ts';
import type { User } from '#lib/types.ts';

declare global {
	namespace App {
		interface Locals {
			user: User | null;
			/** Las notas que puede leer quien abre la página. */
			scope: Scope;
		}
	}
}

export {};
