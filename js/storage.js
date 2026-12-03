// Надёжное локальное хранилище презентаций в IndexedDB (легко держит десятки деков с загруженными фото)
import { CONFIG } from './config.js';

const DB_NAME = 'deckflow_studio_db';
const DB_VER = 1;
const STORE = 'decks';

const SETTINGS_KEY = 'deckflow_settings_v1';

let dbPromise = null;
const memFallback = new Map();

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (!('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const os = db.createObjectStore(STORE, { keyPath: 'id' });
          os.createIndex('updatedAt', 'updatedAt');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function listDecks() {
  const db = await openDB();
  if (!db) {
    return [...memFallback.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => {
        const items = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(items);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getDeck(id) {
  if (!id) return null;
  const db = await openDB();
  if (!db) return memFallback.get(id) || null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDeck(deck) {
  const copy = {
    ...deck,
    id: deck.id || `deck-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    updatedAt: Date.now(),
    createdAt: deck.createdAt || Date.now(),
  };
  memFallback.set(copy.id, copy);
  const db = await openDB();
  if (!db) return copy;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(copy);
      tx.oncomplete = () => resolve(copy);
      tx.onerror = () => resolve(copy);
    } catch {
      resolve(copy);
    }
  });
}

export async function deleteDeck(id) {
  memFallback.delete(id);
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return {
      geminiKey: String(raw.geminiKey || '').trim(),
      edgeUrl: String(raw.edgeUrl || CONFIG.AI_EDGE_URL || '').trim(),
    };
  } catch {
    return {
      geminiKey: '',
      edgeUrl: CONFIG.AI_EDGE_URL,
    };
  }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function downloadDeckJson(deck) {
  const safeName = (deck.title || 'deckflow').replace(/[^a-zA-Z0-9а-яА-ЯёЁәңғүұқөһӘҢҒҮҰҚӨҺ_-]+/g, '-').slice(0, 48);
  const blob = new Blob([JSON.stringify(deck, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName || 'presentation'}.deckflow.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
