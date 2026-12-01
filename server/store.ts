// Document storage that keeps the reference's paths: courses/{cid}, courses/{cid}/modules/{mid}, drafts/{key},
// settings/profile. A document path has an even number of segments; a collection path has an odd number.
// Every row belongs to one learner, so learners never see each other's documents.

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

// Same characters the reference allows in draft keys (draftPath), so every path it writes is accepted.
const SEGMENT = /^[A-Za-z0-9_\-.~:@+]{1,200}$/;

export class PathError extends Error {
  code = "invalid_argument";
}

function segments(path: unknown): string[] {
  if (typeof path !== "string" || !path) throw new PathError("Missing path");
  const parts = path.split("/");
  if (parts.length > 8 || !parts.every(p => SEGMENT.test(p))) throw new PathError("Bad path");
  return parts;
}

export function splitDocPath(path: unknown): { collection: string; id: string } {
  const parts = segments(path);
  if (parts.length % 2 !== 0) throw new PathError("Not a document path");
  return { collection: parts.slice(0, -1).join("/"), id: parts[parts.length - 1] };
}

export function checkCollectionPath(path: unknown): string {
  const parts = segments(path);
  if (parts.length % 2 !== 1) throw new PathError("Not a collection path");
  return parts.join("/");
}

export interface StoredDoc {
  id: string;
  data: unknown;
}

export class Store {
  private db: DatabaseSync;

  constructor(file: string) {
    if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS docs (
        learner TEXT NOT NULL,
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (learner, collection, id)
      );
    `);
  }

  get(learner: string, path: string): StoredDoc | null {
    const { collection, id } = splitDocPath(path);
    const row = this.db.prepare("SELECT data FROM docs WHERE learner = ? AND collection = ? AND id = ?").get(learner, collection, id) as { data: string } | undefined;
    return row ? { id, data: JSON.parse(row.data) } : null;
  }

  set(learner: string, path: string, data: unknown): void {
    const { collection, id } = splitDocPath(path);
    if (data === undefined) throw new PathError("Missing data");
    this.db.prepare(
      "INSERT INTO docs (learner, collection, id, data, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (learner, collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at"
    ).run(learner, collection, id, JSON.stringify(data), new Date().toISOString());
  }

  delete(learner: string, path: string): void {
    const { collection, id } = splitDocPath(path);
    this.db.prepare("DELETE FROM docs WHERE learner = ? AND collection = ? AND id = ?").run(learner, collection, id);
  }

  list(learner: string, path: string): StoredDoc[] {
    const collection = checkCollectionPath(path);
    const rows = this.db.prepare("SELECT id, data FROM docs WHERE learner = ? AND collection = ? ORDER BY id").all(learner, collection) as { id: string; data: string }[];
    return rows.map(r => ({ id: r.id, data: JSON.parse(r.data) }));
  }

  close(): void {
    this.db.close();
  }
}
