import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { AVATAR_DIR, DATA_DIR, DB_PATH, UPLOAD_DIR } from './config.js';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(AVATAR_DIR, { recursive: true });

const gitkeepPath = `${AVATAR_DIR}/.gitkeep`;

if (!fs.existsSync(gitkeepPath)) {
  fs.writeFileSync(gitkeepPath, '');
}

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unique_family_id TEXT NOT NULL UNIQUE,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    birth_year INTEGER,
    avatar_url TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS family_nodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_by_user_id INTEGER,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birth_year INTEGER,
    avatar_url TEXT,
    notes TEXT DEFAULT '',
    linked_user_id INTEGER UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (linked_user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS connections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_node_id INTEGER NOT NULL,
    child_node_id INTEGER NOT NULL,
    relation_type TEXT NOT NULL,
    confirmed INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parent_node_id) REFERENCES family_nodes(id) ON DELETE CASCADE,
    FOREIGN KEY (child_node_id) REFERENCES family_nodes(id) ON DELETE CASCADE,
    UNIQUE (parent_node_id, child_node_id, relation_type)
  );

  CREATE TABLE IF NOT EXISTS invitations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_user_id INTEGER NOT NULL,
    to_unique_id TEXT NOT NULL,
    node_id INTEGER NOT NULL,
    relation_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at TEXT,
    FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (node_id) REFERENCES family_nodes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id INTEGER NOT NULL,
    author_user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (node_id) REFERENCES family_nodes(id) ON DELETE CASCADE,
    FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    node_id INTEGER,
    actor_user_id INTEGER,
    entity_type TEXT NOT NULL DEFAULT 'node',
    action_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    before_state TEXT,
    after_state TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (node_id) REFERENCES family_nodes(id) ON DELETE SET NULL,
    FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_family_nodes_linked_user
    ON family_nodes(linked_user_id);
  CREATE INDEX IF NOT EXISTS idx_connections_parent
    ON connections(parent_node_id);
  CREATE INDEX IF NOT EXISTS idx_connections_child
    ON connections(child_node_id);
  CREATE INDEX IF NOT EXISTS idx_invitations_target
    ON invitations(to_unique_id, status);
  CREATE INDEX IF NOT EXISTS idx_comments_node
    ON comments(node_id);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_node
    ON audit_logs(node_id);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_created
    ON audit_logs(created_at DESC);
`);

export function runInTransaction(callback) {
  db.exec('BEGIN');

  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function getNextFamilyId() {
  const row = db
    .prepare('SELECT IFNULL(MAX(id), 0) + 1 AS next_id FROM users')
    .get();
  const numericId = Number(row.next_id);
  const blockSize = 999999;
  const prefixIndex = Math.floor((numericId - 1) / blockSize);
  const serial = ((numericId - 1) % blockSize) + 1;

  return `${toAlphaPrefix(prefixIndex)}${String(serial).padStart(6, '0')}`;
}

function toAlphaPrefix(index) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  let value = index + alphabet.length + 1;
  let result = '';

  while (value > 0) {
    value -= 1;
    result = alphabet[value % alphabet.length] + result;
    value = Math.floor(value / alphabet.length);
  }

  return result;
}

export function serializeUser(user) {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    unique_family_id: user.unique_family_id,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    birth_year: user.birth_year,
    avatar_url: user.avatar_url,
    created_at: user.created_at
  };
}

export function getUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function getUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
}

export function getUserByUniqueFamilyId(uniqueFamilyId) {
  return db
    .prepare('SELECT * FROM users WHERE unique_family_id = ?')
    .get(uniqueFamilyId);
}

export function getSelfNodeForUser(userId) {
  return db
    .prepare('SELECT * FROM family_nodes WHERE linked_user_id = ?')
    .get(userId);
}

function safeJsonParse(value) {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function createArchiveEntry({
  nodeId = null,
  actorUserId = null,
  entityType = 'node',
  actionType,
  summary,
  beforeState = null,
  afterState = null
}) {
  db.prepare(
    `
      INSERT INTO audit_logs (
        node_id,
        actor_user_id,
        entity_type,
        action_type,
        summary,
        before_state,
        after_state
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `
  ).run(
    nodeId,
    actorUserId,
    entityType,
    actionType,
    summary,
    beforeState ? JSON.stringify(beforeState) : null,
    afterState ? JSON.stringify(afterState) : null
  );
}

export function listArchiveEntriesForNodeIds(nodeIds, limit = 100) {
  if (!nodeIds.length) {
    return [];
  }

  const placeholders = nodeIds.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `
        SELECT
          audit_logs.*,
          users.first_name AS actor_first_name,
          users.last_name AS actor_last_name
        FROM audit_logs
        LEFT JOIN users ON users.id = audit_logs.actor_user_id
        WHERE audit_logs.node_id IN (${placeholders})
        ORDER BY audit_logs.created_at DESC, audit_logs.id DESC
        LIMIT ?
      `
    )
    .all(...nodeIds, limit);

  return rows.map((row) => ({
    ...row,
    before_state: safeJsonParse(row.before_state),
    after_state: safeJsonParse(row.after_state)
  }));
}
