import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { defineCustomElements } from 'jeep-sqlite/loader';

async function openSQLite() {
  const platform = Capacitor.getPlatform();
  const sqlite = new SQLiteConnection(CapacitorSQLite);

  if (platform === 'web') {
    await defineCustomElements(window);
    await customElements.whenDefined('jeep-sqlite');
    let element = document.querySelector('jeep-sqlite');
    if (!element) {
      element = document.createElement('jeep-sqlite');
      element.style.display = 'none';
      document.body.appendChild(element);
    }
    await sqlite.initWebStore();
    window.saveSQLiteStore = () => sqlite.saveToStore('kasir');
  }

  const db = await sqlite.createConnection('kasir', false, 'no-encryption', 1, false);
  await db.open();
  await db.execute(`
    CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sales (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS meta (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS shifts (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
  `);
  return db;
}

window.openSQLite = openSQLite;
