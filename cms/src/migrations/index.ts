import * as migration_20261105_230845_initial_v01 from './20261105_230845_initial_v01';
import * as migration_20261105_230846_administrator_guards from './20261105_230846_administrator_guards';
import * as migration_20261106_142318_website_publication from './20261106_142318_website_publication';
import * as migration_20261110_024053_two_factor from './20261110_024053_two_factor';
import * as migration_20261113_001604_panel_adoptions from './20261113_001604_panel_adoptions';
import * as migration_20261119_201034_panel_adoption_email from './20261119_201034_panel_adoption_email';
import * as migration_20261127_230000_panel_adoption_name_review from './20261127_230000_panel_adoption_name_review';
import * as migration_20261128_000128_scheduled_posts from './20261128_000128_scheduled_posts';
import * as migration_20261129_222147_snapshot_after_adopt_merge from './20261129_222147_snapshot_after_adopt_merge';
import * as migration_20261130_160749_panel_adoption_ledger from './20261130_160749_panel_adoption_ledger';
import * as migration_20261201_011139_panel_adoption_gift from './20261201_011139_panel_adoption_gift';
import * as migration_20261201_151736_panel_adoption_diploma_email from './20261201_151736_panel_adoption_diploma_email';
import * as migration_20261204_080654_gallery_upload_many from './20261204_080654_gallery_upload_many';
import * as migration_20261205_013016_partners from './20261205_013016_partners';
import * as migration_20261206_163944_team from './20261206_163944_team';
import * as migration_20261209_001455_panel_adoption_payment_method from './20261209_001455_panel_adoption_payment_method';
import * as migration_20261209_020548_panel_adoption_kind from './20261209_020548_panel_adoption_kind';

export const migrations = [
  {
    up: migration_20261105_230845_initial_v01.up,
    down: migration_20261105_230845_initial_v01.down,
    name: '20261105_230845_initial_v01',
  },
  {
    up: migration_20261105_230846_administrator_guards.up,
    down: migration_20261105_230846_administrator_guards.down,
    name: '20261105_230846_administrator_guards',
  },
  {
    up: migration_20261106_142318_website_publication.up,
    down: migration_20261106_142318_website_publication.down,
    name: '20261106_142318_website_publication',
  },
  {
    up: migration_20261110_024053_two_factor.up,
    down: migration_20261110_024053_two_factor.down,
    name: '20261110_024053_two_factor',
  },
  {
    up: migration_20261113_001604_panel_adoptions.up,
    down: migration_20261113_001604_panel_adoptions.down,
    name: '20261113_001604_panel_adoptions',
  },
  {
    up: migration_20261119_201034_panel_adoption_email.up,
    down: migration_20261119_201034_panel_adoption_email.down,
    name: '20261119_201034_panel_adoption_email',
  },
  {
    up: migration_20261127_230000_panel_adoption_name_review.up,
    down: migration_20261127_230000_panel_adoption_name_review.down,
    name: '20261127_230000_panel_adoption_name_review',
  },
  {
    up: migration_20261128_000128_scheduled_posts.up,
    down: migration_20261128_000128_scheduled_posts.down,
    name: '20261128_000128_scheduled_posts',
  },
  {
    up: migration_20261129_222147_snapshot_after_adopt_merge.up,
    down: migration_20261129_222147_snapshot_after_adopt_merge.down,
    name: '20261129_222147_snapshot_after_adopt_merge',
  },
  {
    up: migration_20261130_160749_panel_adoption_ledger.up,
    down: migration_20261130_160749_panel_adoption_ledger.down,
    name: '20261130_160749_panel_adoption_ledger',
  },
  {
    up: migration_20261201_011139_panel_adoption_gift.up,
    down: migration_20261201_011139_panel_adoption_gift.down,
    name: '20261201_011139_panel_adoption_gift',
  },
  {
    up: migration_20261201_151736_panel_adoption_diploma_email.up,
    down: migration_20261201_151736_panel_adoption_diploma_email.down,
    name: '20261201_151736_panel_adoption_diploma_email',
  },
  {
    up: migration_20261204_080654_gallery_upload_many.up,
    down: migration_20261204_080654_gallery_upload_many.down,
    name: '20261204_080654_gallery_upload_many',
  },
  {
    up: migration_20261205_013016_partners.up,
    down: migration_20261205_013016_partners.down,
    name: '20261205_013016_partners',
  },
  {
    up: migration_20261206_163944_team.up,
    down: migration_20261206_163944_team.down,
    name: '20261206_163944_team',
  },
  {
    up: migration_20261209_001455_panel_adoption_payment_method.up,
    down: migration_20261209_001455_panel_adoption_payment_method.down,
    name: '20261209_001455_panel_adoption_payment_method',
  },
  {
    up: migration_20261209_020548_panel_adoption_kind.up,
    down: migration_20261209_020548_panel_adoption_kind.down,
    name: '20261209_020548_panel_adoption_kind'
  },
];
