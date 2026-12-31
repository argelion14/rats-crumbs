import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: { runes: ({ filename }) => (filename.includes('node_modules') ? undefined : true) },
			adapter: adapter(),
			// La app se abre desde varias direcciones (la IP de casa, otra fuera de casa), y la
			// comprobación de SvelteKit solo admite una. La sustituye la de src/hooks.server.ts.
			csrf: { trustedOrigins: ['*'] }
		})
	],
	test: { include: ['tests/**/*.test.ts'] }
});
