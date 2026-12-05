import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

// #181: the article gallery becomes an upload field with hasMany (Payload stores it in posts_rels),
// so writers can drop many photos at once. The photos move from the array tables in their order.
// Rows whose photo was deleted (image_id is null) are left out; the website never showed them.
const count = async (db: MigrateUpArgs['db'], query: ReturnType<typeof sql>) => Number((await db.get<{ total: number }>(query))?.total ?? 0)

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`posts_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`media_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_rels_order_idx\` ON \`posts_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`posts_rels_parent_idx\` ON \`posts_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_rels_path_idx\` ON \`posts_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`posts_rels_media_id_idx\` ON \`posts_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`media_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_rels_order_idx\` ON \`_posts_v_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_rels_parent_idx\` ON \`_posts_v_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_rels_path_idx\` ON \`_posts_v_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_rels_media_id_idx\` ON \`_posts_v_rels\` (\`media_id\`);`)
  // Same order as before: by _order within each article or version, ties by row.
  await db.run(sql`INSERT INTO \`posts_rels\` (\`order\`, \`parent_id\`, \`path\`, \`media_id\`)
    SELECT ROW_NUMBER() OVER (PARTITION BY g.\`_parent_id\` ORDER BY g.\`_order\`, g.rowid), g.\`_parent_id\`, 'gallery', g.\`image_id\`
    FROM \`posts_gallery\` g JOIN \`media\` m ON m.\`id\` = g.\`image_id\`
    ORDER BY g.\`_parent_id\`, g.\`_order\`, g.rowid;`)
  await db.run(sql`INSERT INTO \`_posts_v_rels\` (\`order\`, \`parent_id\`, \`path\`, \`media_id\`)
    SELECT ROW_NUMBER() OVER (PARTITION BY g.\`_parent_id\` ORDER BY g.\`_order\`, g.\`id\`), g.\`_parent_id\`, 'version.gallery', g.\`image_id\`
    FROM \`_posts_v_version_gallery\` g JOIN \`media\` m ON m.\`id\` = g.\`image_id\`
    ORDER BY g.\`_parent_id\`, g.\`_order\`, g.\`id\`;`)
  const moved = await count(db, sql`SELECT COUNT(*) AS total FROM \`posts_rels\``)
  const movedVersions = await count(db, sql`SELECT COUNT(*) AS total FROM \`_posts_v_rels\``)
  const skipped = await count(db, sql`SELECT COUNT(*) AS total FROM \`posts_gallery\``) - moved
  const skippedVersions = await count(db, sql`SELECT COUNT(*) AS total FROM \`_posts_v_version_gallery\``) - movedVersions
  payload.logger.info({ msg: `Gallery: moved ${moved} article photos and ${movedVersions} version photos; left out ${skipped} and ${skippedVersions} rows without a photo.` })
  await db.run(sql`DROP TABLE \`posts_gallery\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_version_gallery\`;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  // The gallery is the only relationship stored in these tables; refuse to drop anything else.
  const other = await count(db, sql`SELECT (SELECT COUNT(*) FROM \`posts_rels\` WHERE \`path\` <> 'gallery')
    + (SELECT COUNT(*) FROM \`_posts_v_rels\` WHERE \`path\` <> 'version.gallery') AS total`)
  if (other) throw new Error('posts_rels holds relationships other than the gallery. Write a new down migration for them first.')
  await db.run(sql`CREATE TABLE \`posts_gallery\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`posts_gallery_order_idx\` ON \`posts_gallery\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`posts_gallery_parent_id_idx\` ON \`posts_gallery\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`posts_gallery_image_idx\` ON \`posts_gallery\` (\`image_id\`);`)
  await db.run(sql`CREATE TABLE \`_posts_v_version_gallery\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`image_id\` integer,
  	\`_uuid\` text,
  	FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_posts_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_posts_v_version_gallery_order_idx\` ON \`_posts_v_version_gallery\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_gallery_parent_id_idx\` ON \`_posts_v_version_gallery\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_posts_v_version_gallery_image_idx\` ON \`_posts_v_version_gallery\` (\`image_id\`);`)
  // Array rows need their own ids; Payload uses 24 hex characters like these.
  await db.run(sql`INSERT INTO \`posts_gallery\` (\`_order\`, \`_parent_id\`, \`id\`, \`image_id\`)
    SELECT ROW_NUMBER() OVER (PARTITION BY \`parent_id\` ORDER BY \`order\`, \`id\`), \`parent_id\`, lower(hex(randomblob(12))), \`media_id\`
    FROM \`posts_rels\` WHERE \`path\` = 'gallery' AND \`media_id\` IS NOT NULL
    ORDER BY \`parent_id\`, \`order\`, \`id\`;`)
  await db.run(sql`INSERT INTO \`_posts_v_version_gallery\` (\`_order\`, \`_parent_id\`, \`image_id\`, \`_uuid\`)
    SELECT ROW_NUMBER() OVER (PARTITION BY \`parent_id\` ORDER BY \`order\`, \`id\`), \`parent_id\`, \`media_id\`, lower(hex(randomblob(12)))
    FROM \`_posts_v_rels\` WHERE \`path\` = 'version.gallery' AND \`media_id\` IS NOT NULL
    ORDER BY \`parent_id\`, \`order\`, \`id\`;`)
  await db.run(sql`DROP TABLE \`posts_rels\`;`)
  await db.run(sql`DROP TABLE \`_posts_v_rels\`;`)
}
