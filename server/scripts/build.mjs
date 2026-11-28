import { build } from 'esbuild'
import { cp, copyFile, mkdir, writeFile } from 'node:fs/promises'

const TARGETS = {
  api: {
    entryPoint: 'src/lambdas/api.lambda.ts',
    outfile: 'dist/lambda.js',
    packageDir: 'dist/api-package',
    packageHandlerName: 'lambda.js',
    includeSwaggerStatic: true,
  },
  ops: {
    entryPoint: 'src/lambdas/ops.lambda.ts',
    outfile: 'dist/ops-lambda.js',
    packageDir: 'dist/ops-package',
    packageHandlerName: 'ops-lambda.js',
    includeSwaggerStatic: false,
  },
  migrate: {
    entryPoint: 'src/lambdas/migrate.lambda.ts',
    outfile: 'dist/migrate-lambda.js',
    packageDir: 'dist/migrate-package',
    packageHandlerName: 'migrate-lambda.js',
    includeSwaggerStatic: false,
  },
}

const requestedTarget = process.argv[2] ?? 'all'
const targetsToBuild =
  requestedTarget === 'all'
    ? Object.values(TARGETS)
    : TARGETS[requestedTarget]
      ? [TARGETS[requestedTarget]]
      : (() => {
          throw new Error(`Unknown build target "${requestedTarget}". Expected one of: all, ${Object.keys(TARGETS).join(', ')}`)
        })()

for (const target of targetsToBuild) {
  await build({
    entryPoints: [target.entryPoint],
    outfile: target.outfile,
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

  await mkdir(target.packageDir, { recursive: true })
  await Promise.all([
    copyFile(target.outfile, `${target.packageDir}/${target.packageHandlerName}`),
    copyFile('rds-ca-bundle.pem', `${target.packageDir}/rds-ca-bundle.pem`),
    writeFile(`${target.packageDir}/package.json`, '{"type":"commonjs"}'),
  ])

  if (target.includeSwaggerStatic) {
    await mkdir(`${target.packageDir}/static`, { recursive: true })
    await cp('node_modules/@fastify/swagger-ui/static', `${target.packageDir}/static`, { recursive: true })
  }
}
