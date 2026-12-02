import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dataDir } from "../paths";

/** Separate persistent database shared by all website processes and browsers. */
export class CanvasModelFavoritesStore {
  private readonly db: DatabaseSync;

  constructor(file: string) {
    mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec("PRAGMA busy_timeout = 5000; CREATE TABLE IF NOT EXISTS favorites (model_key TEXT PRIMARY KEY, marked INTEGER NOT NULL CHECK(marked IN (0, 1)))");
  }

  list(): string[] {
    return (this.db.prepare("SELECT model_key FROM favorites WHERE marked = 1 ORDER BY rowid").all() as Array<{ model_key: string }>).map(row => row.model_key);
  }

  set(key: string, marked: boolean): string[] {
    this.db.prepare("INSERT INTO favorites(model_key, marked) VALUES (?, ?) ON CONFLICT(model_key) DO UPDATE SET marked = excluded.marked").run(key, marked ? 1 : 0);
    return this.list();
  }

  migrate(keys: string[]): string[] {
    const insert = this.db.prepare("INSERT OR IGNORE INTO favorites(model_key, marked) VALUES (?, 1)");
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const key of keys) insert.run(key);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
    return this.list();
  }

  close() { this.db.close(); }
}

let store: CanvasModelFavoritesStore | undefined;
export function getCanvasModelFavoritesStore() {
  return store ??= new CanvasModelFavoritesStore(path.join(dataDir, "canvas-model-favorites.sqlite"));
}
