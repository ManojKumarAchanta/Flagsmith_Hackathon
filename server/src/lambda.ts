import type { Handler } from 'aws-lambda'
import awsLambdaFastify from '@fastify/aws-lambda'
import { buildApp } from './app.js'

const proxyPromise = buildApp().then((app) => awsLambdaFastify(app))

export const handler: Handler = async (event, context) => {
  const proxy = await proxyPromise
  return proxy(event, context)
}
