import { build } from 'esbuild'
import { cp, copyFile, mkdir, writeFile } from 'node:fs/promises'

await build({
  entryPoints: ['src/lambda.ts', 'src/ops-lambda.ts', 'src/migrate-lambda.ts'],
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  packages: 'bundle',
  sourcemap: true,
  minify: true,
  metafile: true,
  loader: { '.sql': 'text' },
})

const apiPackageDir = 'dist/api-package'
await mkdir(apiPackageDir, { recursive: true })
await mkdir(`${apiPackageDir}/static`, { recursive: true })
await Promise.all([
  copyFile('dist/lambda.js', `${apiPackageDir}/lambda.js`),
  copyFile('rds-ca-bundle.pem', `${apiPackageDir}/rds-ca-bundle.pem`),
  writeFile(`${apiPackageDir}/package.json`, '{"type":"commonjs"}'),
])
await cp('node_modules/@fastify/swagger-ui/static', `${apiPackageDir}/static`, { recursive: true })
