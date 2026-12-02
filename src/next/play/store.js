/**
 * Play results and in-progress games in localStorage (keys start `next:`,
 * every access guarded), synced to /api/play when signed in. Signed-out
 * students keep everything here; on sign-in, the whole local history
 * is pushed once, in-progress games sync, and the server results merge back.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from '../../lib/api.js';
import { addDays, chicagoDate, streakOf } from '../../../shared/next/play/core.js';

const RESULTS = 'next:play:results';
const STATES = 'next:play:states';

export function readLocal(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export const keyOf = (game, date) => `${game}:${date}`;

/* --------------------------------- results --------------------------------- */

let results = readLocal(RESULTS, {});
const subs = new Set();
function set(next) {
  results = next;
  writeLocal(RESULTS, results);
  subs.forEach((f) => f());
}
const subscribe = (f) => (subs.add(f), () => subs.delete(f));

/** { 'keyword:2026-11-20': { game, date, score, guesses, ms, detail, synced } } */
export const useResults = () => useSyncExternalStore(subscribe, () => results);
export const getResult = (game, date) => results[keyOf(game, date)] ?? null;
export const streakFrom = (all, today = chicagoDate()) => streakOf(Object.values(all).map((r) => r.date), today);

const body = ({ game, date, score, guesses = null, ms = null, detail = null }) => ({ game, date, score, guesses, ms, detail });

async function push(r) {
  try {
    await api.post('/play/results', body(r));
  } catch (e) {
    if (!e.status || e.status >= 500) return; // offline or server trouble: try again next sync
  }
  set({ ...results, [keyOf(r.game, r.date)]: { ...results[keyOf(r.game, r.date)], synced: true } });
}

/** Save a finished daily game. The first result of the day stands. */
export function recordResult(r, signedIn) {
  const k = keyOf(r.game, r.date);
  if (results[k]) return;
  set({ ...results, [k]: { ...body(r), synced: false } });
  if (signedIn) push(results[k]);
}

let syncing = null;
let signedIn = false;
const BATCH = 800; // the server's backfill cap

const merge = (rows) => {
  const next = { ...results };
  for (const s of rows) next[keyOf(s.game, s.date)] = { ...body(s), synced: true };
  set(next);
};

/**
 * Sign-in sync. Pull my server results, push every local result the server has not seen (the whole
 * history, not just today: a streak built before making an account must survive; the server keeps
 * the first result per game per day and validates dates), then merge in-progress games.
 */
export function sync() {
  syncing ??= (async () => {
    try {
      merge((await api.get('/play/me')).results);
      signedIn = true;
      const todo = Object.values(results).filter((r) => !r.synced).slice(0, BATCH).map(body);
      if (todo.length) merge((await api.post('/play/backfill', { results: todo })).results);
      await syncStates();
    } catch {
      // signed out or offline: local results still work
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/* ------------------------------ in-progress games ------------------------------ */

const STATE_AT = 'next:play:stateat';
let states = readLocal(STATES, {});
let ats = readLocal(STATE_AT, {}); // when each saved state last changed here, in ms

const saveStates = () => {
  writeLocal(STATES, states);
  writeLocal(STATE_AT, ats);
};
const splitKey = (k) => ({ game: k.slice(0, -11), date: k.slice(-10) });

async function pushState(key) {
  if (!signedIn || !states[key] || results[key]) return;
  try {
    await api.put('/play/states', { ...splitKey(key), state: states[key], at: ats[key] });
  } catch {
    // offline or already finished elsewhere: the next sync sorts it out
  }
}

/** Latest state wins: take the server's newer ones, push mine where I am newer. */
async function syncStates() {
  const server = (await api.get('/play/states')).states;
  const theirs = new Map(server.map((s) => [keyOf(s.game, s.date), s]));
  for (const [k, s] of theirs) {
    if (results[k] || (ats[k] ?? 0) >= s.at) continue;
    states[k] = s.state;
    ats[k] = s.at;
  }
  saveStates();
  await Promise.all(Object.keys(states).filter((k) => (ats[k] ?? 0) > (theirs.get(k)?.at ?? 0)).map(pushState));
}

const timers = {};

/**
 * useState that survives a reload for a daily game, and follows the player to their other devices
 * once signed in. Practice rounds pass persist = false and are never saved anywhere. Old days are
 * dropped when a new one is saved.
 */
export function useGameState(game, date, init, persist) {
  const key = keyOf(game, date);
  const [s, setS] = useState(() => (persist && states[key]) || init());
  useEffect(() => {
    if (!persist || JSON.stringify(states[key]) === JSON.stringify(s)) return; // nothing new to save
    const keep = addDays(chicagoDate(), -2);
    states = Object.fromEntries(Object.entries({ ...states, [key]: s }).filter(([k]) => k.slice(-10) >= keep));
    ats = { ...Object.fromEntries(Object.entries(ats).filter(([k]) => states[k])), [key]: Date.now() };
    saveStates();
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => pushState(key), 1200);
  }, [key, s, persist]);
  return [s, setS];
}
export const hasState = (game, date) => Boolean(states[keyOf(game, date)]);
