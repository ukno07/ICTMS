import { initialState } from "./seed.mjs";
import { Problem } from "./common.mjs";
// Each action commits the entire tournament change with an optimistic revision check.
// The small prototype uses the same transaction boundary for brackets, entries and email.
export function repository(adapter, password) {
  async function read() {
    let row = await adapter.get();
    if (!row) {
      await adapter.init(JSON.stringify(await initialState(password)));
      row = await adapter.get();
    }
    return { revision: row.revision, state: JSON.parse(row.payload) };
  }
  async function update(fn) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const { revision, state } = await read();
      const result = await fn(state);
      if (await adapter.save(revision, JSON.stringify(state))) return result;
    }
    throw new Problem("The tournament desk is busy. Please retry.", 409);
  }
  return { read, update };
}
export const tableSQL =
  "CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL)";
export function d1Adapter(db) {
  return {
    get: () =>
      db.prepare("SELECT revision,payload FROM workspace WHERE id=1").first(),
    init: (data) =>
      db
        .prepare(
          "INSERT OR IGNORE INTO workspace(id,revision,payload) VALUES(1,0,?)",
        )
        .bind(data)
        .run(),
    save: async (rev, data) =>
      (
        await db
          .prepare(
            "UPDATE workspace SET revision=revision+1,payload=? WHERE id=1 AND revision=?",
          )
          .bind(data, rev)
          .run()
      ).meta.changes === 1,
  };
}
