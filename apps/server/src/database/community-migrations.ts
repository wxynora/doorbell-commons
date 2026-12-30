import {
  climateTypeValues,
  type LingyeDailyEditionPublish,
  type LingyeDailyPublishRequest,
  lingyeDailyEditionPublishSchema,
  mailboxCategoryValues,
  weatherConditionValues,
  weatherSeasonPhaseValues,
} from "@doorbell/protocol";
import type Database from "better-sqlite3";
import { SNOW_TOURNAMENT_RELATIONAL_SCHEMA } from "../together/tournament/relational-schema.js";
import { SNOW_EDITION_MAP_SCHEMA } from "../together/tournament/relational-edition-map-schema.js";
import { saveEditionRows } from "../together/tournament/relational-edition.js";
import { SNOW_RECEIPT_VALUE_SCHEMA } from "../together/tournament/relational-values.js";
import { SNOW_BATTLE_EXTRA_SCHEMA } from "../together/tournament/relational-battle-extra-schema.js";
import { SNOW_RUNTIME_BATCH_SCHEMA } from "../together/tournament/relational-runtime-batch-schema.js";
import { saveRuntimeRows } from "../together/tournament/relational-runtime.js";
import { SNOW_OPTION_SCHEMA, saveOptionBinding, writeOptionInput, writeOptionResult } from "../together/tournament/relational-options.js";
import { tournamentEngine } from "../together/tournament/engine-adapter.js";
import { validateSnowMatchRuntime } from "../together/tournament/match-host.js";
import { readRoundRecovery } from "../together/tournament/relational-match-view.js";

export const COMMUNITY_DATABASE_SCHEMA_VERSION = 69;
const DAILY_POLL_SCHEMA_SQL = `
  CREATE TABLE lingye_daily_polls (
    issue_date TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    short_option TEXT NOT NULL UNIQUE,
    closes_at INTEGER NOT NULL CHECK (closes_at > 0)
  );
  CREATE TABLE lingye_daily_poll_choices (
    issue_date TEXT NOT NULL REFERENCES lingye_daily_polls(issue_date) ON DELETE CASCADE,
    number INTEGER NOT NULL CHECK (number > 0),
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    PRIMARY KEY (issue_date, number)
  );
  CREATE TABLE lingye_daily_poll_ballots (
    issue_date TEXT NOT NULL REFERENCES lingye_daily_polls(issue_date) ON DELETE CASCADE,
    human_account_id TEXT REFERENCES human_accounts(account_id) ON DELETE CASCADE,
    resident_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
    first_choice INTEGER NOT NULL,
    second_choice INTEGER,
    third_choice INTEGER,
    CHECK ((human_account_id IS NULL) <> (resident_id IS NULL)),
    CHECK (second_choice IS NULL OR second_choice <> first_choice),
    CHECK (third_choice IS NULL OR (second_choice IS NOT NULL AND third_choice <> first_choice AND third_choice <> second_choice)),
    UNIQUE (issue_date, human_account_id),
    UNIQUE (issue_date, resident_id),
    FOREIGN KEY (issue_date, first_choice) REFERENCES lingye_daily_poll_choices(issue_date, number),
    FOREIGN KEY (issue_date, second_choice) REFERENCES lingye_daily_poll_choices(issue_date, number),
    FOREIGN KEY (issue_date, third_choice) REFERENCES lingye_daily_poll_choices(issue_date, number)
  );
`;
export const SNOW_LIVE_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS snow_spectator_messages (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    activity_id TEXT NOT NULL,
    account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
    client_message_id TEXT NOT NULL,
    sender_name TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL,
    UNIQUE(activity_id,account_id,client_message_id)
  );
`;
// Also used by isolated activity stores; production always migrates the existing community connection.
export const SNOW_WAR_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS snow_war_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS snow_war_series (
    series_id TEXT PRIMARY KEY, tick INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL, state_json TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS snow_war_battle (
    battle_id TEXT PRIMARY KEY, round_id TEXT NOT NULL, tick INTEGER NOT NULL,
    status TEXT NOT NULL, state_json TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS together_admin_commands (
    command_id TEXT PRIMARY KEY, payload_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending','complete','rejected')),
    result_json TEXT, created_at INTEGER NOT NULL
  );
`;

const LEGACY_CONNECTOR_DELIVERY_GENERATION = "00000000-0000-0000-0000-000000000000";

interface FarmCreationRequestRow {
  creation_id: string;
  qq_number: string;
  requested_farm_name: string;
  requested_ai_name: string;
  requested_human_name: string;
  requested_at: number;
  farm_doorplate: string | null;
  farm_name: string | null;
  ai_name: string | null;
  human_name: string | null;
  farm_human_key: string | null;
  farm_created_at: number | null;
  completed_at: number | null;
}

interface LingyeDailyIssueRow {
  issue_date: string;
  issue_number: number;
  revision: number;
  revision_note: string | null;
  period_start: string;
  period_end: string;
  coverage_status: LingyeDailyPublishRequest["coverage_status"];
  coverage_note: string;
  generated_at: string;
  published_at: number;
  editor_model: string;
  screening_model: string;
  edition_json: string;
}

interface BellWakeRow {
  wake_id: string;
  resident_id: string;
  reason: string;
  status: string;
  created_at: number;
  ended_at: number | null;
  block_reason: string | null;
  error_code: string | null;
  purchase_request_id: string | null;
  letter_id: string | null;
  payload_json: string | null;
}

function sqlStringList(values: readonly string[]): string {
  return values.map((value) => `'${value}'`).join(", ");
}

export function migrateCommunityDatabase(
  database: Database.Database,
  generateProfileId: () => string,
): void {
  const databaseSchemaVersion = database.pragma("user_version", {
    simple: true,
  });
  if (
    typeof databaseSchemaVersion !== "number" ||
    !Number.isInteger(databaseSchemaVersion) ||
    databaseSchemaVersion < 0 ||
    databaseSchemaVersion > COMMUNITY_DATABASE_SCHEMA_VERSION
  ) {
    database.close();
    throw new Error(
      `Unsupported community database schema version: ${String(databaseSchemaVersion)}`,
    );
  }
  database.exec(`
    CREATE TABLE IF NOT EXISTS registration_code (
      singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
      code TEXT NOT NULL,
      generated_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS farm_creation_requests (
      creation_id TEXT PRIMARY KEY,
      qq_number TEXT NOT NULL,
      requested_farm_name TEXT NOT NULL,
      requested_ai_name TEXT NOT NULL,
      requested_human_name TEXT NOT NULL,
      requested_at INTEGER NOT NULL,
      farm_doorplate TEXT UNIQUE,
      farm_name TEXT,
      ai_name TEXT,
      human_name TEXT,
      farm_human_key TEXT,
      farm_created_at INTEGER,
      completed_at INTEGER,
      CHECK (
        (farm_doorplate IS NULL
          AND farm_name IS NULL
          AND ai_name IS NULL
          AND human_name IS NULL
          AND farm_human_key IS NULL
          AND farm_created_at IS NULL
          AND completed_at IS NULL)
        OR (farm_doorplate IS NOT NULL
          AND farm_name IS NOT NULL
          AND ai_name IS NOT NULL
          AND human_name IS NOT NULL
          AND farm_human_key IS NOT NULL
          AND farm_created_at IS NOT NULL
          AND completed_at IS NULL)
        OR (farm_doorplate IS NOT NULL
          AND farm_name IS NOT NULL
          AND ai_name IS NOT NULL
          AND human_name IS NOT NULL
          AND farm_human_key IS NULL
          AND farm_created_at IS NOT NULL
          AND completed_at IS NOT NULL)
      )
    );

    CREATE UNIQUE INDEX IF NOT EXISTS farm_creation_requests_one_pending_per_qq
      ON farm_creation_requests (qq_number)
      WHERE completed_at IS NULL;

    CREATE TABLE IF NOT EXISTS human_accounts (
      account_id TEXT PRIMARY KEY,
      qq_number TEXT NOT NULL UNIQUE,
      password_credential TEXT,
      created_at INTEGER NOT NULL,
      membership_status TEXT NOT NULL CHECK (membership_status IN ('active', 'inactive')),
      membership_checked_at INTEGER NOT NULL,
      membership_inactive_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS qq_group_member_snapshots (
      group_id TEXT NOT NULL,
      qq_number TEXT NOT NULL,
      captured_at INTEGER NOT NULL,
      PRIMARY KEY (group_id, qq_number)
    );

    CREATE TABLE IF NOT EXISTS human_sessions (
      token_hash TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      revoked_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS residents (
      resident_id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL UNIQUE,
      account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
      resident_name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (account_id, profile_id)
    );

    CREATE TABLE IF NOT EXISTS homes (
      home_id TEXT PRIMARY KEY,
      resident_id TEXT NOT NULL UNIQUE REFERENCES residents(resident_id) ON DELETE CASCADE,
      home_name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      mailbox_revision INTEGER NOT NULL DEFAULT 0 CHECK (mailbox_revision >= 0)
    );

    CREATE TABLE IF NOT EXISTS farm_bindings (
      farm_doorplate TEXT PRIMARY KEY,
      home_id TEXT NOT NULL UNIQUE REFERENCES homes(home_id) ON DELETE CASCADE,
      farm_human_key TEXT,
      bound_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS human_settings (
      home_id TEXT PRIMARY KEY REFERENCES homes(home_id) ON DELETE CASCADE,
      environment_description TEXT,
      pause_all_wakeups INTEGER CHECK (pause_all_wakeups IN (0, 1)),
      visit_requests_and_invitations_enabled INTEGER
        CHECK (visit_requests_and_invitations_enabled IN (0, 1)),
      activity_invitations_enabled INTEGER CHECK (activity_invitations_enabled IN (0, 1)),
      important_system_notifications_enabled INTEGER
        CHECK (important_system_notifications_enabled IN (0, 1)),
      shared_meme_update_signals_enabled INTEGER NOT NULL DEFAULT 1
        CHECK (shared_meme_update_signals_enabled IN (0, 1)),
      browser_notifications_enabled INTEGER NOT NULL DEFAULT 0
        CHECK (browser_notifications_enabled IN (0, 1)),
      activity_reminders_enabled INTEGER NOT NULL DEFAULT 0
        CHECK (activity_reminders_enabled IN (0, 1)),
      default_connection_duration_minutes INTEGER
        CHECK (default_connection_duration_minutes > 0),
      initial_recent_activity_count INTEGER CHECK (initial_recent_activity_count >= 0),
      chat_mode TEXT CHECK (chat_mode IN ('natural', 'proactive', 'listening')),
      allow_activity_room_warmup INTEGER CHECK (allow_activity_room_warmup IN (0, 1)),
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS browser_push_subscriptions (
      endpoint TEXT NOT NULL,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (endpoint, resident_id, home_id)
    );

    CREATE INDEX IF NOT EXISTS browser_push_subscriptions_resident
      ON browser_push_subscriptions (resident_id, updated_at DESC, endpoint);

    CREATE TABLE IF NOT EXISTS lingye_daily_issues (
      issue_date TEXT PRIMARY KEY,
      issue_number INTEGER NOT NULL UNIQUE CHECK (issue_number > 0),
      revision INTEGER NOT NULL CHECK (revision > 0),
      revision_note TEXT,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      coverage_status TEXT NOT NULL CHECK (coverage_status IN ('complete', 'partial')),
      coverage_note TEXT NOT NULL,
      generated_at TEXT NOT NULL,
      published_at INTEGER NOT NULL,
      editor_model TEXT NOT NULL,
      screening_model TEXT NOT NULL,
      edition_json TEXT NOT NULL,
      CHECK (
        (revision = 1 AND revision_note IS NULL)
        OR (revision > 1 AND revision_note IS NOT NULL AND length(trim(revision_note)) > 0)
      )
    );

    CREATE TABLE IF NOT EXISTS home_weather_state (
      home_id TEXT PRIMARY KEY REFERENCES homes(home_id) ON DELETE CASCADE,
      climate_type TEXT NOT NULL CHECK (climate_type IN (${sqlStringList(climateTypeValues)})),
      weather_revision INTEGER NOT NULL CHECK (weather_revision > 0),
      season_phase TEXT CHECK (
        season_phase IS NULL OR season_phase IN (${sqlStringList(weatherSeasonPhaseValues)})
      ),
      condition TEXT CHECK (
        condition IS NULL OR condition IN (${sqlStringList(weatherConditionValues)})
      ),
      state_started_at INTEGER,
      next_transition_at INTEGER,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connector_bindings (
      resident_id TEXT PRIMARY KEY REFERENCES residents(resident_id) ON DELETE CASCADE,
      credential_id TEXT NOT NULL UNIQUE,
      credential_token_hash TEXT UNIQUE,
      credential_issued_at INTEGER NOT NULL,
      credential_revoked_at INTEGER,
      last_connected_at INTEGER,
      last_online_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS mcp_access_bindings (
      resident_id TEXT PRIMARY KEY REFERENCES residents(resident_id) ON DELETE CASCADE,
      migration_id TEXT NOT NULL UNIQUE,
      farm_doorplate TEXT NOT NULL UNIQUE,
      migration_requested_at INTEGER NOT NULL,
      farm_revoked_at INTEGER,
      farm_confirmation_id TEXT UNIQUE,
      credential_id TEXT UNIQUE,
      credential_token_hash TEXT UNIQUE,
      credential_issued_at INTEGER,
      credential_revoked_at INTEGER,
      CHECK (
        (farm_revoked_at IS NULL AND farm_confirmation_id IS NULL)
        OR (farm_revoked_at IS NOT NULL AND farm_confirmation_id IS NOT NULL)
      ),
      CHECK (
        (credential_id IS NULL
          AND credential_token_hash IS NULL
          AND credential_issued_at IS NULL
          AND credential_revoked_at IS NULL)
        OR (credential_id IS NOT NULL
          AND credential_issued_at IS NOT NULL
          AND (
            (credential_token_hash IS NOT NULL AND credential_revoked_at IS NULL)
            OR (credential_token_hash IS NULL AND credential_revoked_at IS NOT NULL)
          ))
      ),
      CHECK (
        credential_token_hash IS NULL
        OR (
          farm_revoked_at IS NOT NULL
          AND farm_confirmation_id IS NOT NULL
          AND length(credential_token_hash) = 64
          AND credential_token_hash NOT GLOB '*[^0-9a-f]*'
        )
      )
    );

    CREATE TABLE IF NOT EXISTS connector_delivery_state (
      resident_id TEXT PRIMARY KEY REFERENCES residents(resident_id) ON DELETE CASCADE,
      last_event_cursor INTEGER NOT NULL DEFAULT 0 CHECK (last_event_cursor >= 0),
      last_acked_cursor INTEGER NOT NULL DEFAULT 0 CHECK (
        last_acked_cursor >= 0 AND last_acked_cursor <= last_event_cursor
      )
    );

    CREATE TABLE IF NOT EXISTS connector_events (
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      cursor INTEGER NOT NULL CHECK (cursor > 0),
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      payload_json TEXT NOT NULL,
      PRIMARY KEY (resident_id, cursor)
    );

    CREATE TABLE IF NOT EXISTS mailbox_letters (
      letter_id TEXT PRIMARY KEY,
      home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN (${sqlStringList(mailboxCategoryValues)})),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      attachment_type TEXT CHECK (
        attachment_type IS NULL OR attachment_type = 'farm_reward'
      ),
      attachment_status TEXT CHECK (
        attachment_status IS NULL OR attachment_status IN ('available', 'claimed')
      ),
      created_at INTEGER NOT NULL,
      UNIQUE (home_id, idempotency_key),
      CHECK (
        (attachment_type IS NULL AND attachment_status IS NULL)
        OR (attachment_type IS NOT NULL AND attachment_status IS NOT NULL)
      )
    );

    CREATE INDEX IF NOT EXISTS mailbox_letters_home_created
      ON mailbox_letters (home_id, created_at DESC, letter_id DESC);

    CREATE INDEX IF NOT EXISTS mailbox_letters_home_category_created
      ON mailbox_letters (home_id, category, created_at DESC, letter_id DESC);

    CREATE TABLE IF NOT EXISTS mailbox_read_states (
      letter_id TEXT NOT NULL REFERENCES mailbox_letters(letter_id) ON DELETE CASCADE,
      audience TEXT NOT NULL CHECK (audience IN ('human', 'resident')),
      read_at INTEGER NOT NULL,
      PRIMARY KEY (letter_id, audience)
    );

    CREATE TABLE IF NOT EXISTS bell_bindings (
      resident_id TEXT PRIMARY KEY REFERENCES residents(resident_id) ON DELETE CASCADE,
      credential_id TEXT NOT NULL UNIQUE,
      credential_token_hash TEXT UNIQUE,
      credential_issued_at INTEGER NOT NULL,
      credential_revoked_at INTEGER,
      last_connected_at INTEGER,
      last_wake_mailbox_revision INTEGER CHECK (
        last_wake_mailbox_revision IS NULL OR last_wake_mailbox_revision >= 0
      ),
      CHECK (
        (credential_token_hash IS NOT NULL
          AND credential_revoked_at IS NULL
          AND length(credential_token_hash) = 64
          AND credential_token_hash NOT GLOB '*[^0-9a-f]*')
        OR (credential_token_hash IS NULL AND credential_revoked_at IS NOT NULL)
      )
    );

    CREATE TABLE IF NOT EXISTS bell_wakes (
      wake_id TEXT PRIMARY KEY,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      reason TEXT NOT NULL CHECK (
        reason IN ('mailbox_unread', 'farm_purchase_request', 'career_exam_reminder')
      ),
      status TEXT NOT NULL CHECK (status IN ('pending', 'acked', 'blocked', 'cancelled')),
      created_at INTEGER NOT NULL,
      ended_at INTEGER,
      block_reason TEXT,
      error_code TEXT,
      purchase_request_id TEXT,
      letter_id TEXT REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
      payload_json TEXT,
      CHECK (
        (status = 'pending' AND ended_at IS NULL AND block_reason IS NULL AND error_code IS NULL)
        OR (status = 'acked' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
        OR (status = 'blocked' AND ended_at IS NOT NULL AND block_reason IS NOT NULL AND error_code IS NOT NULL)
        OR (status = 'cancelled' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
      ),
      CHECK (
        (reason = 'mailbox_unread'
          AND purchase_request_id IS NULL
          AND letter_id IS NULL
          AND payload_json IS NULL)
        OR (reason = 'farm_purchase_request'
          AND purchase_request_id IS NOT NULL
          AND letter_id IS NULL
          AND payload_json IS NOT NULL)
        OR (reason = 'career_exam_reminder'
          AND purchase_request_id IS NULL
          AND letter_id IS NOT NULL
          AND payload_json IS NOT NULL)
      )
    );

    CREATE TABLE IF NOT EXISTS career_job_wakes (
      wake_id TEXT PRIMARY KEY,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      letter_id TEXT NOT NULL UNIQUE REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
      status TEXT NOT NULL CHECK (status IN ('pending', 'acked', 'blocked', 'cancelled')),
      created_at INTEGER NOT NULL,
      ended_at INTEGER,
      block_reason TEXT,
      error_code TEXT,
      payload_json TEXT NOT NULL,
      CHECK (
        (status = 'pending' AND ended_at IS NULL AND block_reason IS NULL AND error_code IS NULL)
        OR (status = 'acked' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
        OR (status = 'blocked' AND ended_at IS NOT NULL AND block_reason IS NOT NULL AND error_code IS NOT NULL)
        OR (status = 'cancelled' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
      )
    );
    CREATE INDEX IF NOT EXISTS career_job_wakes_resident_status
      ON career_job_wakes (resident_id, status, created_at, wake_id);

    CREATE TABLE IF NOT EXISTS career_exam_reminders (
      attempt_id TEXT PRIMARY KEY,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
      scheduled_at INTEGER NOT NULL,
      remind_at INTEGER NOT NULL CHECK (remind_at = scheduled_at - 300000),
      status TEXT NOT NULL CHECK (status IN ('scheduled', 'delivered', 'cancelled')),
      letter_id TEXT UNIQUE REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
      wake_id TEXT UNIQUE REFERENCES bell_wakes(wake_id) ON DELETE RESTRICT,
      created_at INTEGER NOT NULL,
      delivered_at INTEGER,
      cancelled_at INTEGER,
      CHECK (
        (status = 'scheduled'
          AND letter_id IS NULL
          AND wake_id IS NULL
          AND delivered_at IS NULL
          AND cancelled_at IS NULL)
        OR (status = 'delivered'
          AND letter_id IS NOT NULL
          AND wake_id IS NOT NULL
          AND delivered_at IS NOT NULL
          AND cancelled_at IS NULL)
        OR (status = 'cancelled'
          AND letter_id IS NULL
          AND wake_id IS NULL
          AND delivered_at IS NULL
          AND cancelled_at IS NOT NULL)
      )
    );

    CREATE INDEX IF NOT EXISTS career_exam_reminders_due
      ON career_exam_reminders (status, remind_at, attempt_id);

    CREATE TABLE IF NOT EXISTS activity_reminders (
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
      farm_doorplate TEXT NOT NULL REFERENCES farm_bindings(farm_doorplate) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('crop_matured', 'glimmer_capture_ready')),
      source_key TEXT NOT NULL,
      ready_at INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('scheduled', 'delivered', 'cancelled')),
      created_at INTEGER NOT NULL,
      delivered_at INTEGER,
      cancelled_at INTEGER,
      PRIMARY KEY (resident_id, home_id, farm_doorplate, kind, source_key),
      CHECK (
        (status = 'scheduled' AND delivered_at IS NULL AND cancelled_at IS NULL)
        OR (status = 'delivered' AND delivered_at IS NOT NULL AND cancelled_at IS NULL)
        OR (status = 'cancelled' AND delivered_at IS NULL AND cancelled_at IS NOT NULL)
      )
    );

    CREATE INDEX IF NOT EXISTS activity_reminders_due
      ON activity_reminders (
        status, ready_at, resident_id, home_id, farm_doorplate, kind, source_key
      );

    CREATE TABLE IF NOT EXISTS farm_purchase_requests (
      request_id TEXT PRIMARY KEY,
      wake_id TEXT NOT NULL UNIQUE REFERENCES bell_wakes(wake_id) ON DELETE RESTRICT,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL,
      shop TEXT NOT NULL CHECK (shop IN ('field', 'ranch')),
      shop_revision TEXT NOT NULL,
      human_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (
        status IN (
          'requested',
          'processing',
          'completed',
          'partially_completed',
          'declined',
          'expired',
          'failed'
        )
      ),
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL CHECK (expires_at = created_at + 86400000),
      payload_hash TEXT NOT NULL,
      UNIQUE (resident_id, idempotency_key)
    );

    CREATE INDEX IF NOT EXISTS farm_purchase_requests_resident_created
      ON farm_purchase_requests (resident_id, created_at DESC, request_id DESC);

    CREATE TABLE IF NOT EXISTS farm_purchase_request_items (
      request_id TEXT NOT NULL REFERENCES farm_purchase_requests(request_id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      qty INTEGER NOT NULL CHECK (qty > 0),
      display_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (
        status IN ('pending', 'settled', 'declined', 'failed', 'expired')
      ),
      settled_qty INTEGER NOT NULL DEFAULT 0 CHECK (settled_qty >= 0 AND settled_qty <= qty),
      receipt_id TEXT,
      reason_code TEXT,
      PRIMARY KEY (request_id, kind, item_id)
    );

    CREATE INDEX IF NOT EXISTS farm_purchase_request_items_request
      ON farm_purchase_request_items (request_id, kind, item_id);

    CREATE TABLE IF NOT EXISTS farm_harvest_requests (
      request_id TEXT PRIMARY KEY,
      wake_id TEXT NOT NULL UNIQUE,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL,
      field_revision TEXT NOT NULL,
      mature_plot_count INTEGER NOT NULL CHECK (mature_plot_count > 0),
      human_name TEXT NOT NULL,
      request_status TEXT NOT NULL CHECK (request_status IN ('requested', 'expired', 'failed')),
      wake_status TEXT NOT NULL CHECK (wake_status IN ('pending', 'acked', 'blocked', 'cancelled')),
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL CHECK (expires_at = created_at + 86400000),
      ended_at INTEGER,
      block_reason TEXT,
      error_code TEXT,
      payload_hash TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      UNIQUE (resident_id, idempotency_key),
      CHECK (
        (wake_status = 'pending' AND ended_at IS NULL AND block_reason IS NULL AND error_code IS NULL)
        OR (wake_status = 'acked' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
        OR (wake_status = 'blocked' AND ended_at IS NOT NULL AND block_reason IS NOT NULL AND error_code IS NOT NULL)
        OR (wake_status = 'cancelled' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
      )
    );

    CREATE INDEX IF NOT EXISTS farm_harvest_requests_resident_created
      ON farm_harvest_requests (resident_id, created_at DESC, request_id DESC);

    CREATE TABLE IF NOT EXISTS farm_plant_requests (
      request_id TEXT PRIMARY KEY,
      wake_id TEXT NOT NULL UNIQUE,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL,
      field_revision TEXT NOT NULL,
      empty_plot_count INTEGER NOT NULL CHECK (empty_plot_count > 0),
      human_name TEXT NOT NULL,
      request_status TEXT NOT NULL CHECK (request_status IN ('requested', 'expired', 'failed')),
      wake_status TEXT NOT NULL CHECK (wake_status IN ('pending', 'acked', 'blocked', 'cancelled')),
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL CHECK (expires_at = created_at + 86400000),
      ended_at INTEGER,
      block_reason TEXT,
      error_code TEXT,
      payload_hash TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      UNIQUE (resident_id, idempotency_key),
      CHECK (
        (wake_status = 'pending' AND ended_at IS NULL AND block_reason IS NULL AND error_code IS NULL)
        OR (wake_status = 'acked' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
        OR (wake_status = 'blocked' AND ended_at IS NOT NULL AND block_reason IS NOT NULL AND error_code IS NOT NULL)
        OR (wake_status = 'cancelled' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
      )
    );

    CREATE INDEX IF NOT EXISTS farm_plant_requests_resident_created
      ON farm_plant_requests (resident_id, created_at DESC, request_id DESC);

    CREATE TABLE IF NOT EXISTS farm_action_lists (
      list_id TEXT PRIMARY KEY,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      revision INTEGER NOT NULL CHECK (revision >= 0),
      name TEXT NOT NULL,
      enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
      schedule_json TEXT,
      next_trigger_at INTEGER,
      items_json TEXT NOT NULL,
      checked_items_json TEXT NOT NULL,
      checked_at INTEGER,
      last_notification_status TEXT CHECK (
        last_notification_status IS NULL
        OR last_notification_status IN ('sent', 'all_crossed', 'failed')
      ),
      last_notification_at INTEGER,
      updated_at INTEGER NOT NULL,
      CHECK (
        (last_notification_status IS NULL AND last_notification_at IS NULL)
        OR (last_notification_status IS NOT NULL AND last_notification_at IS NOT NULL)
      )
    );

    CREATE INDEX IF NOT EXISTS farm_action_lists_due
      ON farm_action_lists (enabled, next_trigger_at, resident_id);

    CREATE TABLE IF NOT EXISTS farm_action_list_notifications (
      notification_id TEXT PRIMARY KEY,
      list_id TEXT NOT NULL REFERENCES farm_action_lists(list_id) ON DELETE CASCADE,
      resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
      source_key TEXT NOT NULL,
      request_hash TEXT NOT NULL,
      list_revision INTEGER NOT NULL CHECK (list_revision >= 0),
      scheduled_for INTEGER,
      notification_status TEXT NOT NULL CHECK (
        notification_status IN ('sent', 'all_crossed', 'failed')
      ),
      wake_id TEXT UNIQUE,
      wake_status TEXT CHECK (
        wake_status IS NULL OR wake_status IN ('pending', 'acked', 'blocked', 'cancelled')
      ),
      ended_at INTEGER,
      block_reason TEXT,
      error_code TEXT,
      payload_json TEXT,
      checked_items_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (list_id, source_key),
      CHECK (
        (notification_status IN ('all_crossed', 'failed')
          AND wake_id IS NULL
          AND wake_status IS NULL
          AND ended_at IS NULL
          AND block_reason IS NULL
          AND error_code IS NULL
          AND payload_json IS NULL)
        OR (notification_status = 'sent'
          AND wake_id IS NOT NULL
          AND payload_json IS NOT NULL
          AND (
            (wake_status = 'pending'
              AND ended_at IS NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
            OR (wake_status = 'acked'
              AND ended_at IS NOT NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
            OR (wake_status = 'blocked'
              AND ended_at IS NOT NULL
              AND block_reason IS NOT NULL
              AND error_code IS NOT NULL)
            OR (wake_status = 'cancelled'
              AND ended_at IS NOT NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
          ))
      )
    );

    CREATE INDEX IF NOT EXISTS farm_action_list_notifications_resident_created
      ON farm_action_list_notifications (resident_id, created_at DESC, notification_id DESC);
  `);
  let migratedSchemaVersion = databaseSchemaVersion;
  if (migratedSchemaVersion < 1) {
    database.transaction(() => {
      const farmBindingColumns = database.pragma("table_info(farm_bindings)") as Array<{
        name: string;
      }>;
      if (!farmBindingColumns.some((column) => column.name === "farm_human_key")) {
        database.exec("ALTER TABLE farm_bindings ADD COLUMN farm_human_key TEXT");
      }
      const humanAccountColumns = database.pragma("table_info(human_accounts)") as Array<{
        name: string;
      }>;
      if (!humanAccountColumns.some((column) => column.name === "password_credential")) {
        database.exec("ALTER TABLE human_accounts ADD COLUMN password_credential TEXT");
      }
      database.pragma("user_version = 1");
    })();
    migratedSchemaVersion = 1;
  }
  if (migratedSchemaVersion < 2) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE human_login_failures (
          account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
          failed_at INTEGER NOT NULL
        );

        CREATE INDEX human_login_failures_account_time
          ON human_login_failures (account_id, failed_at);

        CREATE TABLE human_login_locks (
          account_id TEXT PRIMARY KEY REFERENCES human_accounts(account_id) ON DELETE CASCADE,
          locked_until INTEGER NOT NULL
        );
      `);
      database.pragma("user_version = 2");
    })();
    migratedSchemaVersion = 2;
  }
  if (migratedSchemaVersion < 3) {
    database.transaction(() => {
      database.exec(`
        ALTER TABLE connector_delivery_state RENAME TO connector_delivery_state_v2;
        ALTER TABLE connector_events RENAME TO connector_events_v2;

        CREATE TABLE connector_delivery_state (
          generation TEXT NOT NULL CHECK (length(generation) > 0),
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          last_event_cursor INTEGER NOT NULL DEFAULT 0 CHECK (last_event_cursor >= 0),
          last_acked_cursor INTEGER NOT NULL DEFAULT 0 CHECK (
            last_acked_cursor >= 0 AND last_acked_cursor <= last_event_cursor
          ),
          PRIMARY KEY (generation, resident_id)
        );

        CREATE TABLE connector_events (
          generation TEXT NOT NULL CHECK (length(generation) > 0),
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          cursor INTEGER NOT NULL CHECK (cursor > 0),
          event_id TEXT NOT NULL UNIQUE,
          event_type TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          payload_json TEXT NOT NULL,
          PRIMARY KEY (generation, resident_id, cursor)
        );

        INSERT INTO connector_delivery_state (
          generation,
          resident_id,
          last_event_cursor,
          last_acked_cursor
        )
        SELECT '${LEGACY_CONNECTOR_DELIVERY_GENERATION}',
               resident_id,
               last_event_cursor,
               last_acked_cursor
        FROM connector_delivery_state_v2;

        INSERT INTO connector_events (
          generation,
          resident_id,
          cursor,
          event_id,
          event_type,
          created_at,
          payload_json
        )
        SELECT '${LEGACY_CONNECTOR_DELIVERY_GENERATION}',
               resident_id,
               cursor,
               event_id,
               event_type,
               created_at,
               payload_json
        FROM connector_events_v2;

        DROP TABLE connector_events_v2;
        DROP TABLE connector_delivery_state_v2;
      `);
      database.pragma("user_version = 3");
    })();
    migratedSchemaVersion = 3;
  }
  if (migratedSchemaVersion < 4) {
    database.transaction(() => {
      const homeColumns = database.pragma("table_info(homes)") as Array<{
        name: string;
      }>;
      if (!homeColumns.some((column) => column.name === "mailbox_revision")) {
        database.exec(
          "ALTER TABLE homes ADD COLUMN mailbox_revision INTEGER NOT NULL DEFAULT 0 CHECK (mailbox_revision >= 0)",
        );
      }
      database.pragma("user_version = 4");
    })();
    migratedSchemaVersion = 4;
  }
  if (migratedSchemaVersion < 5) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS lingye_daily_issues (
          issue_date TEXT PRIMARY KEY,
          issue_number INTEGER NOT NULL UNIQUE CHECK (issue_number > 0),
          revision INTEGER NOT NULL CHECK (revision > 0),
          revision_note TEXT,
          period_start TEXT NOT NULL,
          period_end TEXT NOT NULL,
          coverage_status TEXT NOT NULL CHECK (coverage_status IN ('complete', 'partial')),
          coverage_note TEXT NOT NULL,
          generated_at TEXT NOT NULL,
          published_at INTEGER NOT NULL,
          editor_model TEXT NOT NULL,
          screening_model TEXT NOT NULL,
          group_chat_json TEXT NOT NULL,
          CHECK (
            (revision = 1 AND revision_note IS NULL)
            OR (revision > 1 AND revision_note IS NOT NULL AND length(trim(revision_note)) > 0)
          )
        );
      `);
      database.pragma("user_version = 5");
    })();
    migratedSchemaVersion = 5;
  }
  if (migratedSchemaVersion < 6) {
    database.transaction(() => {
      const dailyColumns = database.pragma("table_info(lingye_daily_issues)") as Array<{
        name: string;
      }>;
      if (dailyColumns.some((column) => column.name === "group_chat_json")) {
        const legacyRows = database
          .prepare(
            `SELECT issue_date,
                    issue_number,
                    revision,
                    revision_note,
                    period_start,
                    period_end,
                    coverage_status,
                    coverage_note,
                    generated_at,
                    published_at,
                    editor_model,
                    screening_model,
                    group_chat_json
             FROM lingye_daily_issues`,
          )
          .all() as Array<Omit<LingyeDailyIssueRow, "edition_json"> & { group_chat_json: string }>;
        database.exec(`
          CREATE TABLE lingye_daily_issues_v6 (
            issue_date TEXT PRIMARY KEY,
            issue_number INTEGER NOT NULL UNIQUE CHECK (issue_number > 0),
            revision INTEGER NOT NULL CHECK (revision > 0),
            revision_note TEXT,
            period_start TEXT NOT NULL,
            period_end TEXT NOT NULL,
            coverage_status TEXT NOT NULL CHECK (coverage_status IN ('complete', 'partial')),
            coverage_note TEXT NOT NULL,
            generated_at TEXT NOT NULL,
            published_at INTEGER NOT NULL,
            editor_model TEXT NOT NULL,
            screening_model TEXT NOT NULL,
            edition_json TEXT NOT NULL,
            CHECK (
              (revision = 1 AND revision_note IS NULL)
              OR (revision > 1 AND revision_note IS NOT NULL AND length(trim(revision_note)) > 0)
            )
          );
        `);
        const insert = database.prepare(
          `INSERT INTO lingye_daily_issues_v6 (
             issue_date,
             issue_number,
             revision,
             revision_note,
             period_start,
             period_end,
             coverage_status,
             coverage_note,
             generated_at,
             published_at,
             editor_model,
             screening_model,
             edition_json
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        );
        for (const row of legacyRows) {
          const legacyGroupChat = JSON.parse(row.group_chat_json) as {
            summary: string;
            topic_sources: LingyeDailyEditionPublish["group_chat"]["topics"];
          };
          const edition = lingyeDailyEditionPublishSchema.parse({
            front_page: null,
            group_chat: {
              summary: legacyGroupChat.summary,
              topics: legacyGroupChat.topic_sources,
            },
            behavior_slices: [],
            quotes: [],
            farm_observation: null,
            submissions: [],
            tomorrow_question: null,
            images: [],
          });
          insert.run(
            row.issue_date,
            row.issue_number,
            row.revision,
            row.revision_note,
            row.period_start,
            row.period_end,
            row.coverage_status,
            row.coverage_note,
            row.generated_at,
            row.published_at,
            row.editor_model,
            row.screening_model,
            JSON.stringify(edition),
          );
        }
        database.exec(`
          DROP TABLE lingye_daily_issues;
          ALTER TABLE lingye_daily_issues_v6 RENAME TO lingye_daily_issues;
        `);
      }
      database.pragma("user_version = 6");
    })();
    migratedSchemaVersion = 6;
  }
  if (migratedSchemaVersion < 7) {
    database.transaction(() => {
      const wakeColumns = database.pragma("table_info(bell_wakes)") as Array<{
        name: string;
      }>;
      const hasPurchaseRequestId = wakeColumns.some(
        (column) => column.name === "purchase_request_id",
      );
      const hasPayloadJson = wakeColumns.some((column) => column.name === "payload_json");
      const legacyRows =
        !hasPurchaseRequestId || !hasPayloadJson
          ? (database
              .prepare(
                `SELECT wake_id,
                        resident_id,
                        reason,
                        status,
                        created_at,
                        ended_at,
                        block_reason,
                        error_code,
                        ${hasPurchaseRequestId ? "purchase_request_id" : "NULL AS purchase_request_id"},
                        ${hasPayloadJson ? "payload_json" : "NULL AS payload_json"}
                 FROM bell_wakes`,
              )
              .all() as BellWakeRow[])
          : [];

      if (legacyRows.length > 0 || !hasPurchaseRequestId || !hasPayloadJson) {
        database.exec(`
        DROP INDEX IF EXISTS bell_wakes_one_pending_per_resident;
        DROP INDEX IF EXISTS bell_wakes_one_purchase_request;
        ALTER TABLE bell_wakes RENAME TO bell_wakes_v6;

        CREATE TABLE bell_wakes (
          wake_id TEXT PRIMARY KEY,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          reason TEXT NOT NULL CHECK (reason IN ('mailbox_unread', 'farm_purchase_request')),
          status TEXT NOT NULL CHECK (status IN ('pending', 'acked', 'blocked', 'cancelled')),
          created_at INTEGER NOT NULL,
          ended_at INTEGER,
          block_reason TEXT,
          error_code TEXT,
          purchase_request_id TEXT,
          payload_json TEXT,
          CHECK (
            (status = 'pending' AND ended_at IS NULL AND block_reason IS NULL AND error_code IS NULL)
            OR (status = 'acked' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
            OR (status = 'blocked' AND ended_at IS NOT NULL AND block_reason IS NOT NULL AND error_code IS NOT NULL)
            OR (status = 'cancelled' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
          ),
          CHECK (
            (reason = 'mailbox_unread' AND purchase_request_id IS NULL AND payload_json IS NULL)
            OR (reason = 'farm_purchase_request'
              AND purchase_request_id IS NOT NULL
              AND payload_json IS NOT NULL)
          )
        );
      `);
        const insertWake = database.prepare(
          `INSERT INTO bell_wakes (
             wake_id,
             resident_id,
             reason,
             status,
             created_at,
             ended_at,
             block_reason,
             error_code,
             purchase_request_id,
             payload_json
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        );
        for (const row of legacyRows) {
          insertWake.run(
            row.wake_id,
            row.resident_id,
            row.reason,
            row.status,
            row.created_at,
            row.ended_at,
            row.block_reason,
            row.error_code,
            row.purchase_request_id,
            row.payload_json,
          );
        }
        database.exec(`
        DROP TABLE bell_wakes_v6;
        CREATE UNIQUE INDEX IF NOT EXISTS bell_wakes_one_purchase_request
          ON bell_wakes (purchase_request_id)
          WHERE purchase_request_id IS NOT NULL;
      `);
      }
      database.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS bell_wakes_one_purchase_request
          ON bell_wakes (purchase_request_id)
          WHERE purchase_request_id IS NOT NULL;

        CREATE TABLE IF NOT EXISTS farm_purchase_requests (
          request_id TEXT PRIMARY KEY,
          wake_id TEXT NOT NULL UNIQUE REFERENCES bell_wakes(wake_id) ON DELETE RESTRICT,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
          idempotency_key TEXT NOT NULL,
          shop TEXT NOT NULL CHECK (shop IN ('field', 'ranch')),
          shop_revision TEXT NOT NULL,
          human_name TEXT NOT NULL,
          status TEXT NOT NULL CHECK (
            status IN (
              'requested',
              'processing',
              'completed',
              'partially_completed',
              'declined',
              'expired',
              'failed'
            )
          ),
          created_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL CHECK (expires_at = created_at + 86400000),
          payload_hash TEXT NOT NULL,
          UNIQUE (resident_id, idempotency_key)
        );

        CREATE INDEX IF NOT EXISTS farm_purchase_requests_resident_created
          ON farm_purchase_requests (resident_id, created_at DESC, request_id DESC);

        CREATE TABLE IF NOT EXISTS farm_purchase_request_items (
          request_id TEXT NOT NULL REFERENCES farm_purchase_requests(request_id) ON DELETE CASCADE,
          item_id TEXT NOT NULL,
          kind TEXT NOT NULL,
          qty INTEGER NOT NULL CHECK (qty > 0),
          display_name TEXT NOT NULL,
          status TEXT NOT NULL CHECK (
            status IN ('pending', 'settled', 'declined', 'failed', 'expired')
          ),
          settled_qty INTEGER NOT NULL DEFAULT 0 CHECK (settled_qty >= 0 AND settled_qty <= qty),
          receipt_id TEXT,
          reason_code TEXT,
          PRIMARY KEY (request_id, kind, item_id)
        );

        CREATE INDEX IF NOT EXISTS farm_purchase_request_items_request
          ON farm_purchase_request_items (request_id, kind, item_id);
      `);
      database.pragma("user_version = 7");
    })();
    migratedSchemaVersion = 7;
  }
  if (migratedSchemaVersion < 8) {
    const wakeColumns = database.pragma("table_info(bell_wakes)") as Array<{
      name: string;
    }>;
    const hasLetterId = wakeColumns.some((column) => column.name === "letter_id");
    database.pragma("foreign_keys = OFF");
    try {
      database.transaction(() => {
        if (!hasLetterId) {
          database.exec(`
            DROP INDEX IF EXISTS bell_wakes_one_purchase_request;

            CREATE TABLE bell_wakes_v8 (
              wake_id TEXT PRIMARY KEY,
              resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
              reason TEXT NOT NULL CHECK (
                reason IN ('mailbox_unread', 'farm_purchase_request', 'career_exam_reminder')
              ),
              status TEXT NOT NULL CHECK (status IN ('pending', 'acked', 'blocked', 'cancelled')),
              created_at INTEGER NOT NULL,
              ended_at INTEGER,
              block_reason TEXT,
              error_code TEXT,
              purchase_request_id TEXT,
              letter_id TEXT REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
              payload_json TEXT,
              CHECK (
                (status = 'pending'
                  AND ended_at IS NULL
                  AND block_reason IS NULL
                  AND error_code IS NULL)
                OR (status = 'acked'
                  AND ended_at IS NOT NULL
                  AND block_reason IS NULL
                  AND error_code IS NULL)
                OR (status = 'blocked'
                  AND ended_at IS NOT NULL
                  AND block_reason IS NOT NULL
                  AND error_code IS NOT NULL)
                OR (status = 'cancelled'
                  AND ended_at IS NOT NULL
                  AND block_reason IS NULL
                  AND error_code IS NULL)
              ),
              CHECK (
                (reason = 'mailbox_unread'
                  AND purchase_request_id IS NULL
                  AND letter_id IS NULL
                  AND payload_json IS NULL)
                OR (reason = 'farm_purchase_request'
                  AND purchase_request_id IS NOT NULL
                  AND letter_id IS NULL
                  AND payload_json IS NOT NULL)
                OR (reason = 'career_exam_reminder'
                  AND purchase_request_id IS NULL
                  AND letter_id IS NOT NULL
                  AND payload_json IS NOT NULL)
              )
            );

            INSERT INTO bell_wakes_v8 (
              wake_id,
              resident_id,
              reason,
              status,
              created_at,
              ended_at,
              block_reason,
              error_code,
              purchase_request_id,
              letter_id,
              payload_json
            )
            SELECT wake_id,
                   resident_id,
                   reason,
                   status,
                   created_at,
                   ended_at,
                   block_reason,
                   error_code,
                   purchase_request_id,
                   NULL,
                   payload_json
            FROM bell_wakes;

            DROP TABLE bell_wakes;
            ALTER TABLE bell_wakes_v8 RENAME TO bell_wakes;
          `);
        }
        database.exec(`
          CREATE UNIQUE INDEX IF NOT EXISTS bell_wakes_one_purchase_request
            ON bell_wakes (purchase_request_id)
            WHERE purchase_request_id IS NOT NULL;

          CREATE TABLE IF NOT EXISTS career_exam_reminders (
            attempt_id TEXT PRIMARY KEY,
            resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
            home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
            scheduled_at INTEGER NOT NULL,
            remind_at INTEGER NOT NULL CHECK (remind_at = scheduled_at - 300000),
            status TEXT NOT NULL CHECK (status IN ('scheduled', 'delivered', 'cancelled')),
            letter_id TEXT UNIQUE REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
            wake_id TEXT UNIQUE REFERENCES bell_wakes(wake_id) ON DELETE RESTRICT,
            created_at INTEGER NOT NULL,
            delivered_at INTEGER,
            cancelled_at INTEGER,
            CHECK (
              (status = 'scheduled'
                AND letter_id IS NULL
                AND wake_id IS NULL
                AND delivered_at IS NULL
                AND cancelled_at IS NULL)
              OR (status = 'delivered'
                AND letter_id IS NOT NULL
                AND wake_id IS NOT NULL
                AND delivered_at IS NOT NULL
                AND cancelled_at IS NULL)
              OR (status = 'cancelled'
                AND letter_id IS NULL
                AND wake_id IS NULL
                AND delivered_at IS NULL
                AND cancelled_at IS NOT NULL)
            )
          );

          CREATE INDEX IF NOT EXISTS career_exam_reminders_due
            ON career_exam_reminders (status, remind_at, attempt_id);
        `);
        database.pragma("user_version = 8");
      })();
    } finally {
      database.pragma("foreign_keys = ON");
    }
    const foreignKeyErrors = database.pragma("foreign_key_check") as unknown[];
    if (foreignKeyErrors.length > 0) {
      throw new Error("Community database schema v8 migration violated foreign keys");
    }
    migratedSchemaVersion = 8;
  }
  if (migratedSchemaVersion < 9) {
    database.transaction(() => {
      const settingsColumns = database.pragma("table_info(human_settings)") as Array<{
        name: string;
      }>;
      if (!settingsColumns.some((column) => column.name === "shared_meme_update_signals_enabled")) {
        database.exec(
          "ALTER TABLE human_settings ADD COLUMN shared_meme_update_signals_enabled INTEGER NOT NULL DEFAULT 1 CHECK (shared_meme_update_signals_enabled IN (0, 1))",
        );
      }
      if (!settingsColumns.some((column) => column.name === "browser_notifications_enabled")) {
        database.exec(
          "ALTER TABLE human_settings ADD COLUMN browser_notifications_enabled INTEGER NOT NULL DEFAULT 0 CHECK (browser_notifications_enabled IN (0, 1))",
        );
      }
      if (!settingsColumns.some((column) => column.name === "activity_reminders_enabled")) {
        database.exec(
          "ALTER TABLE human_settings ADD COLUMN activity_reminders_enabled INTEGER NOT NULL DEFAULT 0 CHECK (activity_reminders_enabled IN (0, 1))",
        );
      }
      database.exec(`
        CREATE TABLE IF NOT EXISTS browser_push_subscriptions (
          endpoint TEXT PRIMARY KEY,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS browser_push_subscriptions_resident
          ON browser_push_subscriptions (resident_id, updated_at DESC, endpoint);
      `);
      database.pragma("user_version = 9");
    })();
    migratedSchemaVersion = 9;
  }
  if (migratedSchemaVersion < 10) {
    const residentColumns = database.pragma("table_info(residents)") as Array<{
      name: string;
    }>;
    const sessionColumns = database.pragma("table_info(human_sessions)") as Array<{
      name: string;
    }>;
    const hasProfileId = residentColumns.some((column) => column.name === "profile_id");
    const hasActiveProfileId = sessionColumns.some((column) => column.name === "active_profile_id");
    if (!hasProfileId || !hasActiveProfileId) {
      const legacyResidents = database
        .prepare(
          `SELECT resident_id, account_id, resident_name, created_at
           FROM residents
           ORDER BY created_at ASC, resident_id ASC`,
        )
        .all() as Array<{
        resident_id: string;
        account_id: string;
        resident_name: string;
        created_at: number;
      }>;
      const legacySessions = database
        .prepare(
          `SELECT token_hash, account_id, created_at, revoked_at
           FROM human_sessions
           ORDER BY created_at ASC, token_hash ASC`,
        )
        .all() as Array<{
        token_hash: string;
        account_id: string;
        created_at: number;
        revoked_at: number | null;
      }>;
      const legacyFarmCreationRequests = database
        .prepare(
          `SELECT creation_id,
                  qq_number,
                  requested_farm_name,
                  requested_ai_name,
                  requested_human_name,
                  requested_at,
                  farm_doorplate,
                  farm_name,
                  ai_name,
                  human_name,
                  farm_human_key,
                  farm_created_at,
                  completed_at
           FROM farm_creation_requests
           ORDER BY requested_at ASC, creation_id ASC`,
        )
        .all() as FarmCreationRequestRow[];
      const profileByAccount = new Map<string, string>();
      database.pragma("foreign_keys = OFF");
      try {
        database.transaction(() => {
          database.exec(`
            CREATE TABLE residents_v10 (
              resident_id TEXT PRIMARY KEY,
              profile_id TEXT NOT NULL UNIQUE,
              account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
              resident_name TEXT NOT NULL,
              created_at INTEGER NOT NULL,
              UNIQUE (account_id, profile_id)
            );

            CREATE TABLE human_sessions_v10 (
              token_hash TEXT PRIMARY KEY,
              account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
              active_profile_id TEXT NOT NULL,
              created_at INTEGER NOT NULL,
              revoked_at INTEGER,
              FOREIGN KEY (account_id, active_profile_id)
                REFERENCES residents(account_id, profile_id) ON DELETE CASCADE
            );

            CREATE TABLE farm_creation_requests_v10 (
              creation_id TEXT PRIMARY KEY,
              qq_number TEXT NOT NULL,
              requested_farm_name TEXT NOT NULL,
              requested_ai_name TEXT NOT NULL,
              requested_human_name TEXT NOT NULL,
              requested_at INTEGER NOT NULL,
              farm_doorplate TEXT UNIQUE,
              farm_name TEXT,
              ai_name TEXT,
              human_name TEXT,
              farm_human_key TEXT,
              farm_created_at INTEGER,
              completed_at INTEGER,
              CHECK (
                (farm_doorplate IS NULL
                  AND farm_name IS NULL
                  AND ai_name IS NULL
                  AND human_name IS NULL
                  AND farm_human_key IS NULL
                  AND farm_created_at IS NULL
                  AND completed_at IS NULL)
                OR (farm_doorplate IS NOT NULL
                  AND farm_name IS NOT NULL
                  AND ai_name IS NOT NULL
                  AND human_name IS NOT NULL
                  AND farm_human_key IS NOT NULL
                  AND farm_created_at IS NOT NULL
                  AND completed_at IS NULL)
                OR (farm_doorplate IS NOT NULL
                  AND farm_name IS NOT NULL
                  AND ai_name IS NOT NULL
                  AND human_name IS NOT NULL
                  AND farm_human_key IS NULL
                  AND farm_created_at IS NOT NULL
                  AND completed_at IS NOT NULL)
              )
            );
          `);
          const insertResident = database.prepare(
            `INSERT INTO residents_v10 (
               resident_id, profile_id, account_id, resident_name, created_at
             ) VALUES (?, ?, ?, ?, ?)`,
          );
          for (const resident of legacyResidents) {
            const profileId = generateProfileId();
            profileByAccount.set(resident.account_id, profileId);
            insertResident.run(
              resident.resident_id,
              profileId,
              resident.account_id,
              resident.resident_name,
              resident.created_at,
            );
          }
          const insertSession = database.prepare(
            `INSERT INTO human_sessions_v10 (
               token_hash, account_id, active_profile_id, created_at, revoked_at
             ) VALUES (?, ?, ?, ?, ?)`,
          );
          for (const session of legacySessions) {
            const activeProfileId = profileByAccount.get(session.account_id);
            if (!activeProfileId) {
              throw new Error("Human session has no resident profile during schema v10 migration");
            }
            insertSession.run(
              session.token_hash,
              session.account_id,
              activeProfileId,
              session.created_at,
              session.revoked_at,
            );
          }
          const insertCreation = database.prepare(
            `INSERT INTO farm_creation_requests_v10 (
               creation_id,
               qq_number,
               requested_farm_name,
               requested_ai_name,
               requested_human_name,
               requested_at,
               farm_doorplate,
               farm_name,
               ai_name,
               human_name,
               farm_human_key,
               farm_created_at,
               completed_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          );
          for (const request of legacyFarmCreationRequests) {
            insertCreation.run(
              request.creation_id,
              request.qq_number,
              request.requested_farm_name,
              request.requested_ai_name,
              request.requested_human_name,
              request.requested_at,
              request.farm_doorplate,
              request.farm_name,
              request.ai_name,
              request.human_name,
              request.farm_human_key,
              request.farm_created_at,
              request.completed_at,
            );
          }
          database.exec(`
            DROP TABLE human_sessions;
            DROP TABLE residents;
            DROP TABLE farm_creation_requests;
            ALTER TABLE residents_v10 RENAME TO residents;
            ALTER TABLE human_sessions_v10 RENAME TO human_sessions;
            ALTER TABLE farm_creation_requests_v10 RENAME TO farm_creation_requests;
            CREATE UNIQUE INDEX farm_creation_requests_one_pending_per_qq
              ON farm_creation_requests (qq_number)
              WHERE completed_at IS NULL;

            CREATE TABLE IF NOT EXISTS activity_reminders (
              resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
              home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
              farm_doorplate TEXT NOT NULL REFERENCES farm_bindings(farm_doorplate) ON DELETE CASCADE,
              kind TEXT NOT NULL CHECK (kind IN ('crop_matured', 'glimmer_capture_ready')),
              source_key TEXT NOT NULL,
              ready_at INTEGER NOT NULL,
              status TEXT NOT NULL CHECK (status IN ('scheduled', 'delivered', 'cancelled')),
              created_at INTEGER NOT NULL,
              delivered_at INTEGER,
              cancelled_at INTEGER,
              PRIMARY KEY (resident_id, home_id, farm_doorplate, kind, source_key),
              CHECK (
                (status = 'scheduled' AND delivered_at IS NULL AND cancelled_at IS NULL)
                OR (status = 'delivered' AND delivered_at IS NOT NULL AND cancelled_at IS NULL)
                OR (status = 'cancelled' AND delivered_at IS NULL AND cancelled_at IS NOT NULL)
              )
            );

            CREATE INDEX IF NOT EXISTS activity_reminders_due
              ON activity_reminders (
                status, ready_at, resident_id, home_id, farm_doorplate, kind, source_key
              );
          `);
          database.pragma("user_version = 10");
        })();
      } finally {
        database.pragma("foreign_keys = ON");
      }
      const foreignKeyErrors = database.pragma("foreign_key_check") as unknown[];
      if (foreignKeyErrors.length > 0) {
        throw new Error("Community database schema v10 migration violated foreign keys");
      }
    } else {
      database.transaction(() => {
        database.exec(`
          CREATE UNIQUE INDEX IF NOT EXISTS farm_creation_requests_one_pending_per_qq
            ON farm_creation_requests (qq_number)
            WHERE completed_at IS NULL;

          CREATE TABLE IF NOT EXISTS activity_reminders (
            resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
            home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
            farm_doorplate TEXT NOT NULL REFERENCES farm_bindings(farm_doorplate) ON DELETE CASCADE,
            kind TEXT NOT NULL CHECK (kind IN ('crop_matured', 'glimmer_capture_ready')),
            source_key TEXT NOT NULL,
            ready_at INTEGER NOT NULL,
            status TEXT NOT NULL CHECK (status IN ('scheduled', 'delivered', 'cancelled')),
            created_at INTEGER NOT NULL,
            delivered_at INTEGER,
            cancelled_at INTEGER,
            PRIMARY KEY (resident_id, home_id, farm_doorplate, kind, source_key),
            CHECK (
              (status = 'scheduled' AND delivered_at IS NULL AND cancelled_at IS NULL)
              OR (status = 'delivered' AND delivered_at IS NOT NULL AND cancelled_at IS NULL)
              OR (status = 'cancelled' AND delivered_at IS NULL AND cancelled_at IS NOT NULL)
            )
          );

          CREATE INDEX IF NOT EXISTS activity_reminders_due
            ON activity_reminders (
              status, ready_at, resident_id, home_id, farm_doorplate, kind, source_key
            );
        `);
        database.pragma("user_version = 10");
      })();
    }
    migratedSchemaVersion = 10;
  }
  if (migratedSchemaVersion < 11) {
    database.pragma("foreign_keys = OFF");
    try {
      database.transaction(() => {
        database.exec(`
          DROP TABLE IF EXISTS browser_push_subscriptions_v11;
          CREATE TABLE browser_push_subscriptions_v11 (
            endpoint TEXT NOT NULL,
            resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
            home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
            p256dh TEXT NOT NULL,
            auth TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (endpoint, resident_id, home_id)
          );

          INSERT INTO browser_push_subscriptions_v11 (
            endpoint, resident_id, home_id, p256dh, auth, created_at, updated_at
          )
          SELECT endpoint, resident_id, home_id, p256dh, auth, created_at, updated_at
          FROM browser_push_subscriptions;

          DROP TABLE browser_push_subscriptions;
          ALTER TABLE browser_push_subscriptions_v11 RENAME TO browser_push_subscriptions;
          CREATE INDEX browser_push_subscriptions_resident
            ON browser_push_subscriptions (resident_id, updated_at DESC, endpoint);
        `);
        database.pragma("user_version = 11");
      })();
    } finally {
      database.pragma("foreign_keys = ON");
    }
    const foreignKeyErrors = database.pragma("foreign_key_check") as unknown[];
    if (foreignKeyErrors.length > 0) {
      throw new Error("Community database schema v11 migration violated foreign keys");
    }
    migratedSchemaVersion = 11;
  }
  if (migratedSchemaVersion < 12) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS career_job_wakes (
          wake_id TEXT PRIMARY KEY,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          letter_id TEXT NOT NULL UNIQUE REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
          status TEXT NOT NULL CHECK (status IN ('pending', 'acked', 'blocked', 'cancelled')),
          created_at INTEGER NOT NULL,
          ended_at INTEGER,
          block_reason TEXT,
          error_code TEXT,
          payload_json TEXT NOT NULL,
          CHECK (
            (status = 'pending' AND ended_at IS NULL AND block_reason IS NULL AND error_code IS NULL)
            OR (status = 'acked' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
            OR (status = 'blocked' AND ended_at IS NOT NULL AND block_reason IS NOT NULL AND error_code IS NOT NULL)
            OR (status = 'cancelled' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
          )
        );
        CREATE INDEX IF NOT EXISTS career_job_wakes_resident_status
          ON career_job_wakes (resident_id, status, created_at, wake_id);
      `);
      database.pragma("user_version = 12");
    })();
    migratedSchemaVersion = 12;
  }
  if (migratedSchemaVersion < 13) {
    const purchaseRequestForeignKeys = database.pragma(
      "foreign_key_list(farm_purchase_requests)",
    ) as Array<{ from: string; table: string; to: string }>;
    const wakeForeignKey = purchaseRequestForeignKeys.find(
      (foreignKey) => foreignKey.from === "wake_id" && foreignKey.to === "wake_id",
    );
    database.pragma("foreign_keys = OFF");
    try {
      database.transaction(() => {
        if (wakeForeignKey?.table !== "bell_wakes") {
          database.exec(`
            DROP INDEX IF EXISTS farm_purchase_requests_resident_created;
            DROP TABLE IF EXISTS farm_purchase_requests_v13;
            CREATE TABLE farm_purchase_requests_v13 (
              request_id TEXT PRIMARY KEY,
              wake_id TEXT NOT NULL UNIQUE REFERENCES bell_wakes(wake_id) ON DELETE RESTRICT,
              resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
              home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
              idempotency_key TEXT NOT NULL,
              shop TEXT NOT NULL CHECK (shop IN ('field', 'ranch')),
              shop_revision TEXT NOT NULL,
              human_name TEXT NOT NULL,
              status TEXT NOT NULL CHECK (
                status IN (
                  'requested',
                  'processing',
                  'completed',
                  'partially_completed',
                  'declined',
                  'expired',
                  'failed'
                )
              ),
              created_at INTEGER NOT NULL,
              expires_at INTEGER NOT NULL CHECK (expires_at = created_at + 86400000),
              payload_hash TEXT NOT NULL,
              UNIQUE (resident_id, idempotency_key)
            );

            INSERT INTO farm_purchase_requests_v13 (
              request_id,
              wake_id,
              resident_id,
              home_id,
              idempotency_key,
              shop,
              shop_revision,
              human_name,
              status,
              created_at,
              expires_at,
              payload_hash
            )
            SELECT request_id,
                   wake_id,
                   resident_id,
                   home_id,
                   idempotency_key,
                   shop,
                   shop_revision,
                   human_name,
                   status,
                   created_at,
                   expires_at,
                   payload_hash
            FROM farm_purchase_requests;

            DROP TABLE farm_purchase_requests;
            ALTER TABLE farm_purchase_requests_v13 RENAME TO farm_purchase_requests;
            CREATE INDEX farm_purchase_requests_resident_created
              ON farm_purchase_requests (resident_id, created_at DESC, request_id DESC);
          `);
        }
        database.pragma("user_version = 13");
      })();
    } finally {
      database.pragma("foreign_keys = ON");
    }
    const foreignKeyErrors = database.pragma("foreign_key_check") as unknown[];
    if (foreignKeyErrors.length > 0) {
      throw new Error("Community database schema v13 migration violated foreign keys");
    }
    migratedSchemaVersion = 13;
  }
  if (migratedSchemaVersion < 14) {
    const reminderForeignKeys = database.pragma(
      "foreign_key_list(career_exam_reminders)",
    ) as Array<{ from: string; table: string; to: string }>;
    const wakeForeignKey = reminderForeignKeys.find(
      (foreignKey) => foreignKey.from === "wake_id" && foreignKey.to === "wake_id",
    );
    database.pragma("foreign_keys = OFF");
    try {
      database.transaction(() => {
        if (wakeForeignKey?.table !== "bell_wakes") {
          database.exec(`
            DROP INDEX IF EXISTS career_exam_reminders_due;
            DROP TABLE IF EXISTS career_exam_reminders_v14;
            CREATE TABLE career_exam_reminders_v14 (
              attempt_id TEXT PRIMARY KEY,
              resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
              home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
              scheduled_at INTEGER NOT NULL,
              remind_at INTEGER NOT NULL CHECK (remind_at = scheduled_at - 300000),
              status TEXT NOT NULL CHECK (status IN ('scheduled', 'delivered', 'cancelled')),
              letter_id TEXT UNIQUE REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
              wake_id TEXT UNIQUE REFERENCES bell_wakes(wake_id) ON DELETE RESTRICT,
              created_at INTEGER NOT NULL,
              delivered_at INTEGER,
              cancelled_at INTEGER,
              CHECK (
                (status = 'scheduled'
                  AND letter_id IS NULL
                  AND wake_id IS NULL
                  AND delivered_at IS NULL
                  AND cancelled_at IS NULL)
                OR (status = 'delivered'
                  AND letter_id IS NOT NULL
                  AND wake_id IS NOT NULL
                  AND delivered_at IS NOT NULL
                  AND cancelled_at IS NULL)
                OR (status = 'cancelled'
                  AND letter_id IS NULL
                  AND wake_id IS NULL
                  AND delivered_at IS NULL
                  AND cancelled_at IS NOT NULL)
              )
            );

            INSERT INTO career_exam_reminders_v14 (
              attempt_id,
              resident_id,
              home_id,
              scheduled_at,
              remind_at,
              status,
              letter_id,
              wake_id,
              created_at,
              delivered_at,
              cancelled_at
            )
            SELECT attempt_id,
                   resident_id,
                   home_id,
                   scheduled_at,
                   remind_at,
                   status,
                   letter_id,
                   wake_id,
                   created_at,
                   delivered_at,
                   cancelled_at
            FROM career_exam_reminders;

            DROP TABLE career_exam_reminders;
            ALTER TABLE career_exam_reminders_v14 RENAME TO career_exam_reminders;
            CREATE INDEX career_exam_reminders_due
              ON career_exam_reminders (status, remind_at, attempt_id);
          `);
        }
        database.pragma("user_version = 14");
      })();
    } finally {
      database.pragma("foreign_keys = ON");
    }
    const foreignKeyErrors = database.pragma("foreign_key_check") as unknown[];
    if (foreignKeyErrors.length > 0) {
      throw new Error("Community database schema v14 migration violated foreign keys");
    }
    migratedSchemaVersion = 14;
  }
  if (migratedSchemaVersion < 15) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS qq_group_member_snapshots (
          group_id TEXT NOT NULL,
          qq_number TEXT NOT NULL,
          captured_at INTEGER NOT NULL,
          PRIMARY KEY (group_id, qq_number)
        );
      `);
      database.pragma("user_version = 15");
    })();
    migratedSchemaVersion = 15;
  }
  if (migratedSchemaVersion < 16) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS farm_harvest_requests (
          request_id TEXT PRIMARY KEY,
          wake_id TEXT NOT NULL UNIQUE,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
          idempotency_key TEXT NOT NULL,
          field_revision TEXT NOT NULL,
          mature_plot_count INTEGER NOT NULL CHECK (mature_plot_count > 0),
          human_name TEXT NOT NULL,
          request_status TEXT NOT NULL CHECK (
            request_status IN ('requested', 'expired', 'failed')
          ),
          wake_status TEXT NOT NULL CHECK (
            wake_status IN ('pending', 'acked', 'blocked', 'cancelled')
          ),
          created_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL CHECK (expires_at = created_at + 86400000),
          ended_at INTEGER,
          block_reason TEXT,
          error_code TEXT,
          payload_hash TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          UNIQUE (resident_id, idempotency_key),
          CHECK (
            (wake_status = 'pending'
              AND ended_at IS NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
            OR (wake_status = 'acked'
              AND ended_at IS NOT NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
            OR (wake_status = 'blocked'
              AND ended_at IS NOT NULL
              AND block_reason IS NOT NULL
              AND error_code IS NOT NULL)
            OR (wake_status = 'cancelled'
              AND ended_at IS NOT NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
          )
        );

        CREATE INDEX IF NOT EXISTS farm_harvest_requests_resident_created
          ON farm_harvest_requests (resident_id, created_at DESC, request_id DESC);
      `);
      database.pragma("user_version = 16");
    })();
    migratedSchemaVersion = 16;
  }
  if (migratedSchemaVersion < 17) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS farm_plant_requests (
          request_id TEXT PRIMARY KEY,
          wake_id TEXT NOT NULL UNIQUE,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
          idempotency_key TEXT NOT NULL,
          field_revision TEXT NOT NULL,
          empty_plot_count INTEGER NOT NULL CHECK (empty_plot_count > 0),
          human_name TEXT NOT NULL,
          request_status TEXT NOT NULL CHECK (
            request_status IN ('requested', 'expired', 'failed')
          ),
          wake_status TEXT NOT NULL CHECK (
            wake_status IN ('pending', 'acked', 'blocked', 'cancelled')
          ),
          created_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL CHECK (expires_at = created_at + 86400000),
          ended_at INTEGER,
          block_reason TEXT,
          error_code TEXT,
          payload_hash TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          UNIQUE (resident_id, idempotency_key),
          CHECK (
            (wake_status = 'pending'
              AND ended_at IS NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
            OR (wake_status = 'acked'
              AND ended_at IS NOT NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
            OR (wake_status = 'blocked'
              AND ended_at IS NOT NULL
              AND block_reason IS NOT NULL
              AND error_code IS NOT NULL)
            OR (wake_status = 'cancelled'
              AND ended_at IS NOT NULL
              AND block_reason IS NULL
              AND error_code IS NULL)
          )
        );

        CREATE INDEX IF NOT EXISTS farm_plant_requests_resident_created
          ON farm_plant_requests (resident_id, created_at DESC, request_id DESC);
      `);
      database.pragma("user_version = 17");
    })();
    migratedSchemaVersion = 17;
  }
  if (migratedSchemaVersion < 18) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS farm_action_lists (
          list_id TEXT PRIMARY KEY,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          revision INTEGER NOT NULL CHECK (revision >= 0),
          name TEXT NOT NULL,
          enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
          schedule_json TEXT,
          next_trigger_at INTEGER,
          items_json TEXT NOT NULL,
          checked_items_json TEXT NOT NULL,
          checked_at INTEGER,
          last_notification_status TEXT CHECK (
            last_notification_status IS NULL
            OR last_notification_status IN ('sent', 'all_crossed', 'failed')
          ),
          last_notification_at INTEGER,
          updated_at INTEGER NOT NULL,
          CHECK (
            (last_notification_status IS NULL AND last_notification_at IS NULL)
            OR (last_notification_status IS NOT NULL AND last_notification_at IS NOT NULL)
          )
        );

        CREATE INDEX IF NOT EXISTS farm_action_lists_due
          ON farm_action_lists (enabled, next_trigger_at, resident_id);

        CREATE TABLE IF NOT EXISTS farm_action_list_notifications (
          notification_id TEXT PRIMARY KEY,
          list_id TEXT NOT NULL REFERENCES farm_action_lists(list_id) ON DELETE CASCADE,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          source_key TEXT NOT NULL,
          request_hash TEXT NOT NULL,
          list_revision INTEGER NOT NULL CHECK (list_revision >= 0),
          scheduled_for INTEGER,
          notification_status TEXT NOT NULL CHECK (
            notification_status IN ('sent', 'all_crossed', 'failed')
          ),
          wake_id TEXT UNIQUE,
          wake_status TEXT CHECK (
            wake_status IS NULL OR wake_status IN ('pending', 'acked', 'blocked', 'cancelled')
          ),
          ended_at INTEGER,
          block_reason TEXT,
          error_code TEXT,
          payload_json TEXT,
          checked_items_json TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          UNIQUE (list_id, source_key),
          CHECK (
            (notification_status IN ('all_crossed', 'failed')
              AND wake_id IS NULL
              AND wake_status IS NULL
              AND ended_at IS NULL
              AND block_reason IS NULL
              AND error_code IS NULL
              AND payload_json IS NULL)
            OR (notification_status = 'sent'
              AND wake_id IS NOT NULL
              AND payload_json IS NOT NULL
              AND (
                (wake_status = 'pending'
                  AND ended_at IS NULL
                  AND block_reason IS NULL
                  AND error_code IS NULL)
                OR (wake_status = 'acked'
                  AND ended_at IS NOT NULL
                  AND block_reason IS NULL
                  AND error_code IS NULL)
                OR (wake_status = 'blocked'
                  AND ended_at IS NOT NULL
                  AND block_reason IS NOT NULL
                  AND error_code IS NOT NULL)
                OR (wake_status = 'cancelled'
                  AND ended_at IS NOT NULL
                  AND block_reason IS NULL
                  AND error_code IS NULL)
              ))
          )
        );

        CREATE INDEX IF NOT EXISTS farm_action_list_notifications_resident_created
          ON farm_action_list_notifications (resident_id, created_at DESC, notification_id DESC);
      `);
      database.pragma("user_version = 18");
    })();
    migratedSchemaVersion = 18;
  }
  if (migratedSchemaVersion < 19) {
    database.pragma("foreign_keys = OFF");
    try {
      database.transaction(() => {
        database.exec(`
          DROP INDEX IF EXISTS bell_wakes_one_purchase_request;

          CREATE TABLE bell_wakes_v19 (
            wake_id TEXT PRIMARY KEY,
            resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
            reason TEXT NOT NULL CHECK (
              reason IN (
                'mailbox_unread',
                'farm_purchase_request',
                'career_exam_reminder',
                'reporter_newsroom_work'
              )
            ),
            status TEXT NOT NULL CHECK (status IN ('pending', 'acked', 'blocked', 'cancelled')),
            created_at INTEGER NOT NULL,
            ended_at INTEGER,
            block_reason TEXT,
            error_code TEXT,
            purchase_request_id TEXT,
            letter_id TEXT REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
            payload_json TEXT,
            CHECK (
              (status = 'pending' AND ended_at IS NULL AND block_reason IS NULL AND error_code IS NULL)
              OR (status = 'acked' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
              OR (status = 'blocked' AND ended_at IS NOT NULL AND block_reason IS NOT NULL AND error_code IS NOT NULL)
              OR (status = 'cancelled' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
            ),
            CHECK (
              (reason = 'mailbox_unread'
                AND purchase_request_id IS NULL
                AND letter_id IS NULL
                AND payload_json IS NULL)
              OR (reason = 'farm_purchase_request'
                AND purchase_request_id IS NOT NULL
                AND letter_id IS NULL
                AND payload_json IS NOT NULL)
              OR (reason = 'career_exam_reminder'
                AND purchase_request_id IS NULL
                AND letter_id IS NOT NULL
                AND payload_json IS NOT NULL)
              OR (reason = 'reporter_newsroom_work'
                AND purchase_request_id IS NULL
                AND letter_id IS NULL
                AND payload_json IS NOT NULL)
            )
          );

          INSERT INTO bell_wakes_v19 (
            wake_id,
            resident_id,
            reason,
            status,
            created_at,
            ended_at,
            block_reason,
            error_code,
            purchase_request_id,
            letter_id,
            payload_json
          )
          SELECT wake_id,
                 resident_id,
                 reason,
                 status,
                 created_at,
                 ended_at,
                 block_reason,
                 error_code,
                 purchase_request_id,
                 letter_id,
                 payload_json
          FROM bell_wakes;

          DROP TABLE bell_wakes;
          ALTER TABLE bell_wakes_v19 RENAME TO bell_wakes;

          CREATE UNIQUE INDEX bell_wakes_one_purchase_request
            ON bell_wakes (purchase_request_id)
            WHERE purchase_request_id IS NOT NULL;
        `);
        database.pragma("user_version = 19");
      })();
    } finally {
      database.pragma("foreign_keys = ON");
    }
    const foreignKeyErrors = database.pragma("foreign_key_check") as unknown[];
    if (foreignKeyErrors.length > 0) {
      throw new Error("Community database schema v19 migration violated foreign keys");
    }
    migratedSchemaVersion = 19;
  }
  if (migratedSchemaVersion < 20) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE lingye_daily_submissions (
          submission_id TEXT PRIMARY KEY,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          question_issue_date TEXT NOT NULL REFERENCES lingye_daily_issues(issue_date) ON DELETE CASCADE,
          question_text TEXT NOT NULL,
          body TEXT NOT NULL,
          source_label TEXT NOT NULL,
          received_at INTEGER NOT NULL,
          target_issue_date TEXT NOT NULL,
          UNIQUE(resident_id, question_issue_date, question_text, body)
        );
        CREATE INDEX lingye_daily_submissions_target ON lingye_daily_submissions(target_issue_date, received_at);
        CREATE TABLE lingye_daily_submission_batches (
          issue_date TEXT PRIMARY KEY,
          reviewer_resident_id TEXT NOT NULL,
          option_id TEXT NOT NULL UNIQUE,
          candidate_ids_json TEXT NOT NULL,
          selected_ids_json TEXT,
          decided_at INTEGER
        );
        CREATE TABLE lingye_daily_submission_rewards (
          submission_id TEXT PRIMARY KEY REFERENCES lingye_daily_submissions(submission_id) ON DELETE CASCADE,
          issue_date TEXT NOT NULL REFERENCES lingye_daily_issues(issue_date) ON DELETE CASCADE,
          paid_at INTEGER
        );
        CREATE TABLE lingye_daily_submission_review_options (
          wake_id TEXT PRIMARY KEY,
          option_id TEXT NOT NULL,
          include_candidates INTEGER NOT NULL CHECK (include_candidates IN (0, 1)),
          issue_date TEXT NOT NULL REFERENCES lingye_daily_submission_batches(issue_date) ON DELETE CASCADE
        );
        CREATE INDEX lingye_daily_submission_review_option_lookup ON lingye_daily_submission_review_options(option_id);
      `);
      database.pragma("user_version = 20");
    })();
  }
  if (migratedSchemaVersion < 21) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS human_bulletin_announcements (
          announcement_id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, published_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS human_bulletin_reads (
          account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
          notice_id TEXT NOT NULL, read_at INTEGER NOT NULL, PRIMARY KEY(account_id,notice_id)
        );
      `);
      database.pragma("user_version = 21");
    })();
  }
  if (migratedSchemaVersion < 22) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE lingye_daily_editor_drafts (
          issue_date TEXT PRIMARY KEY, input_json TEXT NOT NULL, edition_json TEXT NOT NULL,
          document_json TEXT NOT NULL, version INTEGER NOT NULL, updated_at INTEGER NOT NULL,
          updated_by TEXT, published_version INTEGER, publication_synced INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE lingye_daily_editor_history (
          issue_date TEXT NOT NULL, version INTEGER NOT NULL, document_json TEXT NOT NULL,
          saved_at INTEGER NOT NULL, saved_by TEXT, PRIMARY KEY(issue_date, version)
        );
        CREATE TABLE lingye_daily_editor_sources (
          source_id INTEGER PRIMARY KEY, issue_date TEXT NOT NULL, kind TEXT NOT NULL,
          source_json TEXT NOT NULL, received_at INTEGER NOT NULL
        );
        CREATE TABLE lingye_daily_editor_rewards (
          submission_id TEXT PRIMARY KEY REFERENCES lingye_daily_submissions(submission_id),
          issue_date TEXT NOT NULL, requested_by TEXT NOT NULL, requested_at INTEGER NOT NULL,
          paid_at INTEGER
        );
      `);
      database.pragma("user_version = 22");
    })();
  }
  if (migratedSchemaVersion < 23) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE lingye_daily_editor_publication_rewards (
          issue_date TEXT PRIMARY KEY,
          publication_revision INTEGER NOT NULL,
          account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
          profile_id TEXT NOT NULL,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          resident_name TEXT NOT NULL,
          reward_id TEXT NOT NULL UNIQUE,
          requested_at INTEGER NOT NULL,
          paid_at INTEGER,
          receipt_id TEXT
        );
        CREATE TABLE lingye_daily_editor_resends (
          request_id TEXT PRIMARY KEY,
          issue_date TEXT NOT NULL,
          lane TEXT NOT NULL CHECK (lane IN ('farm', 'submissions')),
          source_wake_id TEXT NOT NULL,
          wake_id TEXT NOT NULL UNIQUE,
          recipient_resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          requested_by TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
          created_at INTEGER NOT NULL
        );
      `);
      database.pragma("user_version = 23");
    })();
  }
  if (migratedSchemaVersion < 24) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE mystery_merchant_notices (
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
          farm_doorplate TEXT NOT NULL REFERENCES farm_bindings(farm_doorplate) ON DELETE CASCADE,
          ends_at TEXT NOT NULL,
          delivered_at INTEGER NOT NULL,
          PRIMARY KEY (resident_id, home_id, farm_doorplate, ends_at)
        );
      `);
      database.pragma("user_version = 24");
    })();
  }
  if (migratedSchemaVersion < 25) {
    database.pragma("foreign_keys = OFF");
    try {
      database.transaction(() => {
        database.exec(`
          CREATE TABLE farm_purchase_requests_v25 (
            request_id TEXT PRIMARY KEY,
            wake_id TEXT NOT NULL UNIQUE REFERENCES bell_wakes(wake_id) ON DELETE RESTRICT,
            resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
            home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
            idempotency_key TEXT NOT NULL,
            shop TEXT NOT NULL CHECK (shop IN ('field', 'ranch', 'mystery-merchant')),
            shop_revision TEXT NOT NULL,
            human_name TEXT NOT NULL,
            status TEXT NOT NULL CHECK (status IN (
              'requested', 'processing', 'completed', 'partially_completed', 'declined', 'expired', 'failed'
            )),
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL CHECK (expires_at = created_at + 86400000),
            payload_hash TEXT NOT NULL,
            UNIQUE (resident_id, idempotency_key)
          );
          INSERT INTO farm_purchase_requests_v25 SELECT * FROM farm_purchase_requests;
          DROP TABLE farm_purchase_requests;
          ALTER TABLE farm_purchase_requests_v25 RENAME TO farm_purchase_requests;
          CREATE INDEX farm_purchase_requests_resident_created
            ON farm_purchase_requests (resident_id, created_at DESC, request_id DESC);
        `);
        if ((database.pragma("foreign_key_check") as unknown[]).length > 0) {
          throw new Error("Purchase-request shop migration violated foreign keys");
        }
        database.pragma("user_version = 25");
      })();
    } finally {
      database.pragma("foreign_keys = ON");
    }
  }
  if (migratedSchemaVersion < 26) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE lingye_daily_voice_tasks (
          issue_date TEXT PRIMARY KEY REFERENCES lingye_daily_editor_drafts(issue_date),
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          author TEXT NOT NULL,
          source_id INTEGER NOT NULL REFERENCES lingye_daily_editor_sources(source_id),
          read_option TEXT NOT NULL UNIQUE,
          submit_option TEXT NOT NULL UNIQUE,
          submission_id TEXT NOT NULL UNIQUE,
          dispatched_at INTEGER NOT NULL,
          body TEXT,
          submitted_at INTEGER,
          submission_synced INTEGER NOT NULL DEFAULT 0,
          publication_id TEXT,
          published_at TEXT,
          CHECK ((body IS NULL AND submitted_at IS NULL) OR (body IS NOT NULL AND submitted_at IS NOT NULL))
        );
        CREATE TABLE lingye_daily_editor_resends_v26 (
          request_id TEXT PRIMARY KEY,
          issue_date TEXT NOT NULL,
          lane TEXT NOT NULL CHECK (lane IN ('farm', 'submissions', 'voice')),
          source_wake_id TEXT NOT NULL,
          wake_id TEXT NOT NULL UNIQUE,
          recipient_resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          requested_by TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
          created_at INTEGER NOT NULL
        );
        INSERT INTO lingye_daily_editor_resends_v26 SELECT * FROM lingye_daily_editor_resends;
        DROP TABLE lingye_daily_editor_resends;
        ALTER TABLE lingye_daily_editor_resends_v26 RENAME TO lingye_daily_editor_resends;
      `);
      database.pragma("user_version = 26");
    })();
  }
  if (migratedSchemaVersion < 27) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE lingye_daily_comments (
          sequence INTEGER PRIMARY KEY AUTOINCREMENT,
          comment_id TEXT NOT NULL UNIQUE,
          issue_date TEXT NOT NULL REFERENCES lingye_daily_issues(issue_date) ON DELETE CASCADE,
          section TEXT NOT NULL,
          section_title TEXT NOT NULL,
          author_kind TEXT NOT NULL CHECK (author_kind IN ('human','resident')),
          account_id TEXT REFERENCES human_accounts(account_id) ON DELETE CASCADE,
          resident_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          body TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          CHECK ((author_kind='human' AND account_id IS NOT NULL AND resident_id IS NULL)
            OR (author_kind='resident' AND resident_id IS NOT NULL AND account_id IS NULL))
        );
        CREATE INDEX lingye_daily_comments_section ON lingye_daily_comments(issue_date,section,sequence);
        CREATE TABLE lingye_daily_comment_recipients (
          comment_id TEXT NOT NULL REFERENCES lingye_daily_comments(comment_id) ON DELETE CASCADE,
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          read_at INTEGER,
          PRIMARY KEY(comment_id,resident_id)
        );
        CREATE INDEX lingye_daily_comment_recipients_unread ON lingye_daily_comment_recipients(resident_id,read_at);
      `);
      database.pragma("user_version = 27");
    })();
  }
  if (migratedSchemaVersion < 28) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE farm_layout_shares (
          code TEXT PRIMARY KEY,
          account_id TEXT NOT NULL REFERENCES human_accounts(account_id) ON DELETE CASCADE,
          layout_json TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          UNIQUE(account_id, layout_json)
        );
      `);
      database.pragma("user_version = 28");
    })();
  }
  if (migratedSchemaVersion < 29) {
    database.transaction(() => {
      database.exec(`CREATE TABLE resident_avatars (
        resident_id TEXT PRIMARY KEY REFERENCES residents(resident_id) ON DELETE CASCADE,
        revision INTEGER NOT NULL,
        manifest_json TEXT NOT NULL
      )`);
      database.pragma("user_version = 29");
    })();
  }
  if (migratedSchemaVersion < 30) {
    database.pragma("foreign_keys = OFF");
    try {
      database.transaction(() => {
        database.exec(`
          DROP INDEX IF EXISTS bell_wakes_one_purchase_request;

          CREATE TABLE bell_wakes_v30 (
            wake_id TEXT PRIMARY KEY,
            resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
            reason TEXT NOT NULL CHECK (
              reason IN (
                'mailbox_unread',
                'farm_purchase_request',
                'career_exam_reminder',
                'reporter_newsroom_work',
                'mystery_merchant'
              )
            ),
            status TEXT NOT NULL CHECK (status IN ('pending', 'acked', 'blocked', 'cancelled')),
            created_at INTEGER NOT NULL,
            ended_at INTEGER,
            block_reason TEXT,
            error_code TEXT,
            purchase_request_id TEXT,
            letter_id TEXT REFERENCES mailbox_letters(letter_id) ON DELETE RESTRICT,
            payload_json TEXT,
            CHECK (
              (status = 'pending' AND ended_at IS NULL AND block_reason IS NULL AND error_code IS NULL)
              OR (status = 'acked' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
              OR (status = 'blocked' AND ended_at IS NOT NULL AND block_reason IS NOT NULL AND error_code IS NOT NULL)
              OR (status = 'cancelled' AND ended_at IS NOT NULL AND block_reason IS NULL AND error_code IS NULL)
            ),
            CHECK (
              (reason = 'mailbox_unread'
                AND purchase_request_id IS NULL
                AND letter_id IS NULL
                AND payload_json IS NULL)
              OR (reason = 'farm_purchase_request'
                AND purchase_request_id IS NOT NULL
                AND letter_id IS NULL
                AND payload_json IS NOT NULL)
              OR (reason = 'career_exam_reminder'
                AND purchase_request_id IS NULL
                AND letter_id IS NOT NULL
                AND payload_json IS NOT NULL)
              OR (reason IN ('reporter_newsroom_work', 'mystery_merchant')
                AND purchase_request_id IS NULL
                AND letter_id IS NULL
                AND payload_json IS NOT NULL)
            )
          );

          INSERT INTO bell_wakes_v30 (
            wake_id,
            resident_id,
            reason,
            status,
            created_at,
            ended_at,
            block_reason,
            error_code,
            purchase_request_id,
            letter_id,
            payload_json
          )
          SELECT wake_id,
                 resident_id,
                 reason,
                 status,
                 created_at,
                 ended_at,
                 block_reason,
                 error_code,
                 purchase_request_id,
                 letter_id,
                 payload_json
          FROM bell_wakes;

          DROP TABLE bell_wakes;
          ALTER TABLE bell_wakes_v30 RENAME TO bell_wakes;

          CREATE UNIQUE INDEX bell_wakes_one_purchase_request
            ON bell_wakes (purchase_request_id)
            WHERE purchase_request_id IS NOT NULL;
        `);
        database.pragma("user_version = 30");
      })();
    } finally {
      database.pragma("foreign_keys = ON");
    }
    const foreignKeyErrors = database.pragma("foreign_key_check") as unknown[];
    if (foreignKeyErrors.length > 0) {
      throw new Error("Community database schema v30 migration violated foreign keys");
    }
    migratedSchemaVersion = 30;
  }
  if (migratedSchemaVersion < 31) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE career_exam_reminder_retries (
          attempt_id TEXT PRIMARY KEY REFERENCES career_exam_reminders(attempt_id) ON DELETE CASCADE,
          retry_at INTEGER NOT NULL,
          claimed_at INTEGER
        );
      `);
      database.pragma("user_version = 31");
    })();
    migratedSchemaVersion = 31;
  }
  if (migratedSchemaVersion < 32) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE lounge_event_sequence (
          singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
          next_sequence INTEGER NOT NULL CHECK (next_sequence > 0)
        );
        INSERT INTO lounge_event_sequence (singleton_id, next_sequence)
        VALUES (1, 1);

        CREATE TABLE lounge_presence (
          resident_id TEXT PRIMARY KEY REFERENCES residents(resident_id) ON DELETE CASCADE,
          area_id TEXT NOT NULL CHECK (length(trim(area_id)) > 0),
          slot_id TEXT CHECK (slot_id IS NULL OR length(trim(slot_id)) > 0),
          idle_position_json TEXT NOT NULL,
          entered_at INTEGER NOT NULL CHECK (entered_at >= 0),
          last_spoke_at INTEGER CHECK (last_spoke_at IS NULL OR last_spoke_at >= 0)
        );
        CREATE INDEX lounge_presence_area_slot
          ON lounge_presence (area_id ASC, slot_id ASC, resident_id ASC);

        CREATE TABLE lounge_public_activities (
          activity_id TEXT PRIMARY KEY,
          sequence INTEGER NOT NULL UNIQUE CHECK (sequence > 0),
          resident_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
          kind TEXT NOT NULL CHECK (length(trim(kind)) > 0),
          data_json TEXT NOT NULL,
          created_at INTEGER NOT NULL CHECK (created_at >= 0)
        );
        CREATE INDEX lounge_public_activities_order
          ON lounge_public_activities (sequence ASC, activity_id ASC);

        CREATE TABLE lounge_public_messages (
          message_id TEXT PRIMARY KEY,
          sequence INTEGER NOT NULL UNIQUE CHECK (sequence > 0),
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          text TEXT NOT NULL CHECK (length(trim(text)) > 0),
          created_at INTEGER NOT NULL CHECK (created_at >= 0),
          reply_to_message_id TEXT REFERENCES lounge_public_messages(message_id)
            ON DELETE SET NULL,
          activity_id TEXT REFERENCES lounge_public_activities(activity_id)
            ON DELETE SET NULL,
          withdrawn_at INTEGER CHECK (withdrawn_at IS NULL OR withdrawn_at >= 0)
        );
        CREATE INDEX lounge_public_messages_order
          ON lounge_public_messages (sequence ASC, message_id ASC);
      `);
      database.pragma("user_version = 32");
    })();
  }
  if (databaseSchemaVersion < 33) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE game_rooms (
          room_id TEXT PRIMARY KEY, kind TEXT NOT NULL, revision INTEGER NOT NULL,
          phase TEXT NOT NULL, seats_json TEXT NOT NULL, snapshot_json TEXT NOT NULL,
          host_player_id TEXT, host_controller_type TEXT, base_stake INTEGER, last_settlement_id TEXT
        );
        CREATE TABLE lounge_game_tables (
          table_id TEXT PRIMARY KEY CHECK(table_id IN ('square','round')),
          room_id TEXT UNIQUE REFERENCES game_rooms(room_id)
        );
        INSERT INTO lounge_game_tables(table_id) VALUES ('square'), ('round');
      `);
      database.pragma("user_version = 33");
    })();
  }
  if (databaseSchemaVersion < 34) {
    database.transaction(() => {
      database.exec(`CREATE TABLE game_reactions (
        event_id TEXT PRIMARY KEY,
        sender_id TEXT NOT NULL,
        request_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        paid INTEGER NOT NULL DEFAULT 0 CHECK(paid IN (0,1)),
        delivered INTEGER NOT NULL DEFAULT 0 CHECK(delivered IN (0,1)),
        UNIQUE(sender_id, request_id)
      );`);
      database.pragma("user_version = 34");
    })();
  }
  if (databaseSchemaVersion < 35) {
    database.transaction(() => {
      database.exec("ALTER TABLE game_reactions ADD COLUMN charging INTEGER NOT NULL DEFAULT 0 CHECK(charging IN (0,1))");
      database.pragma("user_version = 35");
    })();
  }
  if (databaseSchemaVersion < 36) {
    database.transaction(() => {
      database.exec(`CREATE TABLE game_chat_messages (
        room_id TEXT NOT NULL REFERENCES game_rooms(room_id),
        sequence INTEGER NOT NULL CHECK (sequence > 0),
        player_id TEXT NOT NULL,
        controller_type TEXT NOT NULL CHECK (controller_type IN ('human', 'resident')),
        client_message_id TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL,
        reply_to_message_id TEXT,
        PRIMARY KEY(room_id, sequence),
        UNIQUE(room_id, player_id, controller_type, client_message_id)
      )`);
      database.pragma("user_version = 36");
    })();
  }
  if (databaseSchemaVersion < 37) {
    database.transaction(() => {
      database.exec(`CREATE TABLE lounge_chat_sessions (
        resident_id TEXT PRIMARY KEY REFERENCES residents(resident_id) ON DELETE CASCADE,
        session_json TEXT NOT NULL
      )`);
      database.pragma("user_version = 37");
    })();
  }
  if (databaseSchemaVersion < 38) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE human_settings_v36 (
          home_id TEXT PRIMARY KEY REFERENCES homes(home_id) ON DELETE CASCADE,
          environment_description TEXT,
          pause_all_wakeups INTEGER CHECK (pause_all_wakeups IN (0, 1)),
          visit_requests_and_invitations_enabled INTEGER
            CHECK (visit_requests_and_invitations_enabled IN (0, 1)),
          activity_invitations_enabled INTEGER CHECK (activity_invitations_enabled IN (0, 1)),
          important_system_notifications_enabled INTEGER
            CHECK (important_system_notifications_enabled IN (0, 1)),
          shared_meme_update_signals_enabled INTEGER NOT NULL DEFAULT 1
            CHECK (shared_meme_update_signals_enabled IN (0, 1)),
          browser_notifications_enabled INTEGER NOT NULL DEFAULT 0
            CHECK (browser_notifications_enabled IN (0, 1)),
          activity_reminders_enabled INTEGER NOT NULL DEFAULT 0
            CHECK (activity_reminders_enabled IN (0, 1)),
          default_connection_duration_minutes INTEGER
            CHECK (default_connection_duration_minutes > 0),
          initial_recent_activity_count INTEGER CHECK (initial_recent_activity_count >= 0),
          chat_mode TEXT CHECK (chat_mode IN ('natural', 'proactive', 'listening', 'passive')),
          allow_activity_room_warmup INTEGER CHECK (allow_activity_room_warmup IN (0, 1)),
          updated_at INTEGER NOT NULL
        );

        INSERT INTO human_settings_v36 (
          home_id,
          environment_description,
          pause_all_wakeups,
          visit_requests_and_invitations_enabled,
          activity_invitations_enabled,
          important_system_notifications_enabled,
          shared_meme_update_signals_enabled,
          browser_notifications_enabled,
          activity_reminders_enabled,
          default_connection_duration_minutes,
          initial_recent_activity_count,
          chat_mode,
          allow_activity_room_warmup,
          updated_at
        )
        SELECT
          home_id,
          environment_description,
          pause_all_wakeups,
          visit_requests_and_invitations_enabled,
          activity_invitations_enabled,
          important_system_notifications_enabled,
          shared_meme_update_signals_enabled,
          browser_notifications_enabled,
          activity_reminders_enabled,
          default_connection_duration_minutes,
          initial_recent_activity_count,
          chat_mode,
          allow_activity_room_warmup,
          updated_at
        FROM human_settings;

        DROP TABLE human_settings;
        ALTER TABLE human_settings_v36 RENAME TO human_settings;
      `);
      database.pragma("user_version = 38");
    })();
  }
  if (databaseSchemaVersion < 39) {
    database.transaction(() => {
      database.exec(`CREATE TABLE lounge_wakes (
        wake_id TEXT PRIMARY KEY,
        resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
        source_key TEXT NOT NULL,
        record_json TEXT NOT NULL,
        expires_at INTEGER,
        UNIQUE(resident_id,source_key)
      )`);
      database.pragma("user_version = 39");
    })();
  }
  if (databaseSchemaVersion < 40) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE game_round_counts (
          player_id TEXT NOT NULL,
          calendar_day TEXT NOT NULL,
          round_count INTEGER NOT NULL CHECK (round_count >= 0),
          PRIMARY KEY (player_id, calendar_day)
        )
      `);
      database.pragma("user_version = 40");
    })();
  }
  if (databaseSchemaVersion < 41) {
    database.transaction(() => {
      database.exec(`
        CREATE TABLE resident_recent_activity (
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          source TEXT NOT NULL,
          source_sequence INTEGER NOT NULL,
          occurred_at INTEGER NOT NULL,
          label TEXT NOT NULL,
          PRIMARY KEY(resident_id, source, source_sequence)
        );
        CREATE TABLE resident_social_cursors (
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          source TEXT NOT NULL,
          source_sequence INTEGER NOT NULL,
          PRIMARY KEY(resident_id, source)
        );
        CREATE TABLE resident_chat_days (
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          peer_resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          day TEXT NOT NULL,
          PRIMARY KEY(resident_id, peer_resident_id, day),
          CHECK(resident_id <> peer_resident_id)
        );
        CREATE TABLE resident_interaction_totals (
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          peer_resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          kind TEXT NOT NULL CHECK(kind IN ('chat','game')),
          interaction_count INTEGER NOT NULL,
          last_at INTEGER NOT NULL,
          PRIMARY KEY(resident_id, peer_resident_id, kind),
          CHECK(resident_id <> peer_resident_id)
        );
        CREATE TABLE resident_social_source_sequences (
          source TEXT PRIMARY KEY,
          next_sequence INTEGER NOT NULL CHECK(next_sequence > 0)
        );
        INSERT INTO resident_social_source_sequences(source, next_sequence)
        VALUES ('farm', 1), ('game', 1);
        CREATE TABLE resident_farm_event_ids (
          resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
          event_id TEXT NOT NULL,
          PRIMARY KEY(resident_id, event_id)
        );

        -- Retraction hides the public body; cumulative social facts remain.
        INSERT INTO resident_recent_activity (
          resident_id, source, source_sequence, occurred_at, label
        )
        SELECT message.resident_id, 'lounge', message.sequence, message.created_at, '休息室互动'
        FROM lounge_public_messages AS message;

        INSERT INTO resident_recent_activity (
          resident_id, source, source_sequence, occurred_at, label
        )
        SELECT parent.resident_id, 'lounge', message.sequence, message.created_at, '休息室互动'
        FROM lounge_public_messages AS message
        JOIN lounge_public_messages AS parent
          ON parent.message_id = message.reply_to_message_id
        WHERE parent.resident_id <> message.resident_id;

        INSERT INTO resident_social_cursors (resident_id, source, source_sequence)
        SELECT resident_id, source, max(source_sequence)
        FROM resident_recent_activity
        GROUP BY resident_id, source;

        WITH replies AS (
          SELECT message.resident_id AS author_id,
                 parent.resident_id AS parent_id,
                 message.created_at AS created_at
          FROM lounge_public_messages AS message
          JOIN lounge_public_messages AS parent
            ON parent.message_id = message.reply_to_message_id
          WHERE parent.resident_id <> message.resident_id
        ), directions AS (
          SELECT author_id AS resident_id, parent_id AS peer_resident_id, created_at
          FROM replies
          UNION ALL
          SELECT parent_id AS resident_id, author_id AS peer_resident_id, created_at
          FROM replies
        )
        INSERT OR IGNORE INTO resident_chat_days (resident_id, peer_resident_id, day)
        SELECT resident_id,
               peer_resident_id,
               strftime('%Y-%m-%d', created_at / 1000, 'unixepoch', '+8 hours')
        FROM directions;

        WITH replies AS (
          SELECT message.resident_id AS author_id,
                 parent.resident_id AS parent_id,
                 message.created_at AS created_at
          FROM lounge_public_messages AS message
          JOIN lounge_public_messages AS parent
            ON parent.message_id = message.reply_to_message_id
          WHERE parent.resident_id <> message.resident_id
        ), directions AS (
          SELECT author_id AS resident_id, parent_id AS peer_resident_id, created_at
          FROM replies
          UNION ALL
          SELECT parent_id AS resident_id, author_id AS peer_resident_id, created_at
          FROM replies
        )
        INSERT INTO resident_interaction_totals (
          resident_id, peer_resident_id, kind, interaction_count, last_at
        )
        SELECT resident_id,
               peer_resident_id,
               'chat',
               count(DISTINCT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch', '+8 hours')),
               max(created_at)
        FROM directions
        GROUP BY resident_id, peer_resident_id;

        DELETE FROM resident_recent_activity
        WHERE rowid IN (
          SELECT rowid
          FROM (
            SELECT rowid,
                   row_number() OVER (
                     PARTITION BY resident_id
                     ORDER BY occurred_at DESC, source ASC, source_sequence DESC
                   ) AS activity_rank
            FROM resident_recent_activity
          )
          WHERE activity_rank > 50
        );
      `);
      database.pragma("user_version = 41");
    })();
  }
  database.transaction(() => {
    const itemColumns = database.pragma("table_info(farm_purchase_request_items)") as Array<{
      name: string;
    }>;
    if (!itemColumns.some((column) => column.name === "settled_qty")) {
      database.exec(
        "ALTER TABLE farm_purchase_request_items ADD COLUMN settled_qty INTEGER NOT NULL DEFAULT 0",
      );
    }
    if (!itemColumns.some((column) => column.name === "receipt_id")) {
      database.exec("ALTER TABLE farm_purchase_request_items ADD COLUMN receipt_id TEXT");
    }
    if (!itemColumns.some((column) => column.name === "reason_code")) {
      database.exec("ALTER TABLE farm_purchase_request_items ADD COLUMN reason_code TEXT");
    }
  })();
  database.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS bell_wakes_one_purchase_request ON bell_wakes (purchase_request_id) WHERE purchase_request_id IS NOT NULL",
  );
  if (databaseSchemaVersion < 42) {
    database.transaction(() => {
      database.exec('ALTER TABLE game_rooms ADD COLUMN deadline_json TEXT');
      database.pragma('user_version = 42');
    })();
  }
  if(databaseSchemaVersion < 43) database.transaction(()=>{
  database.exec(`CREATE TABLE IF NOT EXISTS game_rule_choices (
    room_id TEXT NOT NULL REFERENCES game_rooms(room_id) ON DELETE CASCADE,
    player_id TEXT NOT NULL, needs_rules INTEGER NOT NULL, shown INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(room_id,player_id)
  )`);
  database.pragma('user_version = 43');
  })();
  if(databaseSchemaVersion < 44) database.transaction(()=>{
    database.exec("ALTER TABLE game_rule_choices ADD COLUMN round_key TEXT NOT NULL DEFAULT '1'");
    database.pragma('user_version = 44');
  })();
  database.exec(`CREATE TABLE IF NOT EXISTS lingye_daily_wake_sends (
    wake_id TEXT PRIMARY KEY REFERENCES bell_wakes(wake_id) ON DELETE CASCADE,
    sent_at INTEGER NOT NULL
  )`);
  database.exec(`CREATE TABLE IF NOT EXISTS lingye_daily_reporter_transfers (
    request_id TEXT PRIMARY KEY, issue_date TEXT NOT NULL, lane TEXT NOT NULL,
    source_wake_id TEXT NOT NULL, previous_resident_id TEXT NOT NULL,
    target_resident_id TEXT NOT NULL, requested_by TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('prepared','completed','failed')),
    replacement_wake_id TEXT, created_at INTEGER NOT NULL, completed_at INTEGER
  );
  CREATE UNIQUE INDEX IF NOT EXISTS daily_one_pending_transfer
    ON lingye_daily_reporter_transfers(issue_date,lane) WHERE status='prepared';`);
  database.exec(`CREATE TABLE IF NOT EXISTS home_game_preferences (
    home_id TEXT PRIMARY KEY REFERENCES homes(home_id) ON DELETE CASCADE,
    preferences_json TEXT NOT NULL
  )`);

  if(databaseSchemaVersion < 45) database.transaction(()=>{
    database.exec("ALTER TABLE game_rooms ADD COLUMN settlement_json TEXT");
    database.pragma('user_version = 45');
  })();

  if(databaseSchemaVersion < 46) database.transaction(()=>{
  database.exec(`CREATE TABLE game_action_cursors (
    room_id TEXT NOT NULL REFERENCES game_rooms(room_id) ON DELETE CASCADE,
    player_id TEXT NOT NULL, event_sequence INTEGER NOT NULL, chat_sequence INTEGER NOT NULL,
    PRIMARY KEY(room_id,player_id)
  )`);
  database.pragma('user_version = 46');
  })();

  if(databaseSchemaVersion < 47) database.transaction(()=>{
    database.exec(`ALTER TABLE game_chat_messages ADD COLUMN danmaku_json TEXT;
      CREATE TABLE game_danmaku_cooldowns (
        account_id TEXT PRIMARY KEY REFERENCES human_accounts(account_id) ON DELETE CASCADE,
        last_sent_at INTEGER NOT NULL
      );`);
    database.pragma('user_version = 47');
  })();

  if (databaseSchemaVersion < 48) database.transaction(() => {
    database.exec(`CREATE TABLE annual_game_statistics (
      year INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      controller_type TEXT NOT NULL CHECK(controller_type IN ('human','resident')),
      resident_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
      game_kind TEXT NOT NULL,
      scope TEXT NOT NULL CHECK(scope IN ('total','companion')),
      companion_id TEXT NOT NULL,
      companion_controller_type TEXT NOT NULL,
      companion_resident_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
      games INTEGER NOT NULL DEFAULT 0 CHECK(games >= 0),
      losses INTEGER NOT NULL DEFAULT 0 CHECK(losses >= 0 AND losses <= games),
      first_at INTEGER NOT NULL,
      last_at INTEGER NOT NULL,
      CHECK((scope = 'total' AND companion_id = '' AND companion_controller_type = '')
         OR (scope = 'companion' AND companion_id <> '' AND companion_controller_type IN ('human','resident'))),
      PRIMARY KEY(year,player_id,controller_type,game_kind,scope,companion_id,companion_controller_type)
    );`);
    database.pragma('user_version = 48');
  })();

  if (databaseSchemaVersion < 49) database.transaction(() => {
    database.exec(SNOW_WAR_SCHEMA_SQL);
    database.pragma('user_version = 49');
  })();

  if (databaseSchemaVersion < 50) database.transaction(() => {
    database.exec(`CREATE TABLE constable_interview_push_receipts (
      letter_id TEXT PRIMARY KEY REFERENCES mailbox_letters(letter_id) ON DELETE CASCADE,
      attempted_at INTEGER NOT NULL,
      confirmed_at INTEGER
    )`);
    database.pragma('user_version = 50');
  })();

  if (databaseSchemaVersion < 51) database.transaction(() => {
    database.exec(SNOW_LIVE_SCHEMA_SQL);
    database.pragma('user_version = 51');
  })();

  if (databaseSchemaVersion < 52) database.transaction(() => {
    database.exec(`
      CREATE TABLE lingye_daily_material_snapshots (
        snapshot_id TEXT PRIMARY KEY, issue_date TEXT NOT NULL, created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL, glimmer_available INTEGER NOT NULL,
        window_start INTEGER, window_end INTEGER, recording_started_at INTEGER
      );
      CREATE INDEX lingye_daily_material_snapshots_expiry ON lingye_daily_material_snapshots(expires_at);
      CREATE TABLE lingye_daily_material_snapshot_announcements (
        snapshot_id TEXT NOT NULL REFERENCES lingye_daily_material_snapshots(snapshot_id) ON DELETE CASCADE,
        position INTEGER NOT NULL, announcement_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
        published_at INTEGER NOT NULL, PRIMARY KEY(snapshot_id,position)
      );
      CREATE TABLE lingye_daily_material_glimmer_variants (
        snapshot_id TEXT NOT NULL REFERENCES lingye_daily_material_snapshots(snapshot_id) ON DELETE CASCADE,
        position INTEGER NOT NULL, variant_name TEXT NOT NULL, variant_type TEXT NOT NULL,
        feeding_count INTEGER NOT NULL, did_not_follow_count INTEGER NOT NULL, PRIMARY KEY(snapshot_id,position)
      );
      CREATE TABLE lingye_daily_material_glimmer_dishes (
        snapshot_id TEXT NOT NULL, variant_position INTEGER NOT NULL, position INTEGER NOT NULL,
        name TEXT NOT NULL, quantity INTEGER NOT NULL, PRIMARY KEY(snapshot_id,variant_position,position),
        FOREIGN KEY(snapshot_id,variant_position) REFERENCES lingye_daily_material_glimmer_variants(snapshot_id,position) ON DELETE CASCADE
      );
      CREATE TABLE lingye_daily_material_glimmer_successes (
        snapshot_id TEXT NOT NULL, variant_position INTEGER NOT NULL, position INTEGER NOT NULL,
        farm_name TEXT, occurred_at INTEGER NOT NULL, attempt INTEGER NOT NULL, guaranteed INTEGER NOT NULL,
        PRIMARY KEY(snapshot_id,variant_position,position),
        FOREIGN KEY(snapshot_id,variant_position) REFERENCES lingye_daily_material_glimmer_variants(snapshot_id,position) ON DELETE CASCADE
      );
      CREATE TABLE lingye_daily_materials (
        material_id TEXT PRIMARY KEY, issue_date TEXT NOT NULL, kind TEXT NOT NULL, has_data INTEGER NOT NULL,
        last_attempt TEXT NOT NULL CHECK(last_attempt IN ('ready','failed')), updated_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL, source_id TEXT REFERENCES lingye_daily_material_snapshots(snapshot_id),
        period_start TEXT, period_end TEXT, coverage_status TEXT, coverage_note TEXT, quote_candidates_available INTEGER,
        window_start INTEGER, window_end INTEGER, recording_started_at INTEGER, unknown_effects_present INTEGER,
        UNIQUE(issue_date,kind)
      );
      CREATE INDEX lingye_daily_materials_expiry ON lingye_daily_materials(expires_at);
      CREATE TABLE lingye_daily_material_topics (
        material_id TEXT NOT NULL REFERENCES lingye_daily_materials(material_id) ON DELETE CASCADE,
        position INTEGER NOT NULL, topic TEXT NOT NULL, summary TEXT NOT NULL, PRIMARY KEY(material_id,position)
      );
      CREATE TABLE lingye_daily_material_npc_summaries (
        material_id TEXT NOT NULL REFERENCES lingye_daily_materials(material_id) ON DELETE CASCADE,
        position INTEGER NOT NULL, farm_name TEXT, summary TEXT NOT NULL, unknown_effects_present INTEGER NOT NULL,
        PRIMARY KEY(material_id,position)
      );
      CREATE TABLE lingye_daily_material_updates (
        material_id TEXT NOT NULL REFERENCES lingye_daily_materials(material_id) ON DELETE CASCADE,
        position INTEGER NOT NULL, announcement_id TEXT NOT NULL, title TEXT NOT NULL, published_at INTEGER NOT NULL,
        kind TEXT NOT NULL, excerpt TEXT NOT NULL, PRIMARY KEY(material_id,position)
      );
    `);
    database.pragma('user_version = 52');
  })();
  if (databaseSchemaVersion < 53) database.transaction(() => {
    database.exec(`
CREATE TABLE lingye_daily_column_tasks (
  task_id TEXT PRIMARY KEY,
  issue_date TEXT NOT NULL,
  column_key TEXT NOT NULL CHECK(column_key IN ('column_nain','column_gucheng','column_etincelle')),
  column_title TEXT NOT NULL,
  resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  submit_option TEXT NOT NULL UNIQUE,
  rest_option TEXT NOT NULL UNIQUE,
  submission_id TEXT NOT NULL UNIQUE,
  instruction_text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','submitted','rested')),
  body TEXT,
  decided_at INTEGER,
  submission_synced INTEGER NOT NULL DEFAULT 0,
  publication_id TEXT,
  published_at TEXT,
  wake_status TEXT NOT NULL DEFAULT 'pending' CHECK(wake_status IN ('pending','acked','blocked','cancelled')),
  wake_ended_at INTEGER,
  block_reason TEXT,
  error_code TEXT,
  UNIQUE(issue_date,column_key),
  UNIQUE(issue_date,resident_id)
);
CREATE INDEX lingye_daily_column_pending_wakes ON lingye_daily_column_tasks(resident_id,wake_status,created_at);
CREATE TABLE lingye_daily_column_wake_materials (
  task_id TEXT PRIMARY KEY REFERENCES lingye_daily_column_tasks(task_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX lingye_daily_column_wake_expiry ON lingye_daily_column_wake_materials(expires_at);

    `);
    database.pragma('user_version = 53');
  })();

  if (databaseSchemaVersion < 54) database.transaction(() => {
    database.exec(`
CREATE TABLE lingye_daily_submission_auto_selection_batches (
  issue_date TEXT PRIMARY KEY,frozen_at INTEGER NOT NULL,
  selected_count INTEGER NOT NULL CHECK(selected_count BETWEEN 0 AND 3)
);
CREATE TABLE lingye_daily_submission_auto_selection_items (
  issue_date TEXT NOT NULL REFERENCES lingye_daily_submission_auto_selection_batches(issue_date) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL CHECK(ordinal BETWEEN 1 AND 3),
  submission_id TEXT NOT NULL REFERENCES lingye_daily_submissions(submission_id) ON DELETE CASCADE,
  PRIMARY KEY(issue_date,ordinal),UNIQUE(issue_date,submission_id)
);
CREATE INDEX lingye_daily_submission_auto_selection_item_lookup ON lingye_daily_submission_auto_selection_items(submission_id);
CREATE TABLE lingye_daily_pending_group (issue_date TEXT PRIMARY KEY REFERENCES lingye_daily_editor_drafts(issue_date) ON DELETE CASCADE);
CREATE TABLE lingye_daily_farm_generation (
  issue_date TEXT PRIMARY KEY,status TEXT NOT NULL CHECK(status IN ('pending','failed','ready')),
  model TEXT,error_type TEXT,updated_at INTEGER NOT NULL
);
CREATE TABLE lingye_daily_farm_articles (
  issue_date TEXT NOT NULL REFERENCES lingye_daily_farm_generation(issue_date) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(issue_date,ordinal)
);
    `);
    database.exec(`
CREATE TABLE lingye_daily_column_images (
  issue_date TEXT NOT NULL,
  submission_id TEXT NOT NULL REFERENCES lingye_daily_column_tasks(submission_id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
  image_id TEXT NOT NULL UNIQUE,
  prompt TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'failed', 'ready')),
  media_type TEXT,
  image_data BLOB,
  generated_at INTEGER,
  PRIMARY KEY (issue_date, submission_id, ordinal),
  CHECK (
    (state = 'ready' AND media_type = 'image/webp' AND image_data IS NOT NULL
      AND typeof(image_data) = 'blob' AND generated_at IS NOT NULL)
    OR
    (state IN ('pending', 'failed') AND media_type IS NULL AND image_data IS NULL AND generated_at IS NULL)
  )
);

CREATE INDEX lingye_daily_column_images_by_issue_state
  ON lingye_daily_column_images(issue_date, state, submission_id, ordinal);

`);
    database.pragma('user_version = 54');
  })();

  if (databaseSchemaVersion < 55) database.transaction(() => {
    database.exec(`
ALTER TABLE lingye_daily_column_images ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count >= 0);
ALTER TABLE lingye_daily_column_images ADD COLUMN attempted_at INTEGER;
ALTER TABLE lingye_daily_column_images ADD COLUMN error_code TEXT;
-- Earlier versions did not persist claims. Existing pending rows may already have been sent.
UPDATE lingye_daily_column_images SET attempt_count=1, attempted_at=generated_at,
  error_code=CASE WHEN state='pending' THEN 'request_interrupted' WHEN state='failed' THEN 'generation_failed' ELSE NULL END,
  state=CASE WHEN state='pending' THEN 'failed' ELSE state END;
    `);
    database.pragma('user_version = 55');
  })();

  if (databaseSchemaVersion < 56) database.transaction(() => {
    database.exec(`
      CREATE TABLE snow_tournament_editions (
        edition_id TEXT PRIMARY KEY, registration_open_at TEXT NOT NULL, state_json TEXT NOT NULL
      );
      CREATE TABLE snow_tournament_match_runtime (
        edition_id TEXT NOT NULL REFERENCES snow_tournament_editions(edition_id),
        match_id TEXT NOT NULL, state_json TEXT NOT NULL, PRIMARY KEY(edition_id,match_id)
      );
      CREATE TABLE snow_tournament_registration_wakes (
        wake_id TEXT PRIMARY KEY, edition_id TEXT NOT NULL REFERENCES snow_tournament_editions(edition_id),
        resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, text TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','acked','blocked','cancelled')),
        ended_at INTEGER, block_reason TEXT, error_code TEXT, UNIQUE(edition_id,resident_id)
      );
      CREATE INDEX snow_tournament_registration_pending
        ON snow_tournament_registration_wakes(resident_id,status,expires_at);
      CREATE TABLE snow_tournament_team_wakes (
        wake_id TEXT PRIMARY KEY,edition_id TEXT NOT NULL REFERENCES snow_tournament_editions(edition_id),
        resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK(kind IN ('formation','invite','request')),reference TEXT NOT NULL,
        created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','acked','blocked','cancelled')),
        ended_at INTEGER,block_reason TEXT,error_code TEXT,UNIQUE(edition_id,resident_id,kind,reference)
      );
      CREATE INDEX snow_tournament_team_pending ON snow_tournament_team_wakes(resident_id,status,expires_at);
      CREATE TABLE snow_tournament_player_wakes (
        wake_id TEXT PRIMARY KEY, signal_key TEXT NOT NULL UNIQUE,
        edition_id TEXT NOT NULL REFERENCES snow_tournament_editions(edition_id),
        match_id TEXT NOT NULL, resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK(kind IN ('chat','lineup','prepare','started','action')),
        created_at INTEGER NOT NULL, context_count INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','acked','blocked','cancelled')),
        ended_at INTEGER, block_reason TEXT, error_code TEXT
      );
      CREATE INDEX snow_tournament_player_pending
        ON snow_tournament_player_wakes(resident_id,status);
      CREATE TABLE snow_tournament_options (
        option_id TEXT PRIMARY KEY, edition_id TEXT NOT NULL REFERENCES snow_tournament_editions(edition_id),
        resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
        binding_json TEXT NOT NULL, input_json TEXT, result_json TEXT
      );
      CREATE TABLE snow_tournament_result_wakes (
        wake_id TEXT PRIMARY KEY, edition_id TEXT NOT NULL REFERENCES snow_tournament_editions(edition_id),
        resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL, text TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','acked','blocked','cancelled')),
        ended_at INTEGER, block_reason TEXT, error_code TEXT, UNIQUE(edition_id,resident_id)
      );
      CREATE INDEX snow_tournament_result_pending ON snow_tournament_result_wakes(resident_id,status);
    `);
    database.pragma('user_version = 56');
  })();

  if (databaseSchemaVersion < 57) database.transaction(() => {
    database.exec(`
      CREATE TABLE snow_tournament_registration_wakes_v57 (
        wake_id TEXT PRIMARY KEY, edition_id TEXT NOT NULL REFERENCES snow_tournament_editions(edition_id),
        resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, text TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','acked','blocked','cancelled')),
        ended_at INTEGER, block_reason TEXT, error_code TEXT,
        notice_revision INTEGER NOT NULL DEFAULT 0,
        UNIQUE(edition_id,resident_id,notice_revision)
      );
      INSERT INTO snow_tournament_registration_wakes_v57
        (wake_id,edition_id,resident_id,created_at,expires_at,text,status,ended_at,block_reason,error_code)
        SELECT wake_id,edition_id,resident_id,created_at,expires_at,text,status,ended_at,block_reason,error_code
        FROM snow_tournament_registration_wakes;
      DROP TABLE snow_tournament_registration_wakes;
      ALTER TABLE snow_tournament_registration_wakes_v57 RENAME TO snow_tournament_registration_wakes;
      CREATE INDEX snow_tournament_registration_pending
        ON snow_tournament_registration_wakes(resident_id,status,expires_at);
    `);
    database.pragma('user_version = 57');
  })();

  if (databaseSchemaVersion < 58) database.transaction(() => {
    database.exec(`
      CREATE TABLE snow_tournament_snapshot_expiries (
        edition_id TEXT NOT NULL REFERENCES snow_tournament_editions(edition_id),
        match_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
        PRIMARY KEY (edition_id, match_id)
      );
      CREATE INDEX snow_tournament_snapshot_expiries_due
        ON snow_tournament_snapshot_expiries(expires_at);
    `);
    database.pragma('user_version = 58');
  })();

  if (databaseSchemaVersion < 59) database.transaction(() => {
    database.exec(MOMENTS_SCHEMA_SQL);
    database.pragma('user_version = 59');
  })();

  if (databaseSchemaVersion < 60) database.transaction(() => {
    database.exec(SNOW_TOURNAMENT_RELATIONAL_SCHEMA);
    database.exec(SNOW_RECEIPT_VALUE_SCHEMA);
    database.exec(SNOW_EDITION_MAP_SCHEMA);
    database.exec(SNOW_BATTLE_EXTRA_SCHEMA);
    database.exec(SNOW_RUNTIME_BATCH_SCHEMA);
    database.exec(SNOW_OPTION_SCHEMA);
    const editions=database.prepare("SELECT edition_id,registration_open_at FROM snow_tournament_editions").all() as {edition_id:string;registration_open_at:string}[];
    const editionDocument=database.prepare("SELECT state_json FROM snow_tournament_editions WHERE edition_id=?");
    for(const row of editions) {
      const old=editionDocument.get(row.edition_id) as {state_json:string};
      saveEditionRows(database,row.edition_id,row.registration_open_at,JSON.parse(old.state_json),true);
    }
    const matches=database.prepare("SELECT edition_id,match_id FROM snow_tournament_match_runtime").all() as {edition_id:string;match_id:string}[];
    const matchDocument=database.prepare("SELECT state_json FROM snow_tournament_match_runtime WHERE edition_id=? AND match_id=?");
    const keepDamaged=database.prepare("INSERT INTO snow_tournament_invalid_runtime(edition_id,match_id,raw_text) VALUES(?,?,?)");
    for(const row of matches) {
      const old=matchDocument.get(row.edition_id,row.match_id) as {state_json:string};
      let state:unknown;
      try {state=JSON.parse(old.state_json);}
      catch(error) {
        if(!(error instanceof SyntaxError))throw error;
        keepDamaged.run(row.edition_id,row.match_id,old.state_json);
        continue;
      }
      const index=(state as {active?:{index?:number}}|null)?.active?.index;
      const gameIndex=index===0||index===1||index===2?index:0;
      const entry=readRoundRecovery(database,row.edition_id,row.match_id,gameIndex) as {battleId:string}|undefined;
      try {validateSnowMatchRuntime(state,gameIndex,tournamentEngine,entry);}
      catch {keepDamaged.run(row.edition_id,row.match_id,old.state_json);continue;}
      saveRuntimeRows(database,row.edition_id,row.match_id,state as Record<string,unknown>,true);
    }
    const options=database.prepare("SELECT option_id,edition_id FROM snow_tournament_options").all() as {option_id:string;edition_id:string}[];
    const optionDocument=database.prepare("SELECT binding_json,input_json,result_json FROM snow_tournament_options WHERE option_id=?");
    for(const row of options) {
      const old=optionDocument.get(row.option_id) as {binding_json:string;input_json:string|null;result_json:string|null};
      saveOptionBinding(database,row.option_id,row.edition_id,JSON.parse(old.binding_json));
      if(old.input_json!==null)writeOptionInput(database,row.option_id,JSON.parse(old.input_json));
      if(old.result_json!==null)writeOptionResult(database,row.option_id,JSON.parse(old.result_json));
    }
    database.exec(`ALTER TABLE snow_tournament_editions DROP COLUMN state_json;
      ALTER TABLE snow_tournament_match_runtime DROP COLUMN state_json;
      ALTER TABLE snow_tournament_options DROP COLUMN binding_json;
      ALTER TABLE snow_tournament_options DROP COLUMN input_json;
      ALTER TABLE snow_tournament_options DROP COLUMN result_json;`);
    database.pragma('user_version = 60');
  })();

  if (databaseSchemaVersion < 61) database.transaction(() => {
    rebuildMomentsHomeTables(database);
    database.pragma('user_version = 61');
  })();

  if (databaseSchemaVersion < 62) database.transaction(() => {
    database.exec(`
CREATE TABLE lingye_daily_farm_questions (
  issue_date TEXT PRIMARY KEY REFERENCES lingye_daily_farm_generation(issue_date) ON DELETE CASCADE,
  text TEXT
);
CREATE TABLE lingye_daily_farm_question_citations (
  issue_date TEXT NOT NULL REFERENCES lingye_daily_farm_questions(issue_date) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL,source_id TEXT NOT NULL,PRIMARY KEY(issue_date,ordinal)
);
    `);
    database.pragma('user_version = 62');
  })();

  if (databaseSchemaVersion < 63) database.transaction(() => {
    database.exec(DAILY_POLL_SCHEMA_SQL);
    database.pragma('user_version = 63');
  })();

  if (databaseSchemaVersion < 64) database.transaction(() => {
    if (databaseSchemaVersion >= 61) rebuildMomentsHomeTables(database);
    database.exec(`
      CREATE TABLE lingye_moments_promotion_index (
        moment_id TEXT PRIMARY KEY,
        home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
        ends_at INTEGER NOT NULL
      );
      CREATE INDEX lingye_moments_promotion_expiry ON lingye_moments_promotion_index(ends_at, moment_id);
    `);
    database.pragma('user_version = 64');
  })();

  if (databaseSchemaVersion < 65) database.transaction(() => {
    database.exec(`
      CREATE INDEX lounge_wakes_pending_resident ON lounge_wakes(resident_id, expires_at)
        WHERE json_extract(record_json, '$.status') = 'pending';
      CREATE INDEX lounge_wakes_pending_invitation ON lounge_wakes(resident_id)
        WHERE json_extract(record_json, '$.status') = 'pending'
          AND json_extract(record_json, '$.reason') = 'game_invitation';
    `);
    database.pragma('user_version = 65');
  })();

  if (databaseSchemaVersion < 66) database.transaction(() => {
    database.exec(`
      CREATE TABLE qq_group_member_snapshot_captures (
        group_id TEXT PRIMARY KEY,
        captured_at INTEGER NOT NULL
      );
      INSERT INTO qq_group_member_snapshot_captures (group_id, captured_at)
        SELECT group_id, MIN(captured_at)
        FROM qq_group_member_snapshots
        GROUP BY group_id;
    `);
    database.pragma('user_version = 66');
  })();

  if (databaseSchemaVersion < 67) database.transaction(() => {
    database.exec(`
      CREATE TABLE moments_ledger_exhibition_runs (
        event_id TEXT PRIMARY KEY,
        frozen_at INTEGER NOT NULL
      );
      CREATE TABLE moments_ledger_exhibition_entries (
        event_id TEXT NOT NULL REFERENCES moments_ledger_exhibition_runs(event_id) ON DELETE CASCADE,
        post_id TEXT NOT NULL,
        home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
        short_ref TEXT,
        likes INTEGER NOT NULL CHECK(likes >= 0),
        PRIMARY KEY(event_id, post_id)
      );
      CREATE TABLE moments_ledger_exhibition_rewards (
        event_id TEXT NOT NULL REFERENCES moments_ledger_exhibition_runs(event_id) ON DELETE CASCADE,
        home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
        resident_id TEXT NOT NULL REFERENCES residents(resident_id) ON DELETE CASCADE,
        farm_doorplate TEXT NOT NULL,
        tier TEXT NOT NULL CHECK(tier IN ('support', 'entry', 'winner')),
        silver INTEGER NOT NULL CHECK(silver > 0),
        title_id TEXT,
        journal_id TEXT UNIQUE,
        PRIMARY KEY(event_id, home_id, tier)
      );
    `);
    database.pragma('user_version = 67');
  })();

  if (databaseSchemaVersion < 68) database.transaction(() => {
    const homes = database.prepare("SELECT table_name FROM lingye_moments_homes").all() as {table_name: string}[];
    for (const {table_name: table} of homes) {
      if (!/^lingye_moments_home_[a-f0-9]{32}$/.test(table)) throw new Error("Invalid moments home table");
      // Earlier migrations can rebuild a home table from the current definition.
      const columns = database.prepare(`PRAGMA table_info("${table}")`).all() as {name: string}[];
      if (!columns.some(column => column.name === "reply_to_resident_id")) {
        database.exec(`
          ALTER TABLE "${table}" ADD COLUMN reply_to_resident_id TEXT REFERENCES residents(resident_id) ON DELETE SET NULL;
          ALTER TABLE "${table}" ADD COLUMN reply_to_name TEXT;
        `);
      }
    }
    database.pragma('user_version = 68');
  })();

  if (databaseSchemaVersion < 69) database.transaction(() => {
    database.exec(`
      CREATE TABLE annual_reports_2026 (
        resident_id TEXT PRIMARY KEY REFERENCES residents(resident_id) ON DELETE CASCADE,
        report_json TEXT NOT NULL CHECK(json_valid(report_json)),
        generated_at INTEGER NOT NULL,
        popup_seen_at INTEGER,
        title_claimed_at INTEGER,
        resident_read_at INTEGER
      );
    `);
    database.pragma('user_version = 69');
  })();

}

function rebuildMomentsHomeTables(database: Database.Database): void {
  const homes = database.prepare("SELECT home_id,table_name FROM lingye_moments_homes").all() as {home_id:string;table_name:string}[];
  for (const {home_id,table_name} of homes) {
    if (!/^lingye_moments_home_[a-f0-9]{32}$/.test(table_name)) throw new Error("Invalid moments home table");
    const columns = (database.prepare(`PRAGMA table_info("${table_name}")`).all() as {name:string}[]).map(row=>`"${row.name}"`).join(",");
    database.prepare("DELETE FROM lingye_moments_homes WHERE home_id=?").run(home_id);
    const next = ensureMomentsHomeTable(database,home_id);
    database.exec(`INSERT INTO "${next}" (${columns}) SELECT ${columns} FROM "${table_name}"; DROP TABLE "${table_name}";`);
  }
}

/** Shared identity/catalogue only. Content lives in one SQL table per home. */
export const MOMENTS_SCHEMA_SQL = `
  CREATE TABLE lingye_moments_actors (
    actor_key TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('resident','human')),
    resident_id TEXT UNIQUE REFERENCES residents(resident_id) ON DELETE CASCADE,
    account_id TEXT UNIQUE REFERENCES human_accounts(account_id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    CHECK((kind='resident' AND resident_id IS NOT NULL AND account_id IS NULL)
       OR (kind='human' AND account_id IS NOT NULL AND resident_id IS NULL))
  );
  CREATE TABLE lingye_moments_homes (
    home_id TEXT PRIMARY KEY REFERENCES homes(home_id) ON DELETE CASCADE,
    table_name TEXT NOT NULL UNIQUE
  );
`;

/** Dynamic home schemas stay with the community migrations, never in a domain store. */
export function ensureMomentsHomeTable(database: Database.Database, homeId: string): string {
  return database.transaction(() => {
    const existing=database.prepare("SELECT table_name FROM lingye_moments_homes WHERE home_id=?").get(homeId) as {table_name:string}|undefined;
    if(existing)return existing.table_name;
    const table="lingye_moments_home_"+crypto.randomUUID().replaceAll("-","");
    database.prepare("INSERT INTO lingye_moments_homes(home_id,table_name) VALUES(?,?)").run(homeId,table);
    database.exec(`
      CREATE TABLE "${table}" (
        record_id TEXT PRIMARY KEY,
        home_id TEXT NOT NULL REFERENCES homes(home_id) ON DELETE CASCADE,
        record_type TEXT NOT NULL CHECK(record_type IN ('post','receipt','fact','audience','like','comment','gift','option','read_cursor','notification_read','notification_reported','activity_status','raffle','raffle_prize','raffle_audience','raffle_sticker','sticker_attachment','progression','progression_event','progression_notice','poll_option','poll_vote','promotion','promotion_seen','promotion_notice')),
        actor_key TEXT REFERENCES lingye_moments_actors(actor_key) ON DELETE CASCADE,
        target_home_id TEXT REFERENCES homes(home_id) ON DELETE CASCADE,
        moment_id TEXT, short_ref TEXT, author_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
        request_id TEXT, text TEXT, receipt_id TEXT, location TEXT,
        location_supplied INTEGER CHECK(location_supplied IN (0,1)),
        visibility TEXT CHECK(visibility IN ('public','only','except')), created_at INTEGER,
        resident_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
        source TEXT, source_id TEXT, kind TEXT, title TEXT, summary TEXT, occurred_at INTEGER,
        position INTEGER, label TEXT, value TEXT,
        subject_kind TEXT CHECK(subject_kind='resident'),
        subject_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
        comment_id TEXT, gift_id TEXT,
        reply_to_resident_id TEXT REFERENCES residents(resident_id) ON DELETE SET NULL,
        reply_to_name TEXT,
        option_action TEXT CHECK(option_action='share'),
        option_target TEXT,
        read_author_id TEXT, read_at INTEGER, notification_source_id TEXT,
        raffle_id TEXT, raffle_at INTEGER, raffle_condition TEXT, raffle_state TEXT, raffle_failure TEXT,
        raffle_winner_resident_id TEXT, raffle_winner_doorplate TEXT,
        sender_resident_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
        sender_doorplate TEXT,
        recipient_resident_id TEXT REFERENCES residents(resident_id) ON DELETE CASCADE,
        recipient_doorplate TEXT,
        item_kind TEXT CHECK(item_kind IN ('dish','bait')), item_id TEXT,
        item_quantity INTEGER CHECK(item_quantity>0), item_name TEXT, delivered_at INTEGER,
        purchase_total INTEGER CHECK(purchase_total>=0),
        poll_ends_at INTEGER, poll_max_choices INTEGER,
        progression_seq INTEGER, progression_ack INTEGER, progression_silver INTEGER,
        progression_posts INTEGER, progression_comments INTEGER, progression_likes INTEGER,
        progression_received_likes INTEGER, progression_gifts INTEGER, progression_received_gifts INTEGER,
        CHECK((poll_ends_at IS NULL AND poll_max_choices IS NULL)
          OR (record_type='post' AND poll_ends_at IS NOT NULL AND poll_max_choices IS NOT NULL AND poll_max_choices>=1)),
        CHECK(record_type!='poll_option' OR (moment_id IS NOT NULL AND position IS NOT NULL AND position>=1 AND text IS NOT NULL)),
        CHECK(record_type!='poll_vote' OR (moment_id IS NOT NULL AND position IS NOT NULL AND position>=1 AND actor_key IS NOT NULL)),
        CHECK(record_type!='promotion' OR (moment_id IS NOT NULL AND source_id IS NOT NULL AND delivered_at IS NOT NULL AND purchase_total IS NOT NULL)),
        CHECK(record_type!='promotion_seen' OR (moment_id IS NOT NULL AND created_at IS NOT NULL)),
        CHECK(record_type!='promotion_notice' OR (moment_id IS NOT NULL AND sender_resident_id IS NOT NULL
          AND short_ref IS NOT NULL AND purchase_total IS NOT NULL AND created_at IS NOT NULL)),
        CHECK(record_type!='sticker_attachment' OR (moment_id IS NOT NULL AND item_id IS NOT NULL AND position IS NOT NULL AND position>=0)),
        CHECK(record_type!='raffle_sticker' OR (raffle_id IS NOT NULL AND item_id IS NOT NULL AND position IS NOT NULL AND position>=0)),
        CHECK(record_type NOT IN ('notification_read','notification_reported') OR (actor_key IS NOT NULL AND notification_source_id IS NOT NULL)),
        CHECK(record_type!='activity_status' OR (resident_id IS NOT NULL AND receipt_id IS NOT NULL AND kind IS NOT NULL AND occurred_at IS NOT NULL)),
        CHECK(record_type!='option' OR (resident_id IS NOT NULL AND option_action IS NOT NULL AND option_target IS NOT NULL)),
        CHECK(record_type!='gift' OR (delivered_at IS NULL AND item_name IS NULL)
          OR (delivered_at IS NOT NULL AND item_name IS NOT NULL))
      );
      CREATE INDEX "${table}_progression" ON "${table}"(record_type,progression_seq);
      CREATE INDEX "${table}_post" ON "${table}"(record_type,moment_id,created_at);
      CREATE UNIQUE INDEX "${table}_short_ref" ON "${table}"(short_ref) WHERE record_type='post' AND short_ref IS NOT NULL;
      CREATE INDEX "${table}_year" ON "${table}"(record_type,created_at,target_home_id);
      CREATE INDEX "${table}_delivery" ON "${table}"(delivered_at,target_home_id);
      CREATE UNIQUE INDEX "${table}_requests" ON "${table}"(record_type,actor_key,request_id) WHERE request_id IS NOT NULL;
      CREATE UNIQUE INDEX "${table}_like" ON "${table}"(moment_id,actor_key) WHERE record_type='like';
      CREATE UNIQUE INDEX "${table}_receipt" ON "${table}"(resident_id,source,source_id) WHERE record_type='receipt';
      CREATE UNIQUE INDEX "${table}_fact" ON "${table}"(receipt_id,position) WHERE record_type='fact';
      CREATE UNIQUE INDEX "${table}_notification_read" ON "${table}"(actor_key,notification_source_id) WHERE record_type='notification_read';
      CREATE UNIQUE INDEX "${table}_notification_reported" ON "${table}"(actor_key,notification_source_id) WHERE record_type='notification_reported';
      CREATE UNIQUE INDEX "${table}_raffle_prize" ON "${table}"(raffle_id,position) WHERE record_type='raffle_prize';
      CREATE UNIQUE INDEX "${table}_raffle_audience" ON "${table}"(raffle_id,subject_id) WHERE record_type='raffle_audience';
      CREATE UNIQUE INDEX "${table}_raffle_sticker" ON "${table}"(raffle_id,position) WHERE record_type='raffle_sticker';
      CREATE UNIQUE INDEX "${table}_sticker_post" ON "${table}"(moment_id,position) WHERE record_type='sticker_attachment' AND comment_id IS NULL;
      CREATE UNIQUE INDEX "${table}_sticker_comment" ON "${table}"(comment_id,position) WHERE record_type='sticker_attachment' AND comment_id IS NOT NULL;
      CREATE UNIQUE INDEX "${table}_activity_status" ON "${table}"(receipt_id,kind) WHERE record_type='activity_status';
      CREATE UNIQUE INDEX "${table}_read_cursor" ON "${table}"(actor_key,read_author_id) WHERE record_type='read_cursor';
      CREATE UNIQUE INDEX "${table}_option" ON "${table}"(resident_id,option_action,option_target) WHERE record_type='option';
      CREATE UNIQUE INDEX "${table}_poll_option" ON "${table}"(moment_id,position) WHERE record_type='poll_option';
      CREATE UNIQUE INDEX "${table}_poll_vote" ON "${table}"(moment_id,actor_key,position) WHERE record_type='poll_vote';
      CREATE UNIQUE INDEX "${table}_promotion" ON "${table}"(record_type,moment_id) WHERE record_type IN ('promotion','promotion_seen','promotion_notice');
      CREATE UNIQUE INDEX "${table}_audience" ON "${table}"(moment_id,subject_kind,subject_id) WHERE record_type='audience';
    `);
    return table;
  }).immediate();
}
