import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { dataDir } from './config.js'
fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 })
const filename = path.join(dataDir, 'solandi.db')
const prior = fs.existsSync(filename)
export const db = new DatabaseSync(filename)
if (!prior) fs.chmodSync(filename, 0o600)
db.exec(`
PRAGMA busy_timeout=5000;
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS visitors(
 id TEXT PRIMARY KEY,
 gate TEXT NOT NULL,
 created INTEGER NOT NULL,
 seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions_v2(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES visitors(id), version INTEGER NOT NULL DEFAULT 1,
 draw TEXT NOT NULL, problem INTEGER NOT NULL, content TEXT NOT NULL, expected TEXT,
 handle TEXT NOT NULL, name TEXT NOT NULL, sharing INTEGER NOT NULL, notifications INTEGER NOT NULL,
 started INTEGER NOT NULL, ended INTEGER, duration INTEGER NOT NULL, deadline INTEGER, remaining INTEGER NOT NULL,
 reveals TEXT NOT NULL DEFAULT '[]', notes TEXT NOT NULL DEFAULT '', bookmark INTEGER NOT NULL DEFAULT 0,
 result TEXT CHECK(result IN ('partial','solved','failed')), verdict TEXT, points INTEGER NOT NULL DEFAULT 0,
 notified INTEGER NOT NULL DEFAULT 0,
 UNIQUE(owner,draw)
);
CREATE UNIQUE INDEX IF NOT EXISTS single_active ON sessions_v2(owner) WHERE ended IS NULL;
CREATE INDEX IF NOT EXISTS private_recent ON sessions_v2(owner,started DESC);
CREATE INDEX IF NOT EXISTS problem_history ON sessions_v2(owner,problem,ended DESC,id DESC) WHERE ended IS NOT NULL;
CREATE INDEX IF NOT EXISTS weekly_board ON sessions_v2(sharing,ended);
CREATE TABLE IF NOT EXISTS study_inputs(
 day TEXT PRIMARY KEY, content TEXT NOT NULL, expected TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS daily_per_owner ON sessions_v2(owner,json_extract(content,'$.studyDay'))
 WHERE json_extract(content,'$.studyDay') IS NOT NULL;
CREATE TABLE IF NOT EXISTS candidates(
 owner TEXT PRIMARY KEY REFERENCES visitors(id), token TEXT NOT NULL, content TEXT NOT NULL,
 expected TEXT, created INTEGER NOT NULL, total INTEGER NOT NULL, repeated INTEGER NOT NULL
);
`)
// v1 records have no ownership proof. Never expose them by guessing a BOJ handle.
export function atomic<T>(fn: () => T): T {
  return transaction('BEGIN IMMEDIATE', fn)
}

export function readSnapshot<T>(fn: () => T): T {
  return transaction('BEGIN', fn)
}

function transaction<T>(begin: 'BEGIN' | 'BEGIN IMMEDIATE', fn: () => T): T {
  db.exec(begin)
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
