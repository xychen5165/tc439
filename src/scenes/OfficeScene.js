import Phaser from 'phaser';
import { ROOM_W, ROOM_H, DESKS, STATIONS, MEETING_SPOTS, GATHER_SPOTS, deskById, drawRoomBG, drawRoomFG, drawClock, drawTV, drawBowl, drawRoundTable, drawChatBubble, bowlSpot, CLOCK_POS, TV_POS, TABLE_SPRITE, STEAM_POS } from '../room.js';
import { makeCanvas } from '../pixel.js';
import { players, statusOf, statusById, state, onChange, deskOwner } from '../state.js';
import { weatherNow } from '../weather.js';
import { meetingNow } from '../meeting.js';
import { deskBox } from '../ui/cubicle.js';
import { bus, setLabels } from '../bus.js';
import { charTexture, replaceCanvasTexture, canvasTexture, hashOf } from './textures.js';

const POSE = {
  back: ['sitB', 'eatB'], front: ['sitF', 'eatF'], side: ['sitS', 'eatS'],
};
// Standing spots: at the coffee counter, and by the plants (the tall plant, the window cactus).
const COFFEE_SPOTS = [{ x: 94, y: 78 }, { x: 116, y: 78 }, { x: 138, y: 78 }];
const PLANT_SPOTS = [{ x: 138, y: 228 }, { x: 23, y: 58 }];

const spotPose = (m) => (m.stand ? (m.view === 'side' ? 'standS' : m.view === 'back' ? 'standB' : 'stand') : POSE[m.view][0]);

/** The people working from home, as tiles for the meeting call on the TV. */
export function callFaces() {
  return players().filter((p) => statusOf(p) === 'wfh').map((p) => ({
    id: p.id, name: p.name, skin: p.look.skin, hair: p.look.hairColor,
    shirt: p.look.dress && p.look.dress !== 'none' ? p.look.dressColor : p.look.outfitColor,
  }));
}

/** Decide where everyone who is in the room is, and what they're doing. */
export function placePeople(meeting = meetingNow()) {
  const out = [];
  const used = { station: 0, table: 0, coffee: 0, plants: 0, gather: 0 };
  const take = (kind, list) => (used[kind] < list.length ? list[used[kind]++] : null);
  const atDesk = (p, desk, eating) => out.push({ p, ...desk.seat, pose: POSE[desk.seat.view][eating ? 1 : 0], desk, eating });
  const atStation = (p, eating) => { const w = take('station', STATIONS); if (w) out.push({ p, ...w.seat, pose: eating ? 'eatS' : 'sitS' }); return !!w; };
  const gatherSpots = [...MEETING_SPOTS, ...GATHER_SPOTS];
  for (const p of players()) {
    const st = statusById(statusOf(p));
    if (!st.inRoom) continue;
    const desk = p.deskId && deskById(p.deskId);
    const fallback = () => { if (desk) atDesk(p, desk, false); else atStation(p, false); };
    if (meeting) { // Tuesday team meeting: everyone in the office gathers around the round table
      const m = take('gather', gatherSpots);
      if (m) out.push({ p, ...m, pose: spotPose(m), meeting: true }); else fallback();
      continue;
    }
    if (st.place === 'desk' || st.place === 'eat') {
      if (desk) atDesk(p, desk, st.place === 'eat'); else atStation(p, st.place === 'eat');
    } else if (st.place === 'station') {
      if (!atStation(p, false)) fallback();
    } else if (st.place === 'table') {
      const m = take('table', MEETING_SPOTS);
      if (m) out.push({ p, ...m, pose: spotPose(m) });
      else fallback();
    } else if (st.place === 'coffee') {
      const c = take('coffee', COFFEE_SPOTS);
      if (c) out.push({ p, ...c, pose: 'standB' }); else fallback();
    } else if (st.place === 'plants') {
      const c = take('plants', PLANT_SPOTS);
      if (c) out.push({ p, ...c, pose: 'standB' }); else fallback();
    }
  }
  return out;
}

export default class OfficeScene extends Phaser.Scene {
  constructor() { super('office'); }

  create() {
    this.sprites = [];
    this.tick = 0;
    this.bg = this.add.image(0, 0, this.makeBG()).setOrigin(0).setDepth(0);
    this.fg = this.add.image(0, 0, this.makeFG()).setOrigin(0).setDepth(200);
    canvasTexture(this, 'roundTable', () => { const c = makeCanvas(TABLE_SPRITE.w, TABLE_SPRITE.h); drawRoundTable(c.getContext('2d')); return c; });
    // the table sits between the person behind it and the person in front of it
    this.add.image(TABLE_SPRITE.x, TABLE_SPRITE.y, 'roundTable').setOrigin(0).setDepth(100 + TABLE_SPRITE.depthY / 1000);

    // live wall clock and the TV (weather)
    this.clockTex = this.textures.exists('clock') ? this.textures.get('clock') : this.textures.createCanvas('clock', 17, 17);
    this.add.image(CLOCK_POS.x, CLOCK_POS.y, 'clock').setOrigin(0).setDepth(1);
    this.tvTex = this.textures.exists('tv') ? this.textures.get('tv') : this.textures.createCanvas('tv', 44, 22);
    const tv = this.add.image(TV_POS.x, TV_POS.y, 'tv').setOrigin(0).setDepth(210).setInteractive({ useHandCursor: true });
    tv.on('pointerdown', () => bus.emit('office:tv'));
    canvasTexture(this, 'bowl', () => { const c = makeCanvas(10, 7); drawBowl(c.getContext('2d')); return c; });
    canvasTexture(this, 'chat', () => { const c = makeCanvas(11, 9); drawChatBubble(c.getContext('2d')); return c; });

    // every claimed cubicle is clickable: yours to edit, everyone else's to visit
    this.deskZones = DESKS.map((d) => {
      const b = deskBox(d);
      const z = this.add.zone(b.x, b.y, b.w, b.h).setOrigin(0).setDepth(1).setInteractive({ useHandCursor: true });
      const hl = this.add.rectangle(b.x, b.y, b.w, b.h).setOrigin(0).setStrokeStyle(1, 0xfff6c8, 0.9).setDepth(199).setVisible(false);
      z.on('pointerover', () => hl.setVisible(!!deskOwner(d.id)));
      z.on('pointerout', () => hl.setVisible(false));
      z.on('pointerdown', () => { if (deskOwner(d.id)) bus.emit('office:cubicle', d.id); });
      return z;
    });
    this.meeting = meetingNow();
    this.speaker = 0;
    this.time.addEvent({ delay: 1500, loop: true, callback: () => this.nextSpeaker() });
    this.drawLive();

    // a little steam off the coffee pot
    this.time.addEvent({ delay: 700, loop: true, callback: () => {
      const s = this.add.rectangle(STEAM_POS.x + Math.random() * 4, STEAM_POS.y, 1, 1, 0xffffff, 0.8).setDepth(2);
      this.tweens.add({ targets: s, y: STEAM_POS.y - 13, x: s.x + (Math.random() * 4 - 2), alpha: 0, duration: 1600, onComplete: () => s.destroy() });
    } });
    this.time.addEvent({ delay: 420, loop: true, callback: () => { this.tick++; this.animate(); } });
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.drawLive() });

    this.layoutPeople();
    this.unsub = onChange(() => this.refresh());
    const relabel = () => this.labels();
    this.scale.on('resize', relabel);
    this.events.once('shutdown', () => { this.unsub && this.unsub(); this.scale.off('resize', relabel); setLabels([]); });
  }

  decorOf() { const map = {}; Object.values(state.players).forEach((p) => { if (p.deskId && (!p.demo || state.settings.showDemo)) map[p.deskId] = p.decor; }); return (id) => map[id]; }

  makeBG() {
    const decor = this.decorOf();
    const key = 'roomBG:' + hashOf(DESKS.map((d) => decor(d.id) || null));
    if (this.textures.exists(key)) return key;
    const c = makeCanvas(ROOM_W, ROOM_H);
    drawRoomBG(c.getContext('2d'), decor);
    return replaceCanvasTexture(this, key, c);
  }
  makeFG() {
    const decor = this.decorOf();
    const key = 'roomFG:' + hashOf(DESKS.map((d) => decor(d.id) || null));
    if (this.textures.exists(key)) return key;
    const c = makeCanvas(ROOM_W, ROOM_H);
    drawRoomFG(c.getContext('2d'), decor);
    return replaceCanvasTexture(this, key, c);
  }

  refresh() {
    if (!this.sys.isActive()) return;
    this.bg.setTexture(this.makeBG());
    this.fg.setTexture(this.makeFG());
    this.layoutPeople();
  }

  drawLive() {
    drawClock(this.clockTex.getContext(), new Date());
    this.clockTex.refresh();
    const meeting = meetingNow();
    if (meeting !== this.meeting) { this.meeting = meeting; this.layoutPeople(); return; } // the meeting just started or ended
    this.faces = meeting ? callFaces() : [];
    const tvSpeaker = this.speaker - (this.inMeeting || []).length;
    drawTV(this.tvTex.getContext(), meeting ? { faces: this.faces, speaker: tvSpeaker >= 0 ? tvSpeaker : -1 } : null, Date.now(), weatherNow());
    this.tvTex.refresh();
  }

  /** In the meeting, the talking passes around the room and the call. The speaker gets a bubble. */
  nextSpeaker() {
    if (this.bubble) { this.tweens.killTweensOf(this.bubble); this.bubble.destroy(); this.bubble = null; }
    if (!this.meeting) return;
    const room = this.inMeeting || [];
    const total = room.length + (this.faces || []).length;
    if (!total) return;
    let next = Math.floor(Math.random() * total);
    if (next === this.speaker && total > 1) next = (next + 1) % total;
    this.speaker = next;
    const s = room[next];
    if (s) {
      this.bubble = this.add.image(s.x + 8, s.y - 25, 'chat').setOrigin(0, 1).setDepth(220);
      this.tweens.add({ targets: this.bubble, y: '-=2', duration: 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    this.drawLive();
  }

  layoutPeople() {
    this.sprites.forEach((s) => { this.tweens.killTweensOf(s); s.destroy(); });
    this.sprites = [];
    this.people = placePeople(this.meeting);
    this.inMeeting = this.people.filter((pp) => pp.meeting);
    for (const pp of this.people) {
      const key = charTexture(this, pp.p);
      const spr = this.add.sprite(pp.x, pp.y, key, `${pp.pose}0`).setOrigin(0.5, 1).setDepth(100 + pp.y / 1000);
      if (pp.flip) spr.setFlipX(true);
      spr.setInteractive({ useHandCursor: true });
      spr.on('pointerdown', () => bus.emit('office:person', pp.p.id));
      spr.pp = pp;
      spr.phase = Math.floor(Math.random() * 4);
      this.sprites.push(spr);
      if (pp.eating && pp.desk) {
        const [bx, by] = bowlSpot(pp.desk);
        this.sprites.push(this.add.image(bx, by, 'bowl').setOrigin(0).setDepth(pp.desk.kind === 'cubeTop' ? 205 : 5));
      }
    }
    this.drawLive();
    this.labels();
  }

  labels() {
    const meId = state.meId;
    const list = this.people.map((pp) => ({
      x: pp.x, y: pp.y - 28,
      html: `${pp.meeting ? '💬' : statusById(statusOf(pp.p)).icon} ${escapeHtml(pp.p.name)}`,
      cls: 'name' + (pp.p.id === meId ? ' me' : ''),
      onClick: () => bus.emit('office:person', pp.p.id),
    }));
    if (this.meeting) {
      const remote = (this.faces || callFaces()).map((f) => f.name);
      list.push({ x: ROOM_W / 2, y: 62, html: `📺 Tuesday team meeting${remote.length ? ` · on the call: ${remote.map(escapeHtml).join(', ')}` : ''}`, cls: 'zone-hint' });
    }
    setLabels(list, ROOM_W, ROOM_H);
  }

  animate() {
    for (const s of this.sprites) {
      if (!s.pp) continue;
      const pose = s.pp.pose;
      let f = 0;
      if (pose.startsWith('sit')) f = (this.tick + s.phase) % 2;
      else if (pose.startsWith('eat')) f = Math.floor((this.tick + s.phase) / 3) % 2;
      else f = (this.tick + s.phase) % 9 === 0 ? 1 : 0; // occasional blink
      s.setFrame(`${pose}${f}`);
    }
  }
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
