/**
 * Launch B1, presenter mode: the room Durable Object over a fake D1. Blackout
 * and freeze (only the console may send them; the projector socket honours
 * them), the lobby wall and countdown, and the exit ticket (saved per meeting,
 * officers read names and answers, the projector only ever gets a count).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeTestDb } from './d1-shim.js';
import { Room, TICKET_Q } from '../worker/hub/room-do.js';
import * as S from '../worker/hub/session.js';
import { projectorFeatures } from '../shared/live.js';

const schema = fs.readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8');
let passed = 0;
const ok = (name) => {
  passed++;
  console.log(`  ok   ${name}`);
};

class Ws {
  constructor(att) {
    this.att = att;
    this.sent = [];
  }
  deserializeAttachment() {
    return this.att;
  }
  send(x) {
    this.sent.push(JSON.parse(x));
  }
}

function makeCtx(sockets, store = new Map()) {
  return {
    storage: {
      get: async (k) => store.get(k),
      put: async (k, v) => void store.set(k, structuredClone(v)),
      setAlarm: async () => {},
    },
    blockConcurrencyWhile: (fn) => fn(),
    getWebSockets: () => sockets,
  };
}

const db = makeTestDb(schema);
db.exec(`INSERT INTO users (id, email, name) VALUES (2, 'b@x.org', 'Ben Bell'), (10, 'z@x.org', 'Zara Quinn')`);
db.exec(`INSERT INTO rooms (code, title, kind, template) VALUES ('ROOM', 'Build night', 'meeting', 'build')`);
db.exec(`INSERT INTO room_checkins (code, user_id) VALUES ('ROOM', 2), ('ROOM', 10)`);

const host = new Ws({ role: 'host', uid: 'host' });
const screen = new Ws({ role: 'screen', uid: 'screen' });
const zara = new Ws({ role: 'student', uid: '10', name: 'Zara Quinn' });
const ben = new Ws({ role: 'student', uid: '2', name: 'Ben Bell' });
const room = new Room(makeCtx([host, screen, zara, ben]), { DB: db });
await new Promise((r) => setTimeout(r, 0));
room.s.code = 'ROOM';
room.s.session = S.newSession({ template: 'build' });
const msg = (ws, m) => room.webSocketMessage(ws, JSON.stringify(m));
const last = (ws) => ws.sent.at(-1);

/* ---------------------------------- lobby ---------------------------------- */
{
  const starts = Date.now() + 20 * 60_000;
  room.s.startsAt = starts;
  // Zara checks in first; her uid sorts after Ben's, so the wall must keep arrival order, not key order.
  room.arrive('10', 'Zara Quinn');
  room.arrive('2', 'Ben Bell');
  room.arrive('10', 'Zara Quinn'); // a reconnect is not a second arrival
  const lob = room.view('screen', 'screen').lobby;
  assert.deepEqual(lob.names.map((x) => x.name), ['Zara', 'Ben'], 'first names in check-in order');
  assert.deepEqual(lob.names.map((x) => x.n), [0, 1], 'keys are arrival numbers, not user ids');
  assert.equal(lob.count, 2);
  assert.equal(lob.startsAt, starts);
  assert.ok(!JSON.stringify(lob).includes('Quinn'), 'never a surname on the wall');
  assert.equal(room.view('student', '10').lobby, null, 'phones do not get the wall');
  ok('the lobby wall: first names in arrival order, a count and the start time');

  await msg(host, { t: 'block_go', i: 0 });
  assert.equal(last(screen).lobby, null, 'the wall goes once the first block starts');
  ok('the lobby ends with the first block');
}

/* --------------------------------- blackout -------------------------------- */
{
  await msg(zara, { t: 'screen', blackout: true });
  assert.equal(room.s.screen.blackout, false, 'a member cannot black out the projector');

  await msg(host, { t: 'screen', blackout: true });
  assert.equal(last(screen).blackout, true, 'the projector socket is told');
  assert.deepEqual(last(host).screen, { blackout: true, frozen: false }, 'the console sees it is on');
  assert.equal(last(zara).blackout, undefined, 'phones are not blanked');
  assert.equal(last(zara).session.cur, 0);
  await msg(host, { t: 'screen', blackout: false });
  assert.equal(last(screen).blackout, false);
  ok('blackout: console only, the projector honours it, phones carry on');
}

/* ---------------------------------- freeze --------------------------------- */
{
  await msg(zara, { t: 'screen', freeze: true });
  assert.equal(room.s.screen.frame, null, 'a member cannot freeze the projector');

  await msg(host, { t: 'screen', freeze: true });
  assert.equal(last(screen).frozen, true);
  await msg(host, { t: 'block_next' });
  assert.equal(last(host).session.cur, 1, 'the console moves on');
  assert.equal(last(zara).session.cur, 1, 'so do phones');
  assert.equal(last(screen).session.cur, 0, 'the projector keeps its frame');
  assert.equal(room.view('screen', 'screen').session.cur, 0, 'a projector that reconnects gets the frozen frame too');
  assert.ok(Math.abs(last(screen).now - Date.now()) < 1000, 'the frame carries a fresh clock for skew');

  await msg(host, { t: 'screen', freeze: true }); // freezing again keeps the first frame
  assert.equal(last(screen).session.cur, 0);
  await msg(host, { t: 'screen', blackout: true });
  assert.equal(last(screen).blackout, true, 'blackout works on a frozen screen');
  await msg(host, { t: 'screen', freeze: false, blackout: false });
  assert.equal(last(screen).frozen, false);
  assert.equal(last(screen).session.cur, 1, 'unfreezing shows where the meeting is');
  ok('freeze: the projector keeps its frame while the console changes');
}

/* -------------------------------- exit ticket ------------------------------- */
{
  assert.equal(room.view('host', 'host').ticket.q, TICKET_Q, 'a default question');
  await msg(zara, { t: 'ticket_answer', text: 'More duels please' });
  assert.equal(last(zara).text, 'The exit ticket opens at the close.');

  await msg(zara, { t: 'ticket_set', text: 'Members cannot set this' });
  assert.equal(room.s.ticket.q, TICKET_Q, 'only officers set the question');
  await msg(host, { t: 'ticket_set', text: 'x' });
  assert.equal(last(host).t, 'notice');
  await msg(host, { t: 'ticket_set', text: '  What should   we try next?  ' });
  assert.equal(room.s.ticket.q, 'What should we try next?');

  const close = room.s.session.blocks.findIndex((b) => b.type === 'close');
  assert.ok(close > 0, 'the template ends with a close');
  await msg(host, { t: 'block_go', i: close });
  await msg(zara, { t: 'ticket_answer', text: ' ' });
  assert.equal(last(zara).text, 'Write an answer first.');
  await msg(zara, { t: 'ticket_answer', text: 'A secret-ish answer about duels' });
  await msg(ben, { t: 'ticket_answer', text: 'Pair labs' });
  await msg(ben, { t: 'ticket_answer', text: 'Pair labs, every week' }); // an edit replaces the answer

  const rows = (await db.prepare('SELECT user_id, question, answer FROM exit_tickets WHERE room_code = ? ORDER BY user_id').bind('ROOM').all()).results;
  assert.deepEqual(rows.map((r) => ({ ...r })), [
    { user_id: 2, question: 'What should we try next?', answer: 'Pair labs, every week' },
    { user_id: 10, question: 'What should we try next?', answer: 'A secret-ish answer about duels' },
  ], 'saved per meeting, one row per member');

  const h = last(host).ticket;
  assert.equal(h.count, 2);
  assert.deepEqual(h.answers.map((a) => a.name).sort(), ['Ben Bell', 'Zara Quinn'], 'officers see who answered');
  assert.equal(last(zara).ticket.mine, 'A secret-ish answer about duels', 'a member sees their own answer');
  assert.equal(last(zara).ticket.answers, undefined, 'and nobody else\'s');
  ok('exit ticket: officers set it, members answer at the close, D1 keeps it per meeting');

  // The projector: the question and a count, never answers or names, live or frozen.
  for (const frame of [last(screen), room.view('screen', 'screen')]) {
    assert.deepEqual(frame.ticket, { q: 'What should we try next?', count: 2 });
  }
  await msg(host, { t: 'screen', freeze: true });
  const frozen = last(screen);
  await msg(host, { t: 'screen', freeze: false });
  for (const m of [...screen.sent, frozen]) {
    const t = JSON.stringify(m.ticket ?? {});
    assert.ok(!t.includes('Zara') && !t.includes('Ben'), 'no exit ticket names on the projector');
    const all = JSON.stringify(m);
    assert.ok(!all.includes('secret-ish') && !all.includes('Pair labs'), 'no exit ticket answers on the projector');
  }
  ok('the screen socket never receives exit ticket names or answers');
}

/* ---------------------------------- the end --------------------------------- */
{
  await msg(host, { t: 'screen', freeze: true, blackout: true });
  await msg(host, { t: 'end' });
  assert.equal(last(screen).blackout, false);
  assert.equal(last(screen).frozen, false);
  assert.equal(last(screen).ended, true, 'ending the room shows the goodbye screen even if it was held');
  ok('ending the room releases blackout and freeze');

  assert.equal(last(host).session.endsAt, 0, 'the block clock stops');
  const cur = room.s.session.cur;
  const sentBefore = host.sent.length;
  await msg(host, { t: 'block_next' });
  await msg(host, { t: 'block_time', minutes: 5 });
  assert.equal(room.s.session.cur, cur, 'no more blocks after the end');
  assert.equal(room.s.session.endsAt, 0, 'no more time after the end');
  assert.ok(host.sent.slice(sentBefore).every((m) => m.t === 'notice'), 'controls get a notice, not a new state');
  await msg(host, { t: 'end' }); // a second End is a no-op
  assert.equal(host.sent.length, sentBefore + 2);
  ok('an ended room stops its clock and refuses live controls');
}

/* ------------------------- closed elsewhere (HQ or cron) ------------------------ */
{
  const r2 = new Room(makeCtx([]), { DB: db });
  await new Promise((r) => setTimeout(r, 0));
  r2.s.session = S.newSession({ template: 'build' });
  r2.s.session.endsAt = Date.now() + 60_000;
  await r2.end();
  assert.equal(r2.s.ended, true);
  assert.equal(r2.s.session.endsAt, 0);
  ok('end() closes a room the console never ended (the Worker sends x-closed on connect)');
}

/* ------------------------------ present on projector ----------------------------- */
{
  const laptop = { left: 0, top: 0, availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1040, isInternal: true };
  const proj = { left: 1920, top: 0, availLeft: 1920, availTop: 0, availWidth: 1280, availHeight: 720, isInternal: false };
  const where = 'popup,fullscreen,left=1920,top=0,width=1280,height=720';
  assert.equal(projectorFeatures({ screens: [laptop, proj], currentScreen: laptop }), where);
  // currentScreen may be a different object from the one in screens: position decides.
  assert.equal(projectorFeatures({ screens: [laptop, proj], currentScreen: { ...laptop } }), where);
  // Console on the projector by mistake: the other screen is the laptop panel, still the other one.
  assert.equal(projectorFeatures({ screens: [laptop, proj], currentScreen: proj }), 'popup,fullscreen,left=0,top=0,width=1920,height=1040');
  // Three screens: the external one beats a second built-in panel.
  const side = { ...laptop, left: -1920, availLeft: -1920 };
  assert.equal(projectorFeatures({ screens: [laptop, side, proj], currentScreen: laptop }), where);
  assert.equal(projectorFeatures({ screens: [laptop], currentScreen: laptop }), null, 'one screen: no placement');
  assert.equal(projectorFeatures(undefined), null);
  ok('present on projector picks the other screen, external first, and nothing with one screen');
}

console.log(`presenter: ${passed} checks passed`);
