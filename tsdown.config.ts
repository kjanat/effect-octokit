import { defineConfig } from 'tsdown';

export default defineConfig({
	entry: ['src/index.ts'],
	format: 'esm',
	platform: 'neutral',
	target: 'es2022',
	dts: true,
	fixedExtension: true,
	sourcemap: true,
	clean: true,
});
