import {
  applicationStatusSchema,
  menuImportStatusSchema,
  orderStatusSchema,
  slotSchema,
  userRoleSchema,
} from "../../../contract";

// 外鍵順序：被指到的表在前。seed 照這個順序寫入，clearAllData 一次清空整組
export const tableNames = [
  "users",
  "locations",
  "slots",
  "vendors",
  "applications",
  "events",
  "menu_items",
  "menu_imports",
  "wish_categories",
  "wishes",
  "orders",
  "order_items",
  "reviews",
] as const;

// 身分驗證的兩張表不在範例資料裡，所以不放進 tableNames；clearAllData 要連它們一起清
export const authTableNames = ["user_credentials", "sessions"] as const;
export const dishProposalTableNames = ["dish_proposals", "dish_proposal_supports"] as const;

// 狀態值只在 contract/enums.ts 定義：CHECK 從 .options 產生
function inList(options: readonly string[]): string {
  return options.map((value) => `'${value}'`).join(", ");
}

// HH:MM，與 contract/entities.ts 的 timeOfDay 同一個格式
const timeOfDayPattern = "^([01][0-9]|2[0-3]):[0-5][0-9]$";

const rejected = applicationStatusSchema.enum.rejected;
const collected = orderStatusSchema.enum.collected;
const reserved = orderStatusSchema.enum.reserved;

export const schemaSql = `
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN (${inList(userRoleSchema.options)})),
  name text NOT NULL CHECK (char_length(name) > 0)
);

CREATE TABLE IF NOT EXISTS locations (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) > 0)
);

CREATE TABLE IF NOT EXISTS slots (
  id text PRIMARY KEY CHECK (id IN (${inList(slotSchema.options)})),
  start_time text NOT NULL CHECK (start_time ~ '${timeOfDayPattern}'),
  end_time text NOT NULL CHECK (end_time ~ '${timeOfDayPattern}')
);

CREATE TABLE IF NOT EXISTS vendors (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES users (id),
  name text NOT NULL CHECK (char_length(name) > 0)
);

CREATE TABLE IF NOT EXISTS applications (
  id text PRIMARY KEY,
  vendor_id text NOT NULL REFERENCES vendors (id),
  location_id text NOT NULL REFERENCES locations (id),
  service_date date NOT NULL,
  slot text NOT NULL REFERENCES slots (id),
  status text NOT NULL CHECK (status IN (${inList(applicationStatusSchema.options)})),
  reject_reason text,
  CHECK (
    (status = '${rejected}' AND reject_reason IS NOT NULL AND char_length(reject_reason) > 0)
    OR (status <> '${rejected}' AND reject_reason IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS events (
  id text PRIMARY KEY,
  application_id text NOT NULL UNIQUE REFERENCES applications (id),
  vendor_id text NOT NULL REFERENCES vendors (id),
  location_id text NOT NULL REFERENCES locations (id),
  service_date date NOT NULL,
  slot text NOT NULL REFERENCES slots (id),
  UNIQUE (location_id, service_date, slot)
);

CREATE TABLE IF NOT EXISTS menu_items (
  id text PRIMARY KEY,
  vendor_id text NOT NULL REFERENCES vendors (id),
  name text NOT NULL CHECK (char_length(name) > 0),
  unit_price integer NOT NULL CHECK (unit_price > 0),
  description text,
  photo_url text
);

-- 舊的本機資料庫建立時還沒有這兩欄：每次啟動補上，已存在就略過
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS photo_url text;

CREATE TABLE IF NOT EXISTS menu_imports (
  id text PRIMARY KEY,
  vendor_id text NOT NULL REFERENCES vendors (id),
  status text NOT NULL CHECK (status IN (${inList(menuImportStatusSchema.options)})),
  draft_items jsonb NOT NULL,
  published_item_ids jsonb NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS wish_categories (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) > 0)
);

CREATE TABLE IF NOT EXISTS wishes (
  id text PRIMARY KEY,
  category_id text NOT NULL REFERENCES wish_categories (id),
  student_id text NOT NULL REFERENCES users (id),
  created_at timestamptz NOT NULL,
  UNIQUE (student_id, category_id)
);

CREATE TABLE IF NOT EXISTS dish_proposals (
  id text PRIMARY KEY,
  category_id text NOT NULL REFERENCES wish_categories (id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 32),
  name_key text NOT NULL UNIQUE,
  budget text NOT NULL,
  meal text NOT NULL,
  note text NOT NULL CHECK (char_length(note) <= 120),
  photo_type text CHECK (photo_type IS NULL OR photo_type IN ('image/jpeg', 'image/png', 'image/webp')),
  photo_data text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((photo_type IS NULL) = (photo_data IS NULL))
);

CREATE TABLE IF NOT EXISTS dish_proposal_supports (
  proposal_id text NOT NULL REFERENCES dish_proposals (id) ON DELETE CASCADE,
  student_id text NOT NULL REFERENCES users (id),
  PRIMARY KEY (proposal_id, student_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  event_id text NOT NULL REFERENCES events (id),
  student_id text NOT NULL REFERENCES users (id),
  status text NOT NULL CHECK (status IN (${inList(orderStatusSchema.options)})),
  collected_at timestamptz,
  total_amount integer NOT NULL CHECK (total_amount > 0),
  created_at timestamptz NOT NULL,
  CHECK (
    (status = '${collected}' AND collected_at IS NOT NULL)
    OR (status = '${reserved}' AND collected_at IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS order_items (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES orders (id),
  menu_item_id text NOT NULL REFERENCES menu_items (id),
  item_name text NOT NULL CHECK (char_length(item_name) > 0),
  unit_price integer NOT NULL CHECK (unit_price > 0),
  quantity integer NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS reviews (
  id text PRIMARY KEY,
  order_id text NOT NULL UNIQUE REFERENCES orders (id),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(comment) <= 300),
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS user_credentials (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_hash text NOT NULL CHECK (char_length(password_hash) > 0)
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions (expires_at);

-- 校方邀請來自 data/demo-invitations.json，這裡只記錄廠商的回覆；每筆邀請只回覆一次
CREATE TABLE IF NOT EXISTS invitation_responses (
  invitation_id text PRIMARY KEY,
  vendor_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('accepted', 'declined')),
  reason text CHECK (reason IS NULL OR char_length(reason) BETWEEN 1 AND 200),
  responded_at timestamptz NOT NULL
);
`;
