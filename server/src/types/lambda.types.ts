export type MigrationStatus = 'up-to-date' | 'migrated'

export interface MigrationResult {
  status: MigrationStatus
  version?: string
}
