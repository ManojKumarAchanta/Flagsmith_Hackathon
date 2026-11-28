import type { Handler } from 'aws-lambda'
import { opsHandler } from './ops.js'

export const handler: Handler = async (event: unknown) => {
  return opsHandler(event as Parameters<typeof opsHandler>[0])
}
