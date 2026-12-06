import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`team_members\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`name\` text,
  	\`photo_id\` integer,
  	\`email\` text,
  	\`phone\` text,
  	\`linkedin\` text,
  	\`photo_credit\` text,
  	\`photo_source\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`_status\` text DEFAULT 'draft',
  	FOREIGN KEY (\`photo_id\`) REFERENCES \`team_photos\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`team_members_photo_idx\` ON \`team_members\` (\`photo_id\`);`)
  await db.run(sql`CREATE INDEX \`team_members_updated_at_idx\` ON \`team_members\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`team_members_created_at_idx\` ON \`team_members\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`team_members__status_idx\` ON \`team_members\` (\`_status\`);`)
  await db.run(sql`CREATE TABLE \`_team_members_v\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`parent_id\` integer,
  	\`version_name\` text,
  	\`version_photo_id\` integer,
  	\`version_email\` text,
  	\`version_phone\` text,
  	\`version_linkedin\` text,
  	\`version_photo_credit\` text,
  	\`version_photo_source\` text,
  	\`version_updated_at\` text,
  	\`version_created_at\` text,
  	\`version__status\` text DEFAULT 'draft',
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`latest\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`team_members\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`version_photo_id\`) REFERENCES \`team_photos\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`_team_members_v_parent_idx\` ON \`_team_members_v\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_team_members_v_version_version_photo_idx\` ON \`_team_members_v\` (\`version_photo_id\`);`)
  await db.run(sql`CREATE INDEX \`_team_members_v_version_version_updated_at_idx\` ON \`_team_members_v\` (\`version_updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_team_members_v_version_version_created_at_idx\` ON \`_team_members_v\` (\`version_created_at\`);`)
  await db.run(sql`CREATE INDEX \`_team_members_v_version_version__status_idx\` ON \`_team_members_v\` (\`version__status\`);`)
  await db.run(sql`CREATE INDEX \`_team_members_v_created_at_idx\` ON \`_team_members_v\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`_team_members_v_updated_at_idx\` ON \`_team_members_v\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_team_members_v_latest_idx\` ON \`_team_members_v\` (\`latest\`);`)
  await db.run(sql`CREATE TABLE \`team_projects_groups\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`team_projects\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`team_projects_groups_order_idx\` ON \`team_projects_groups\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`team_projects_groups_parent_id_idx\` ON \`team_projects_groups\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`team_projects_members\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`member_id\` integer,
  	\`title\` text,
  	\`hide_phone\` integer DEFAULT false,
  	FOREIGN KEY (\`member_id\`) REFERENCES \`team_members\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`team_projects\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`team_projects_members_order_idx\` ON \`team_projects_members\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`team_projects_members_parent_id_idx\` ON \`team_projects_members\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`team_projects_members_member_idx\` ON \`team_projects_members\` (\`member_id\`);`)
  await db.run(sql`CREATE TABLE \`team_projects\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`year\` numeric,
  	\`name\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`_status\` text DEFAULT 'draft'
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`team_projects_year_idx\` ON \`team_projects\` (\`year\`);`)
  await db.run(sql`CREATE INDEX \`team_projects_updated_at_idx\` ON \`team_projects\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`team_projects_created_at_idx\` ON \`team_projects\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`team_projects__status_idx\` ON \`team_projects\` (\`_status\`);`)
  await db.run(sql`CREATE TABLE \`team_projects_texts\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer NOT NULL,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`text\` text,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`team_projects\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`team_projects_texts_order_parent\` ON \`team_projects_texts\` (\`order\`,\`parent_id\`);`)
  await db.run(sql`CREATE TABLE \`_team_projects_v_version_groups\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`name\` text,
  	\`_uuid\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_team_projects_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_groups_order_idx\` ON \`_team_projects_v_version_groups\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_groups_parent_id_idx\` ON \`_team_projects_v_version_groups\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`_team_projects_v_version_members\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`member_id\` integer,
  	\`title\` text,
  	\`hide_phone\` integer DEFAULT false,
  	\`_uuid\` text,
  	FOREIGN KEY (\`member_id\`) REFERENCES \`team_members\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_team_projects_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_members_order_idx\` ON \`_team_projects_v_version_members\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_members_parent_id_idx\` ON \`_team_projects_v_version_members\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_members_member_idx\` ON \`_team_projects_v_version_members\` (\`member_id\`);`)
  await db.run(sql`CREATE TABLE \`_team_projects_v\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`parent_id\` integer,
  	\`version_year\` numeric,
  	\`version_name\` text,
  	\`version_updated_at\` text,
  	\`version_created_at\` text,
  	\`version__status\` text DEFAULT 'draft',
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`latest\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`team_projects\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`_team_projects_v_parent_idx\` ON \`_team_projects_v\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_version_year_idx\` ON \`_team_projects_v\` (\`version_year\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_version_updated_at_idx\` ON \`_team_projects_v\` (\`version_updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_version_created_at_idx\` ON \`_team_projects_v\` (\`version_created_at\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_version_version__status_idx\` ON \`_team_projects_v\` (\`version__status\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_created_at_idx\` ON \`_team_projects_v\` (\`created_at\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_updated_at_idx\` ON \`_team_projects_v\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`_team_projects_v_latest_idx\` ON \`_team_projects_v\` (\`latest\`);`)
  await db.run(sql`CREATE TABLE \`_team_projects_v_texts\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer NOT NULL,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`text\` text,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`_team_projects_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_team_projects_v_texts_order_parent\` ON \`_team_projects_v_texts\` (\`order\`,\`parent_id\`);`)
  await db.run(sql`CREATE TABLE \`team_photos\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`url\` text,
  	\`thumbnail_u_r_l\` text,
  	\`filename\` text,
  	\`mime_type\` text,
  	\`filesize\` numeric,
  	\`width\` numeric,
  	\`height\` numeric,
  	\`focal_x\` numeric,
  	\`focal_y\` numeric
  );
  `)
  await db.run(sql`CREATE INDEX \`team_photos_updated_at_idx\` ON \`team_photos\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`team_photos_created_at_idx\` ON \`team_photos\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`team_photos_filename_idx\` ON \`team_photos\` (\`filename\`);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`team_members_id\` integer REFERENCES team_members(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`team_projects_id\` integer REFERENCES team_projects(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`team_photos_id\` integer REFERENCES team_photos(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_team_members_id_idx\` ON \`payload_locked_documents_rels\` (\`team_members_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_team_projects_id_idx\` ON \`payload_locked_documents_rels\` (\`team_projects_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_team_photos_id_idx\` ON \`payload_locked_documents_rels\` (\`team_photos_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`team_members\`;`)
  await db.run(sql`DROP TABLE \`_team_members_v\`;`)
  await db.run(sql`DROP TABLE \`team_projects_groups\`;`)
  await db.run(sql`DROP TABLE \`team_projects_members\`;`)
  await db.run(sql`DROP TABLE \`team_projects\`;`)
  await db.run(sql`DROP TABLE \`team_projects_texts\`;`)
  await db.run(sql`DROP TABLE \`_team_projects_v_version_groups\`;`)
  await db.run(sql`DROP TABLE \`_team_projects_v_version_members\`;`)
  await db.run(sql`DROP TABLE \`_team_projects_v\`;`)
  await db.run(sql`DROP TABLE \`_team_projects_v_texts\`;`)
  await db.run(sql`DROP TABLE \`team_photos\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`users_id\` integer,
  	\`posts_id\` integer,
  	\`media_id\` integer,
  	\`legacy_imports_id\` integer,
  	\`panel_adoptions_id\` integer,
  	\`partners_id\` integer,
  	\`partner_logos_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`legacy_imports_id\`) REFERENCES \`legacy_imports\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`panel_adoptions_id\`) REFERENCES \`panel_adoptions\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`partners_id\`) REFERENCES \`partners\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`partner_logos_id\`) REFERENCES \`partner_logos\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "users_id", "posts_id", "media_id", "legacy_imports_id", "panel_adoptions_id", "partners_id", "partner_logos_id") SELECT "id", "order", "parent_id", "path", "users_id", "posts_id", "media_id", "legacy_imports_id", "panel_adoptions_id", "partners_id", "partner_logos_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_posts_id_idx\` ON \`payload_locked_documents_rels\` (\`posts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_legacy_imports_id_idx\` ON \`payload_locked_documents_rels\` (\`legacy_imports_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_panel_adoptions_id_idx\` ON \`payload_locked_documents_rels\` (\`panel_adoptions_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_partners_id_idx\` ON \`payload_locked_documents_rels\` (\`partners_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_partner_logos_id_idx\` ON \`payload_locked_documents_rels\` (\`partner_logos_id\`);`)
}
