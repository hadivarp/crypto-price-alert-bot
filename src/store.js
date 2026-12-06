/* Storage is one JSON file. The bot holds no keys and no money, so there is nothing here
   worth a database: chat id, language, and the thresholds that chat asked for. */
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export class Store {
  constructor(file) { this.file = file; this.data = { chats: {} }; this.writing = null; }

  async load() {
    try { this.data = JSON.parse(await readFile(this.file, 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    this.data.chats ||= {};
    return this;
  }

  /* written to a temp file and renamed, so a crash mid-write cannot truncate the real one */
  async save() {
    await mkdir(dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    await writeFile(tmp, JSON.stringify(this.data, null, 2));
    await rename(tmp, this.file);
  }

  chat(id) {
    this.data.chats[id] ||= { alerts: [], nextId: 1 };
    return this.data.chats[id];
  }
  allChats() { return Object.entries(this.data.chats); }
}
