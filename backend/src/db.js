const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const dbPath = path.join(dbDir, 'toolvault.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const initSQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  community TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'resident',
  overdue_count INTEGER NOT NULL DEFAULT 0,
  frozen_until TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tools (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('电动','手动','测量')),
  description TEXT,
  status TEXT NOT NULL DEFAULT '可用' CHECK(status IN ('可用','借出','维修中')),
  community TEXT NOT NULL,
  owner_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS borrow_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_id INTEGER NOT NULL,
  borrower_id INTEGER NOT NULL,
  approver_id INTEGER,
  status TEXT NOT NULL DEFAULT '待审批' CHECK(status IN ('待审批','已批准','已拒绝','使用中','已归还','已超期')),
  purpose TEXT,
  expected_return_at TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  approved_at TEXT,
  borrowed_at TEXT,
  returned_at TEXT,
  overdue_notified INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (tool_id) REFERENCES tools(id),
  FOREIGN KEY (borrower_id) REFERENCES users(id),
  FOREIGN KEY (approver_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('站内信','短信')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_tools_status ON tools(status);
CREATE INDEX IF NOT EXISTS idx_tools_category ON tools(category);
CREATE INDEX IF NOT EXISTS idx_tools_community ON tools(community);
CREATE INDEX IF NOT EXISTS idx_records_status ON borrow_records(status);
CREATE INDEX IF NOT EXISTS idx_records_tool ON borrow_records(tool_id);
CREATE INDEX IF NOT EXISTS idx_records_borrower ON borrow_records(borrower_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
`;

db.exec(initSQL);

module.exports = db;
