import Phaser from 'phaser';
import { ROOM_W, ROOM_H, DESKS, STATIONS, MEETING_SPOTS, TV_GATHER_SPOTS, COFFEE_SPOTS, doorBox, PLANTS, plantById, SPIDER, spiderPlantCanvas, CAN_HOME, COFFEE_BOX, wateringCanCanvas, WHITEBOARD, deskById, drawRoomBG, drawRoomFG, drawClock, drawTV, drawBowl, BOWL_W, BOWL_H, drawRoundTable, drawChatBubble, drawWhiteboard, skyOf, skyKey, CLOCK_POS, TV_POS, TABLE_SPRITE, STEAM_POS, AD_DESK, STATION_BOX, DOOR_BOX, WINDOW_BOX, WINDOW_SPOT } from '../room.js';
import { makeCanvas, rect, px } from '../pixel.js';
import { players, statusOf, statusById, ownStatus, heldInChat, soloChat, EVERYONE, canHolder, plantHealth, PLANT_IDS, state, onChange, deskOwner, whiteboardToday, stationLine, lineOf } from '../state.js';
import { weatherNow } from '../weather.js';
import { meetingNow } from '../meeting.js';
import { deskBox } from '../ui/cubicle.js';
import { bus, setLabels, setBanner } from '../bus.js';
import { charTexture, replaceCanvasTexture, canvasTexture, swapTexture, hashOf } from './textures.js';

const POSE = {
  back: ['sitB', 'eatB'], front: ['sitF', 'eatF'], side: ['sitS', 'eatS'],
};
const CLOSED_DOOR_STATUSES = ['working', 'food'];
const STATION_SEATS = STATIONS.map((w) => w.seat);
/**
 * Is a cubicle's sliding door shut? If someone slid it by hand (clicked it: state.doors), it
 * stays that way until its owner changes status; otherwise it's shut while the owner works or
 * eats there. Every door is open during the Tuesday meeting.
 */
export function doorShut(deskId, meeting = meetingNow()) {
  if (meeting) return false;
  const set = state.doors && state.doors[deskId];
  if (set) return set === 'closed';
  const o = deskOwner(deskId);
  return !!o && CLOSED_DOOR_STATUSES.includes(statusOf(o));
}
const spotPose = (m) => (m.stand ? (m.view === 'side' ? 'standS' : m.view === 'back' ? 'standB' : 'stand') : POSE[m.view][0]);

/** The people working from home, as tiles for the meeting call on the TV. */
export function callFaces() {
  return players().filter((p) => statusOf(p) === 'wfh').map((p) => ({
    id: p.id, name: p.name, skin: p.look.skin, hair: p.look.hairColor,
    shirt: p.look.dress && p.look.dress !== 'none' ? p.look.dressColor : p.look.outfitColor,
  }));
}

/** How each plant is doing: { alocasia: 'ok', cactus: 'thirsty', spider: 'dead', … }. */
const plantStages = () => Object.fromEntries(PLANT_IDS.map((id) => [id, plantHealth(id).stage]));

/** Decide where everyone who is in the room is, and what they're doing. */
export function placePeople(meeting = meetingNow()) {
  const out = [];
  const chatters = []; // placed last: they go to where the others are
  const used = { station: 0, table: 0, gather: 0 };
  const take = (kind, list) => (used[kind] < list.length ? list[used[kind]++] : null);
  const atDesk = (p, desk, eating) => out.push({ p, ...desk.seat, pose: POSE[desk.seat.view][eating ? 1 : 0], desk, eating });
  const atStation = (p, eating) => { const w = take('station', STATIONS); if (w) out.push({ p, ...w.seat, pose: eating ? 'eatS' : 'sitS' }); return !!w; };
  if (meeting === 'room351') return out; // everyone has left for room 351
  // the people sitting at the round table and the workstation get those stools first
  const sitters = stationLine('table').at;
  used.table = Math.min(sitters.length, 4);
  used.station = stationLine('tc').at.length;
  // their spot at a place with a limit, or null while they're in its queue (they wait at their desk)
  const atSpot = (p, spots, id) => {
    const l = lineOf(p, id);
    return l && l.at != null ? spots[l.at] || null : null;
  };
  for (const p of players()) {
    const st = statusById(statusOf(p));
    // just watered a plant: standing by it for a little while (whatever their status)
    const w = !meeting && p.watering && Date.now() < p.watering.until && plantById(p.watering.plant);
    if (w) { out.push({ p, ...w.spot, pose: spotPose(w.spot), watering: w.id }); continue; }
    if (!st.inRoom) continue;
    const desk = p.deskId && deskById(p.deskId);
    const fallback = () => { if (desk) atDesk(p, desk, false); else atStation(p, false); };
    if (meeting) { // Tuesday Teams meeting: everyone in the office gathers around the two desks, facing the TV
      const m = take('gather', TV_GATHER_SPOTS);
      if (m) out.push({ p, ...m, pose: spotPose(m), meeting: true }); else fallback();
      continue;
    }
    // someone came over to chat: they stay where they were but stop what they were doing
    const held = heldInChat(p);
    let place = st.place;
    if (held) {
      const own = statusById(ownStatus(p));
      place = own.inRoom && own.place !== 'table' ? (own.place === 'eat' ? 'desk' : own.place) : 'desk';
    }
    const before = out.length;
    let queued = false; // (queued somewhere: waiting at their desk, no icon)
    if (place === 'desk' || place === 'eat') {
      if (desk) atDesk(p, desk, place === 'eat'); else atStation(p, place === 'eat');
    } else if (place === 'station') {
      const s = atSpot(p, STATION_SEATS, 'tc');
      if (s) out.push({ p, ...s, pose: 'sitS' }); else { fallback(); queued = true; }
    } else if (place === 'ad') {
      const a = atSpot(p, [AD_DESK.seat], 'ad');
      if (a) out.push({ p, ...a, pose: spotPose(a) }); else { fallback(); queued = true; }
    } else if (place === 'window') {
      const w = atSpot(p, [WINDOW_SPOT], 'window');
      if (w) out.push({ p, ...w, pose: spotPose(w) }); else { fallback(); queued = true; }
    } else if (place === 'seat') { // the round table: two or more there are one chat
      const i = sitters.indexOf(p), m = i >= 0 && i < 4 ? MEETING_SPOTS[i] : null;
      if (m) out.push({ p, ...m, pose: spotPose(m), paused: true, ...(sitters.length >= 2 ? { chat: 'table' } : {}) }); else fallback();
    } else if (place === 'table') {
      chatters.push({ p, fallback });
    } else if (place === 'coffee') {
      const c = atSpot(p, COFFEE_SPOTS, 'coffee');
      if (c) out.push({ p, ...c, pose: spotPose({ ...c, stand: true }) }); else { fallback(); queued = true; }
    }
    if (OVERHEAD.includes(st.id) && out.length > before && !queued) {
      const pp = out[out.length - 1];
      pp.icon = st.id;
      if (['pondering', 'window', 'playing'].includes(st.id)) pp.paused = true; // (hands off the keyboard)
    }
    if (held && out.length > before) Object.assign(out[out.length - 1], { paused: true, chat: held.chatWith === EVERYONE ? 'table' : p.id });
  }
  placeChatters(chatters, out, take);
  return out;
}

/**
 * Chatting means talking with someone. Each chat is a group (pp.chat = its id); speech
 * bubbles pass between the people in a group, so whoever is talked to answers (see chatTalk).
 * - Chatting with someone you picked (p.chatWith): you walk over and stand beside them,
 *   turned to face them, wherever they are in the room.
 * - Chatting with everyone: you sit at the round table, and everyone in the office stops
 *   where they are and joins in (one chat, bubbles passing round all of them).
 * - Chatting with someone who's away (working from home, out): you chat online, at your desk.
 * - Chatting with no one in particular (demo teammates): two or more of them get together at
 *   the round table; just one walks over to someone else in the room.
 */
function placeChatters(chatters, out, take) {
  if (!chatters.length) return;
  // who each one is chatting with: who they picked, or who soloChat (state.js) sent them to
  const solo = soloChat();
  const goal = (c) => c.p.chatWith || (solo && solo.by === c.p ? solo.to.id : null);
  // chatting online with someone away: at their own desk
  const inRoom = (id) => out.some((pp) => pp.p.id === id) || chatters.some((c) => c.p.id === id);
  chatters = chatters.filter((c) => {
    const id = goal(c);
    if (!id || id === EVERYONE || !state.players[id] || inRoom(id)) return true;
    const before = out.length;
    c.fallback();
    if (out.length > before) Object.assign(out[out.length - 1], { chat: 'online:' + c.p.id, online: true });
    return false;
  });
  const beside = {}; // how many people already stand beside each person
  const standBy = (p, target) => {
    const n = beside[target.p.id] = (beside[target.p.id] || 0) + 1;
    // right side first, then left, then a step further out (a gap between two facing faces)
    const offsets = [19, -19, 31, -31].filter((dx) => target.x + dx >= 14 && target.x + dx <= ROOM_W - 14);
    const dx = offsets[(n - 1) % offsets.length] || 14;
    if (!target.chat) target.chat = target.p.id;
    // the one talked to stops to answer and, if standing, turns to the first one who came over
    target.paused = true; delete target.icon;
    if (n === 1 && target.pose.startsWith('stand')) { target.pose = 'standS'; target.flip = dx > 0; }
    out.push({ p, x: target.x + dx, y: target.y, pose: 'standS', flip: dx < 0, chat: target.chat });
  };
  const placedEntry = (id) => out.find((pp) => pp.p.id === id);
  // 1. people who picked someone: go to them once they're placed (a few passes, so chains work)
  let waiting = chatters.filter((c) => goal(c) && goal(c) !== EVERYONE && goal(c) !== c.p.id);
  let open = chatters.filter((c) => !waiting.includes(c));
  open = open.concat(waiting.filter((c) => !inRoom(goal(c))));
  waiting = waiting.filter((c) => inRoom(goal(c)));
  // people who are themselves picked by someone stay put and get placed first, so a chat
  // between two people who picked each other still happens
  const picked = new Set(waiting.map(goal));
  const anchors = waiting.filter((c) => picked.has(c.p.id) && waiting.find((w) => w.p.id === goal(c) && goal(w) === c.p.id));
  anchors.forEach((c, i) => { if (i % 2 === 0) { open.push(c); waiting = waiting.filter((w) => w !== c); } });
  // 2. the rest (no one picked): the round table, or over to someone if they're the only one
  if (open.length === 1 && !waiting.length && open[0].p.chatWith !== EVERYONE) {
    const partner = pickPartner(out);
    if (partner) standBy(open[0].p, partner);
    else { const m = take('table', MEETING_SPOTS); if (m) out.push({ p: open[0].p, ...m, pose: spotPose(m) }); else open[0].fallback(); }
  } else {
    for (const { p, fallback } of open) {
      const m = take('table', MEETING_SPOTS);
      if (m) out.push({ p, ...m, pose: spotPose(m), chat: 'table' });
      else fallback();
    }
  }
  // 3. now everyone they picked is placed (or about to be): walk over to them
  for (let pass = 0; pass < 4 && waiting.length; pass++) {
    waiting = waiting.filter((c) => {
      const target = placedEntry(goal(c));
      if (!target) return true;
      standBy(c.p, target);
      return false;
    });
  }
  waiting.forEach((c) => c.fallback());
}
/**
 * Someone to chat with: anyone in the room who isn't eating. Out in the open first (the open
 * desks, the workstation, the coffee counter, the plants), then anyone whose cubicle door is open.
 */
function pickPartner(out) {
  const free = out.filter((pp) => !pp.eating);
  const shut = (pp) => pp.desk && pp.desk.kind.startsWith('cube') && doorShut(pp.desk.id);
  const inCube = (pp) => pp.desk && pp.desk.kind !== 'open';
  return free.find((pp) => !inCube(pp)) || free.find((pp) => !shut(pp)) || null;
}

export default class OfficeScene extends Phaser.Scene {
  constructor() { super('office'); }

  create() {
    this.sprites = [];
    this.tick = 0;
    this.meeting = meetingNow(); // first, so the doors are drawn right from the start
    this.bg = this.add.image(0, 0, this.makeBG()).setOrigin(0).setDepth(0);
    this.fg = this.add.image(0, 0, this.makeFG()).setOrigin(0).setDepth(200);
    canvasTexture(this, 'roundTable', () => { const c = makeCanvas(TABLE_SPRITE.w, TABLE_SPRITE.h); drawRoundTable(c.getContext('2d')); return c; });
    // the table sits between the person behind it and the person in front of it
    this.add.image(TABLE_SPRITE.x, TABLE_SPRITE.y, 'roundTable').setOrigin(0).setDepth(100 + TABLE_SPRITE.depthY / 1000);

    // the live wall clock (click it for a close-up) and the TV (weather)
    this.clockTex = this.textures.exists('clock') ? this.textures.get('clock') : this.textures.createCanvas('clock', 17, 17);
    const clock = this.add.image(CLOCK_POS.x, CLOCK_POS.y, 'clock').setOrigin(0).setDepth(1).setInteractive({ useHandCursor: true });
    clock.on('pointerdown', () => bus.emit('office:clock'));
    this.tvTex = this.textures.exists('tv') ? this.textures.get('tv') : this.textures.createCanvas('tv', 44, 22);
    const tv = this.add.image(TV_POS.x, TV_POS.y, 'tv').setOrigin(0).setDepth(210).setInteractive({ useHandCursor: true });
    tv.on('pointerdown', () => bus.emit('office:tv'));
    canvasTexture(this, 'bowl', () => { const c = makeCanvas(BOWL_W, BOWL_H); drawBowl(c.getContext('2d')); return c; });
    canvasTexture(this, 'chat', () => { const c = makeCanvas(11, 9); drawChatBubble(c.getContext('2d')); return c; });

    this.wb = this.add.image(WHITEBOARD.x, WHITEBOARD.y, this.makeWhiteboard()).setOrigin(0).setDepth(2);
    const wz = this.add.zone(WHITEBOARD.x, WHITEBOARD.y, WHITEBOARD.w, WHITEBOARD.h).setOrigin(0).setDepth(3).setInteractive({ useHandCursor: true });
    const wbHl = this.add.rectangle(WHITEBOARD.x, WHITEBOARD.y, WHITEBOARD.w, WHITEBOARD.h - 2).setOrigin(0).setStrokeStyle(1, 0xfff6c8, 0.9).setDepth(199).setVisible(false);
    wz.on('pointerover', () => wbHl.setVisible(true));
    wz.on('pointerout', () => wbHl.setVisible(false));
    wz.on('pointerdown', () => bus.emit('office:whiteboard'));

    // the spider plant on the round table (just in front of the table)
    this.spider = this.add.image(SPIDER.x, SPIDER.y, this.spiderKey()).setOrigin(0).setDepth(100 + TABLE_SPRITE.depthY / 1000 + 0.0001);
    PLANTS.forEach((pl) => {
      const b = pl.box;
      const z = this.add.zone(b.x, b.y, b.w, b.h).setOrigin(0).setDepth(4).setInteractive({ useHandCursor: true });
      const hl = this.add.rectangle(b.x, b.y, b.w, b.h).setOrigin(0).setStrokeStyle(1, 0xbfe8ff, 0.9).setDepth(199).setVisible(false);
      z.on('pointerover', () => hl.setVisible(true));
      z.on('pointerout', () => hl.setVisible(false));
      z.on('pointerdown', () => bus.emit('office:plant', pl.id));
    });
    // watering: the can tips over the plant, water pours, and a little bar above it fills up
    const pour = ({ id, ms }) => {
      const pl = plantById(id);
      if (!pl || !this.sys.isActive()) return;
      const can = this.add.image(pl.box.x + pl.box.w - 2, pl.box.y - 8, 'wateringCan').setOrigin(0.5).setDepth(231).setAngle(30);
      this.tweens.add({ targets: can, angle: 45, duration: 300, yoyo: true, repeat: -1 });
      const n = Math.ceil(ms / 90);
      for (let i = 0; i < n; i++) {
        const x = pl.box.x + 3 + Math.random() * (pl.box.w - 6), y = pl.box.y - 4;
        const d = this.add.rectangle(x, y, 1, 2, 0x6fc3ff).setDepth(230).setAlpha(0);
        this.tweens.add({ targets: d, alpha: 1, y: y + 8 + Math.random() * 8, delay: i * 90, duration: 500, onComplete: () => d.destroy() });
      }
      const bx = pl.box.x + pl.box.w / 2 - 8, by = pl.box.y - 16;
      const back = this.add.rectangle(bx, by, 16, 3, 0x2f3542).setOrigin(0).setDepth(232);
      const bar = this.add.rectangle(bx + 1, by + 1, 0, 1, 0x6fc3ff).setOrigin(0).setDepth(233);
      this.tweens.add({ targets: bar, width: 14, duration: ms, onComplete: () => { [can, back, bar].forEach((o) => { this.tweens.killTweensOf(o); o.destroy(); }); } });
    };
    const offPour = bus.on('plant:watering', pour);
    this.events.once('shutdown', offPour);

    // the watering can under the small window: click to pick it up or put it back
    canvasTexture(this, 'wateringCan', () => wateringCanCanvas());
    this.canHome = this.add.image(CAN_HOME.x, CAN_HOME.y, 'wateringCan').setOrigin(0).setDepth(3);
    this.canSpot = this.add.rectangle(CAN_HOME.x, CAN_HOME.y, CAN_HOME.w, CAN_HOME.h).setOrigin(0).setStrokeStyle(1, 0x2f3542, 0.5).setDepth(3).setVisible(false);
    const cz = this.add.zone(CAN_HOME.x - 2, CAN_HOME.y - 2, CAN_HOME.w + 4, CAN_HOME.h + 4).setOrigin(0).setDepth(4).setInteractive({ useHandCursor: true });
    const canHl = this.add.rectangle(CAN_HOME.x - 2, CAN_HOME.y - 2, CAN_HOME.w + 4, CAN_HOME.h + 4).setOrigin(0).setStrokeStyle(1, 0xbfe8ff, 0.9).setDepth(199).setVisible(false);
    cz.on('pointerover', () => canHl.setVisible(true));
    cz.on('pointerout', () => canHl.setVisible(false));
    cz.on('pointerdown', () => bus.emit('office:can'));

    const kz = this.add.zone(COFFEE_BOX.x, COFFEE_BOX.y, COFFEE_BOX.w, COFFEE_BOX.h).setOrigin(0).setDepth(3).setInteractive({ useHandCursor: true });
    const kHl = this.add.rectangle(COFFEE_BOX.x, COFFEE_BOX.y, COFFEE_BOX.w, COFFEE_BOX.h).setOrigin(0).setStrokeStyle(1, 0xfff6c8, 0.9).setDepth(199).setVisible(false);
    kz.on('pointerover', () => kHl.setVisible(true));
    kz.on('pointerout', () => kHl.setVisible(false));
    kz.on('pointerdown', () => bus.emit('office:coffee', { x: COFFEE_BOX.x + COFFEE_BOX.w / 2, y: COFFEE_BOX.y + COFFEE_BOX.h / 2 }));

    // places to click: each opens its card (main.js). Plants sit on top, so they stay clickable.
    const spot = (b, kind) => {
      const z = this.add.zone(b.x, b.y, b.w, b.h).setOrigin(0).setDepth(1).setInteractive({ useHandCursor: true });
      const hl = this.add.rectangle(b.x, b.y, b.w, b.h).setOrigin(0).setStrokeStyle(1, 0xfff6c8, 0.9).setDepth(199).setVisible(false);
      z.on('pointerover', () => hl.setVisible(true));
      z.on('pointerout', () => hl.setVisible(false));
      z.on('pointerdown', () => bus.emit('office:spot', { kind, x: b.x + b.w / 2, y: b.y + b.h / 2 }));
      return z;
    };
    spot(STATION_BOX, 'station');
    spot(AD_DESK.box, 'ad');
    spot(DOOR_BOX, 'door');
    spot(TABLE_SPRITE, 'table');
    spot(WINDOW_BOX, 'window');
    // claimed desks: yours to work at, everyone else's to look at (see syncDesks)
    this.deskZones = DESKS.map((d) => {
      const b = deskBox(d);
      const z = this.add.zone(b.x, b.y, b.w, b.h).setOrigin(0).setDepth(1).setInteractive({ useHandCursor: true });
      const hl = this.add.rectangle(b.x, b.y, b.w, b.h).setOrigin(0).setStrokeStyle(1, 0xfff6c8, 0.9).setDepth(199).setVisible(false);
      z.on('pointerover', () => hl.setVisible(true));
      z.on('pointerout', () => hl.setVisible(false));
      z.on('pointerdown', () => bus.emit('office:cubicle', { id: d.id, x: b.x + b.w / 2, y: b.y + b.h / 2 }));
      z.desk = d; z.hl = hl;
      return z;
    });
    this.syncDesks();
    // the cubicles' mosaic sliding doors (above the cubicle's own click area)
    DESKS.forEach((d) => {
      const b = doorBox(d);
      if (!b) return;
      const z = this.add.zone(b.x, b.y, b.w, b.h).setOrigin(0).setDepth(2).setInteractive({ useHandCursor: true });
      const hl = this.add.rectangle(b.x, b.y, b.w, b.h).setOrigin(0).setStrokeStyle(1, 0xbfe8ff, 0.9).setDepth(199).setVisible(false);
      z.on('pointerover', () => hl.setVisible(true));
      z.on('pointerout', () => hl.setVisible(false));
      z.on('pointerdown', () => bus.emit('office:mosaic', d.id));
    });
    this.speaker = 0;
    this.time.addEvent({ delay: 1500, loop: true, callback: () => this.nextSpeaker() });
    this.drawLive();

    // steam off the coffee pot
    this.time.addEvent({ delay: 700, loop: true, callback: () => {
      const s = this.add.rectangle(STEAM_POS.x + Math.random() * 4, STEAM_POS.y, 1, 1, 0xffffff, 0.8).setDepth(2);
      this.tweens.add({ targets: s, y: STEAM_POS.y - 13, x: s.x + (Math.random() * 4 - 2), alpha: 0, duration: 1600, onComplete: () => s.destroy() });
    } });
    this.time.addEvent({ delay: 420, loop: true, callback: () => { this.tick++; this.animate(); } });
    this.time.addEvent({ delay: 1000, loop: true, callback: () => {
      this.drawLive();
      // done watering: back to what they were doing
      const over = (pp) => pp.watering && !(pp.p.watering && Date.now() < pp.p.watering.until);
      if ((this.people || []).some(over)) this.refresh();
    } });
    // thunderstorms: lightning lights up the room now and then
    const flash = this.add.rectangle(0, 0, ROOM_W, ROOM_H, 0xffffff).setOrigin(0).setDepth(250).setAlpha(0);
    this.time.addEvent({ delay: 500, loop: true, callback: () => {
      const w = weatherNow();
      if (!w || w.kind !== 'storm' || Math.random() > 0.06) return; // (about every 8 seconds)
      this.tweens.killTweensOf(flash);
      flash.setAlpha(0.35);
      this.tweens.add({ targets: flash, alpha: 0, duration: 450, ease: 'Quad.easeOut' });
    } });
    // once a minute: demo teammates change without a save
    this.time.addEvent({ delay: 60 * 1000, loop: true, callback: () => this.refresh() });

    this.layoutPeople();
    this.unsub = onChange(() => this.refresh());
    const relabel = () => this.labels();
    this.scale.on('resize', relabel);
    this.events.once('shutdown', () => { this.unsub && this.unsub(); this.scale.off('resize', relabel); setLabels([]); setBanner(''); });
  }

  /** Only claimed desks can be clicked (and show the hand cursor). */
  syncDesks() {
    (this.deskZones || []).forEach((z) => {
      const on = !!deskOwner(z.desk.id);
      if (z.input.enabled !== on) { z.input.enabled = on; if (!on) z.hl.setVisible(false); }
    });
  }

  decorOf() { const map = {}; Object.values(state.players).forEach((p) => { if (p.deskId && (!p.demo || state.settings.showDemo)) map[p.deskId] = p.decor; }); return (id) => map[id] || []; }

  /** What's written on the whiteboard, drawn onto the board (it loads as an image first). */
  makeWhiteboard() {
    const data = whiteboardToday(); // yesterday's board is wiped at midnight
    this.wbData = data;
    const key = 'whiteboard:' + hashOf(data || '');
    this.wbKey = key;
    if (this.textures.exists(key)) return key;
    const paint = (img) => {
      const c = makeCanvas(WHITEBOARD.w, WHITEBOARD.h);
      drawWhiteboard(c.getContext('2d'), img, WHITEBOARD.x, WHITEBOARD.y);
      return c;
    };
    replaceCanvasTexture(this, key, paint(null));
    if (data) {
      const img = new Image();
      img.onload = () => { // (skip it if a newer board took its place while it loaded)
        if (!this.sys.isActive() || this.wbKey !== key) return;
        replaceCanvasTexture(this, key, paint(img)); if (this.wb) this.wb.setTexture(key);
      };
      img.src = data;
    }
    return key;
  }

  closedDoors() {
    return new Set(DESKS.filter((d) => doorBox(d) && doorShut(d.id, this.meeting)).map((d) => d.id));
  }

  makeBG() {
    const decor = this.decorOf();
    const shut = this.closedDoors();
    const sky = skyOf(weatherNow());
    this.skyKey = skyKey(sky);
    const stages = plantStages(); // (the alocasia and the cactus are part of the room drawing)
    const key = 'roomBG:' + this.skyKey + ':' + hashOf([DESKS.map((d) => decor(d.id) || null), [...shut].sort(), stages]);
    if (this.textures.exists(key)) return key;
    const c = makeCanvas(ROOM_W, ROOM_H);
    drawRoomBG(c.getContext('2d'), decor, sky, (id) => shut.has(id), (id) => stages[id]);
    return replaceCanvasTexture(this, key, c);
  }
  makeFG() {
    const decor = this.decorOf();
    const shut = this.closedDoors();
    const key = 'roomFG:' + hashOf([DESKS.map((d) => decor(d.id) || null), [...shut].sort()]);
    if (this.textures.exists(key)) return key;
    const c = makeCanvas(ROOM_W, ROOM_H);
    drawRoomFG(c.getContext('2d'), decor, (id) => shut.has(id));
    return replaceCanvasTexture(this, key, c);
  }

  /** The spider plant's picture, as it's doing now (green, thirsty, wilting or dead). */
  spiderKey() {
    const stage = plantHealth('spider').stage;
    const key = 'spiderPlant:' + stage;
    canvasTexture(this, key, () => spiderPlantCanvas(stage));
    return key;
  }

  /** After a save: redraw only what changed (textures are cached by content, people by peopleKey). */
  refresh() {
    if (!this.sys.isActive()) return;
    this.syncDesks();
    if (this.spider) { const k = this.spiderKey(); if (this.spider.texture.key !== k) this.spider.setTexture(k); }
    swapTexture(this, this.bg, this.makeBG());
    swapTexture(this, this.fg, this.makeFG());
    if (this.wb && whiteboardToday() !== this.wbData) swapTexture(this, this.wb, this.makeWhiteboard());
    const people = placePeople(this.meeting);
    if (peopleKey(people) !== this.peopleSig) this.layoutPeople(people);
  }

  drawLive() {
    drawClock(this.clockTex.getContext(), new Date());
    this.clockTex.refresh();
    if (this.wb && whiteboardToday() !== this.wbData) swapTexture(this, this.wb, this.makeWhiteboard()); // (midnight: a clean board)
    if (this.bg && skyKey(skyOf(weatherNow())) !== this.skyKey) swapTexture(this, this.bg, this.makeBG());
    const meeting = meetingNow();
    if (meeting !== this.meeting) { // the meeting started or ended: people move, doors open or close
      this.meeting = meeting;
      this.faces = meeting === 'teams' ? callFaces() : [];
      swapTexture(this, this.bg, this.makeBG()); swapTexture(this, this.fg, this.makeFG());
      this.layoutPeople(); return;
    }
    this.faces = meeting === 'teams' ? callFaces() : [];
    const tvSpeaker = this.speaker - (this.inMeeting || []).length;
    const screen = meeting === 'room351' ? { sign: ['MEETING IN', 'ROOM 351'] }
      : meeting ? { faces: this.faces, speaker: tvSpeaker >= 0 ? tvSpeaker : -1 } : null;
    drawTV(this.tvTex.getContext(), screen, Date.now(), weatherNow());
    this.tvTex.refresh();
  }

  /** In the meeting, the talking passes around the room and the call. The speaker gets a bubble. */
  nextSpeaker() {
    if (this.bubble) { this.tweens.killTweensOf(this.bubble); this.bubble.destroy(); this.bubble = null; }
    this.clearChatBubbles();
    if (!this.meeting) { this.chatTalk(); return; }
    if (this.meeting !== 'teams') return;
    const room = this.inMeeting || [];
    const total = room.length + (this.faces || []).length;
    if (!total) return;
    let next = Math.floor(Math.random() * total);
    if (next === this.speaker && total > 1) next = (next + 1) % total;
    this.speaker = next;
    const s = room[next];
    if (s) {
      this.bubble = this.speechBubble(s);
      this.tweens.add({ targets: this.bubble, y: '-=2', duration: 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.labels();
    this.drawLive(); // (the TV shows who's talking on the call)
  }

  /** A speech bubble over someone's head, its tail pointing down at them (mirrored when they face left). */
  speechBubble(s) {
    const x = s.flip ? s.x - 9 : s.x - 2; // (the tail is 2 pixels in from the bubble's edge)
    return this.add.image(x, s.y - 25, 'chat').setOrigin(0, 1).setDepth(222).setFlipX(!!s.flip);
  }

  clearChatBubbles() {
    (this.chatBubbles || []).forEach((b) => { this.tweens.killTweensOf(b); b.destroy(); });
    this.chatBubbles = [];
  }

  /** Outside the meeting: in each chat, people take turns talking (never the same one twice in a row). */
  chatTalk() {
    this.lastChatter = this.lastChatter || {};
    const groups = {};
    (this.people || []).forEach((pp) => { if (pp.chat) (groups[pp.chat] = groups[pp.chat] || []).push(pp); });
    for (const [id, group] of Object.entries(groups)) {
      if (group.length < 2 && !group[0].online) continue;
      if (group[0].online && this.tick % 2) continue; // (chatting online: a bubble every other turn)
      let next = Math.floor(Math.random() * group.length);
      if (group[next].p.id === this.lastChatter[id]) next = (next + 1) % group.length;
      const s = group[next];
      this.lastChatter[id] = s.p.id;
      const b = this.speechBubble(s);
      this.tweens.add({ targets: b, y: '-=2', duration: 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.chatBubbles.push(b);
    }
  }

  layoutPeople(people = placePeople(this.meeting)) {
    this.sprites.forEach((s) => { this.tweens.killTweensOf(s); (s.list || []).forEach((c) => this.tweens.killTweensOf(c)); s.destroy(); }); // (s.list: a container's parts)
    this.sprites = [];
    this.animated = []; // (thought clouds, inside this.sprites' containers)
    this.clearChatBubbles();
    this.people = people;
    this.peopleSig = peopleKey(people);
    this.inMeeting = this.people.filter((pp) => pp.meeting);
    const used = new Set();
    const holder = canHolder();
    for (const pp of this.people) {
      const key = charTexture(this, pp.p);
      used.add(key);
      const spr = this.add.sprite(pp.x, pp.y, key, `${pp.pose}0`).setOrigin(0.5, 1).setDepth(100 + pp.y / 1000);
      if (pp.flip) spr.setFlipX(true);
      spr.setInteractive({ useHandCursor: true });
      spr.on('pointerdown', () => bus.emit('office:person', pp.p.id));
      spr.pp = pp;
      spr.phase = Math.floor(Math.random() * 4);
      this.sprites.push(spr);
      if (pp.icon) this.sprites.push(this.overhead(pp));
      if (holder && holder.id === pp.p.id) { // the watering can, in their hand
        this.sprites.push(this.add.image(pp.x + (pp.flip ? -8 : 8), pp.y - 8, 'wateringCan').setOrigin(0.5).setDepth(100 + pp.y / 1000 + 0.0001).setFlipX(!!pp.flip));
      }
    }
    // the can on the floor, or (while someone has it) the outline of its spot
    if (this.canHome) { this.canHome.setVisible(!holder); this.canSpot.setVisible(!!holder); }
    // sprite sheets for looks nobody wears any more are thrown away
    (this.charKeys || []).forEach((k) => { if (!used.has(k) && this.textures.exists(k)) this.textures.remove(k); });
    this.charKeys = used;
    this.drawLive();
    this.labels();
  }

  /**
   * The picture over someone's head that shows their status, bobbing gently: a steaming bowl
   * (food), a steaming mug (coffee), a desktop computer (workstation), a golden key (AD
   * Workstation), a phone, or a thought cloud (pondering, philosophizing).
   */
  overhead(pp) {
    const top = pp.y - 27; // just above their head
    const box = this.add.container(pp.x, top).setDepth(221);
    const steam = (y) => [0, 1].forEach((i) => {
      const s = this.add.rectangle(-2 + i * 3, y, 1, 2, 0xffffff, 0.9).setOrigin(0, 1);
      this.tweens.add({ targets: s, y: y - 6, alpha: 0, duration: 1100, delay: i * 550, repeat: -1 });
      box.add(s);
    });
    const k = pp.icon;
    if (k === 'food') { box.add(this.add.image(0, 0, 'bowl').setOrigin(0.5, 1)); steam(-BOWL_H); }
    else if (k === 'pondering' || k === 'window') { const t = this.add.sprite(4, 2, thoughtTexture(this), 'think0').setOrigin(0, 1); this.animated.push(t); box.add(t); }
    else {
      const img = this.add.image(0, 0, iconTexture(this, k)).setOrigin(0.5, 1);
      box.add(img);
      if (k === 'coffee') steam(-img.height + 1);
    }
    this.tweens.add({ targets: box, y: top - 2, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return box;
  }

  /** No name tags over people (click someone for their card); the meeting gets a banner. */
  labels() {
    setLabels([], ROOM_W, ROOM_H);
    const remote = this.meeting ? (this.faces || callFaces()).map((f) => f.name) : [];
    setBanner(this.meeting === 'room351' ? '🚪 Tuesday team meeting · in room 351 this week, everyone is over there'
      : this.meeting ? `📺 Tuesday team meeting on Teams · ${this.inMeeting.length} by the TV${remote.length ? ` · on the call: ${remote.join(', ')}` : ''}` : '');
  }

  animate() {
    // the thought clouds' dots (. .. ... pause)
    for (const s of this.animated || []) s.setFrame(`think${Math.floor(this.tick / 2) % 4}`);
    for (const s of this.sprites) {
      if (!s.pp) continue;
      const pose = s.pp.pose;
      let f = 0;
      if (s.pp.paused) f = 0; // (hands still)
      else if (pose.startsWith('sit')) f = (this.tick + s.phase) % 2;
      else if (pose.startsWith('eat')) f = Math.floor((this.tick + s.phase) / 3) % 2;
      else f = (this.tick + s.phase) % 9 === 0 ? 1 : 0; // occasional blink
      s.setFrame(`${pose}${f}`);
    }
  }
}

/** The thought cloud: an outlined white cloud with puffs trailing down. Frames think0-think3: 0 to 3 dots. */
const THINK_W = 16, THINK_H = 12;
function thoughtTexture(scene) {
  const key = 'thought';
  if (scene.textures.exists(key)) return key;
  const c = makeCanvas(THINK_W * 4, THINK_H);
  const ctx = c.getContext('2d');
  const ink = '#2f3542', white = '#ffffff';
  for (let f = 0; f < 4; f++) {
    const o = f * THINK_W;
    rect(ctx, o + 6, 0, 7, 1, ink); rect(ctx, o + 5, 1, 9, 1, ink); rect(ctx, o + 4, 2, 11, 5, ink); rect(ctx, o + 5, 7, 9, 1, ink);
    rect(ctx, o + 6, 1, 7, 1, white); rect(ctx, o + 5, 2, 9, 5, white);
    rect(ctx, o + 2, 8, 3, 3, ink); px(ctx, o + 3, 9, white); // the puffs
    px(ctx, o + 0, 11, ink);
    for (let d = 0; d < f; d++) px(ctx, o + 7 + d * 2, 4, ink);
  }
  const tex = scene.textures.addCanvas(key, c);
  for (let f = 0; f < 4; f++) tex.add(`think${f}`, 0, f * THINK_W, 0, THINK_W, THINK_H);
  return key;
}

// The statuses with a picture over the head (not chatting: bubbles; not working: the monitor shows it).
const OVERHEAD = ['food', 'coffee', 'tc', 'ad', 'playing', 'pondering', 'window'];
const INK = '#2f3542';

/** A desktop monitor on a stand, 13 x 11, with a screen painted by fill(ctx) (inside 2..10, 2..7). */
function monitorIcon(ctx, fill) {
  rect(ctx, 0, 0, 13, 9, INK); // the frame
  rect(ctx, 1, 1, 11, 7, '#1f2a36');
  fill(ctx);
  rect(ctx, 5, 9, 3, 1, INK); rect(ctx, 3, 10, 7, 1, INK); // the stand
}

/** The other status pictures, drawn pixel by pixel and cached: a phone, a mug, a desktop computer, a golden key. */
function iconTexture(scene, kind) {
  const key = 'icon:' + kind;
  if (scene.textures.exists(key)) return key;
  const draw = {
    playing: [9, 13, (ctx) => {
      rect(ctx, 1, 0, 7, 13, INK); rect(ctx, 0, 1, 9, 11, INK); // the body
      rect(ctx, 1, 2, 7, 9, '#bfe0ff'); rect(ctx, 2, 3, 3, 1, '#ffffff'); // the screen, a glint
      px(ctx, 4, 12, '#59606e'); // the home bar
    }],
    coffee: [11, 9, (ctx) => {
      rect(ctx, 0, 0, 9, 9, INK); rect(ctx, 1, 1, 7, 7, '#ffffff'); // the mug
      rect(ctx, 1, 1, 7, 2, '#6b4129'); // coffee
      rect(ctx, 9, 2, 2, 1, INK); rect(ctx, 10, 3, 1, 3, INK); rect(ctx, 9, 6, 2, 1, INK); // the handle
      rect(ctx, 3, 5, 3, 1, '#e2574c'); // a red stripe
    }],
    tc: [13, 11, (ctx) => monitorIcon(ctx, (c) => {
      rect(c, 1, 1, 11, 7, '#2f7fd6'); // a blue desktop
      rect(c, 2, 2, 2, 2, '#9cc8f5'); rect(c, 2, 5, 2, 2, '#9cc8f5'); rect(c, 1, 7, 11, 1, '#9cc8f5'); // icons, the taskbar
    })],
    ad: [13, 8, (ctx) => { // a golden key, outlined
      const gold = '#f2cf4a', shine = '#fff3a8';
      rect(ctx, 1, 0, 5, 7, INK); rect(ctx, 0, 1, 7, 5, INK); // the ring's outline
      rect(ctx, 1, 1, 5, 5, gold); rect(ctx, 2, 2, 3, 3, INK); ctx.clearRect(3, 3, 1, 1); // the ring, with its hole
      px(ctx, 1, 1, shine);
      rect(ctx, 6, 2, 7, 3, INK); rect(ctx, 6, 3, 6, 1, gold); // the shaft
      rect(ctx, 9, 5, 4, 3, INK); px(ctx, 10, 5, gold); px(ctx, 11, 6, gold); px(ctx, 10, 6, gold); // the teeth
    }],
  }[kind];
  const [w, h, fn] = draw;
  const c = makeCanvas(w, h);
  fn(c.getContext('2d'));
  scene.textures.addCanvas(key, c);
  return key;
}

/** Everything about the people in the room that shows: who, where, doing what, looking how. */
function peopleKey(people) {
  return hashOf([state.meId, state.canBy || null, people.map((pp) => [pp.chat || null, !!pp.paused, pp.watering || null, pp.p.id, pp.p.name, pp.p.look, statusOf(pp.p), pp.x, pp.y, pp.pose, !!pp.flip, !!pp.eating])]);
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
