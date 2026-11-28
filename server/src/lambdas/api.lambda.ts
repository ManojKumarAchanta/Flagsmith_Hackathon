import type { Handler } from 'aws-lambda'
import awsLambdaFastify from '@fastify/aws-lambda'
import { buildApp } from '../app.js'

const proxyPromise = buildApp().then((app) => awsLambdaFastify(app))

/** API Gateway HTTP API Lambda entrypoint wrapping the Fastify application. */
export const handler: Handler = async (event, context) => {
  const proxy = await proxyPromise
  return proxy(event, context)
}
