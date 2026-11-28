import { build } from 'esbuild'

await build({
  entryPoints: ['src/lambda.ts', 'src/ops-lambda.ts', 'src/migrate-lambda.ts'],
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  packages: 'bundle',
  sourcemap: true,
  minify: true,
  metafile: true,
  loader: { '.sql': 'text' },
})
