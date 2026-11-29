import { MigrateUpArgs, MigrateDownArgs } from '@payloadcms/db-sqlite'

// No database change. Main (scheduled posts) and the Adopt branch (panel adoptions) each made a
// migration from their own snapshot; this one only stores a snapshot with both, so the next
// `migrate:create` compares against the real schema. The tables come from the earlier migrations.
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {}
