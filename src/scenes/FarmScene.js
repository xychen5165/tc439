import Phaser from 'phaser';
import { FARM_W, FARM_H, HUB_TILES, PLOT_AREA, cellAnchors, drawHub, drawPlotBG, drawOvergrown } from '../farmArt.js';
import { makeCanvas, rect } from '../pixel.js';
import { state, today, onChange, SLOTS } from '../state.js';
import { getPack, getItemDef } from '../packs.js';
import { choresFor, isReady, settle, usable, capacity, harvestBonus } from '../farm.js';
import { bus, setLabels } from '../bus.js';
import { replaceCanvasTexture, spriteTexture, canvasTexture, swapTexture, hashOf } from './textures.js';
import { escapeHtml } from './OfficeScene.js';

const WEED = { palette: { g: '#4f9a44', G: '#2f6a30', y: '#f2cf4a' }, rows: ['.g...g.', 'gGg.gGg', '.gGgGg.', 'y.gGg.g', '.gGGGg.'] };

/** Which sprite an item shows right now. */
function itemLook(scene, slot, item, def) {
  const sp = def.sprites;
  const ready = isReady(item, def);
  let sprite, skey;
  if (item.dead && sp.dead) { sprite = sp.dead; skey = 'dead'; }
  else if (ready || (item.harvests || 0) > 0) { sprite = sp.ready; skey = 'ready'; }
  else {
    const idx = Math.min(sp.stages.length - 1, Math.floor((item.progress / def.growDays) * sp.stages.length));
    sprite = sp.stages[idx]; skey = 's' + idx;
  }
  const gray = item.dead && !sp.dead;
  const key = spriteTexture(scene, `item:${slot.packId}:${def.id}:${skey}:${gray}:${hashOf(sprite)}`, sprite, { gray });
  return { key, gray, ready };
}

/**
 * The farm. With no slotIdx it shows the farm space: six lands in a 3 x 2 grid.
 * With a slotIdx it shows that land up close, where things are planted and cared for.
 */
export default class FarmScene extends Phaser.Scene {
  constructor() { super('farm'); }

  init(data) {
    this.ownerId = (data && data.ownerId) || state.meId;
    this.slotIdx = data && Number.isInteger(data.slotIdx) ? data.slotIdx : null;
  }

  create() {
    this.objs = [];
    this.bg = this.add.image(0, 0, '__DEFAULT').setOrigin(0).setDepth(0);
    canvasTexture(this, 'bubble', () => {
      const c = makeCanvas(14, 14); const x = c.getContext('2d');
      rect(x, 1, 0, 12, 11, '#2b2131'); rect(x, 0, 1, 14, 9, '#2b2131'); rect(x, 1, 1, 12, 9, '#fffaf0'); rect(x, 2, 0, 10, 1, '#2b2131');
      rect(x, 5, 10, 4, 1, '#fffaf0'); rect(x, 4, 11, 1, 1, '#2b2131'); rect(x, 9, 11, 1, 1, '#2b2131'); rect(x, 5, 11, 4, 1, '#fffaf0'); rect(x, 5, 12, 4, 1, '#2b2131'); rect(x, 6, 12, 2, 1, '#fffaf0'); rect(x, 6, 13, 2, 1, '#2b2131');
      return c;
    });
    spriteTexture(this, 'weed', WEED);
    this.placing = null; // { slotIdx, name } while you choose where to plant something
    this.build();
    this.unsub = onChange(() => { if (this.sys.isActive()) this.build(); });
    const offPlacing = bus.on('farm:placing', (d) => { this.placing = d; this.sig = null; if (this.sys.isActive()) this.build(); });
    const offCared = bus.on('farm:cared', (uids) => this.cared(uids));
    this.events.once('shutdown', () => { this.unsub && this.unsub(); offPlacing(); offCared(); setLabels([]); });
  }

  owner() { return state.players[this.ownerId]; }

  /** Chores just done on these items: a little sparkle and a ✓ floats up from each one. */
  cared(uids) {
    if (!this.sys.isActive() || !this.itemPos) return;
    (uids || []).forEach((uid, i) => {
      const at = this.itemPos[uid];
      if (!at) return;
      const t = this.add.text(at.x, at.y - 30, '✓', { fontFamily: 'Nunito, sans-serif', fontSize: '16px', fontStyle: '800', color: '#3f9a44', stroke: '#ffffff', strokeThickness: 3 }).setOrigin(0.5).setDepth(50).setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, y: at.y - 50, delay: i * 120, duration: 500, hold: 400, yoyo: false, onComplete: () => this.tweens.add({ targets: t, alpha: 0, duration: 300, onComplete: () => t.destroy() }) });
      for (let k = 0; k < 6; k++) {
        const s = this.add.rectangle(at.x + (Math.random() - 0.5) * 30, at.y - 10 - Math.random() * 20, 2, 2, 0xfff6a0).setDepth(49);
        this.tweens.add({ targets: s, y: s.y - 14, alpha: 0, delay: i * 120 + k * 40, duration: 600, onComplete: () => s.destroy() });
      }
    });
  }

  clear() {
    this.objs.forEach((o) => { this.tweens.killTweensOf(o); o.destroy(); });
    this.objs = [];
    this.itemPos = {}; // where each item is on the land (for the chore sparkles)
  }

  build() {
    const owner = this.owner();
    if (!owner) return;
    settle(owner);
    // after a save, rebuild only if something this farm shows changed (not for every save in the game)
    const sig = hashOf([state.meId, this.slotIdx, owner.name, owner.farm, today()]);
    if (sig === this.sig && this.objs.length) return;
    this.sig = sig;
    this.clear();
    if (this.slotIdx !== null && usable(owner.farm.slots[this.slotIdx])) this.buildPlot(owner);
    else this.buildHub(owner);
  }

  // ------------------------------------------------------------------ the farm space
  buildHub(owner) {
    const isMine = owner.id === state.meId;
    const lands = owner.farm.slots.map((s, i) => {
      const packId = s.unlocked ? s.packId : SLOTS[i].packId;
      const pack = packId && getPack(packId);
      return { layout: pack ? pack.layout : null, locked: !s.unlocked };
    });
    const key = 'hub:' + hashOf(lands);
    if (!this.textures.exists(key)) {
      const c = makeCanvas(FARM_W, FARM_H);
      drawHub(c.getContext('2d'), lands);
      replaceCanvasTexture(this, key, c);
    }
    swapTexture(this, this.bg, key);
    const labels = [{ x: FARM_W / 2, y: 13, html: `${escapeHtml(owner.name)}'s farm space`, cls: 'name farm-owner' }];

    owner.farm.slots.forEach((slot, i) => {
      const t = HUB_TILES[i];
      const def = SLOTS[i];
      const pack = usable(slot) ? getPack(slot.packId) : null;
      const clickable = usable(slot) || (isMine && !slot.unlocked) || (isMine && slot.unlocked && !slot.packId);
      const hit = this.add.zone(t.x, t.y, t.w, t.h).setOrigin(0).setInteractive({ useHandCursor: clickable });
      const hl = this.add.rectangle(t.x, t.y, t.w, t.h).setOrigin(0).setStrokeStyle(2, 0xfff6c8, 0.95).setDepth(3).setVisible(false);
      hit.on('pointerover', () => hl.setVisible(clickable));
      hit.on('pointerout', () => hl.setVisible(false));
      hit.on('pointerdown', (ptr) => {
        if (usable(slot)) bus.emit('farm:open', { ownerId: owner.id, slotIdx: i });
        else if (isMine && !slot.unlocked) bus.emit('farm:unlock', { slotIdx: i, x: ptr.x, y: ptr.y });
        else if (isMine) bus.emit('farm:wild', { slotIdx: i, x: ptr.x, y: ptr.y });
      });
      this.objs.push(hit, hl);

      const name = pack && !def.packId ? pack.name : def.name;
      labels.push({ x: t.x + 4, y: t.y + 2, html: escapeHtml(name), cls: 'zone-name' });
      if (!slot.unlocked) {
        labels.push({ x: t.x + t.w / 2, y: t.y + t.h / 2 + 12, html: isMine ? `Unlock · ${def.cost} 🍞` : 'Locked', cls: 'zone-hint' });
        return;
      }
      if (!pack) {
        labels.push({ x: t.x + t.w / 2, y: t.y + t.h / 2 + 18, html: isMine ? 'Pick what goes here' : 'Empty land', cls: 'zone-hint' });
        return;
      }
      // a glance at what's growing, at 1x
      const anchors = cellAnchors(pack.layout, t);
      slot.items.forEach((item) => {
        const a = anchors[item.cell];
        const idef = getItemDef(slot.packId, item.itemId);
        if (!a || !idef) return;
        const { key: tk, gray } = itemLook(this, slot, item, idef);
        const img = this.add.image(a.x, a.y, tk).setOrigin(0.5, 1).setDepth(10 + a.y / 1000);
        if (gray) img.setAlpha(0.85);
        this.objs.push(img);
      });
    });
    if (owner.farm.shield > 0 && isMine) labels.push({ x: FARM_W - 60, y: 13, html: '🛡️ Shield up', cls: 'zone-hint' });
    setLabels(labels, FARM_W, FARM_H);
  }

  // ------------------------------------------------------------------ one land up close
  buildPlot(owner) {
    const isMine = owner.id === state.meId;
    const zi = this.slotIdx;
    const slot = owner.farm.slots[zi];
    const pack = getPack(slot.packId);
    const z = PLOT_AREA;
    const key = 'plotBG:' + pack.layout;
    if (!this.textures.exists(key)) {
      const c = makeCanvas(FARM_W, FARM_H);
      drawPlotBG(c.getContext('2d'), pack.layout);
      replaceCanvasTexture(this, key, c);
    }
    this.bg.setTexture(key);
    const day = today();
    const labels = []; // (whose land it is shows in the toolbar across the top, see renderFarmTools)
    const anchors = cellAnchors(pack.layout, z);

    // zone-wide chores show as overlays: tall grass, murky water, rubble, dry soil
    const zoneDue = Object.entries(pack.chores).filter(([, c]) => c.scope === 'zone' && !c.optional).some(([cid, c]) => {
      const last = slot.lastDone[cid] ?? Math.min(...slot.items.map((i) => i.bornDay), day);
      return slot.items.length && day - last >= c.every;
    });
    if (zoneDue) {
      const k = `over:${pack.layout}`;
      canvasTexture(this, k, () => {
        const c = makeCanvas(FARM_W, FARM_H); const ctx = c.getContext('2d');
        if (pack.layout === 'pasture') drawOvergrown(ctx, z);
        else if (pack.layout === 'pond') { ctx.globalAlpha = 0.35; for (let i = 0; i < 160; i++) rect(ctx, z.x + 16 + ((i * 37) % (z.w - 32)), z.y + 10 + ((i * 53) % (z.h - 18)), 2, 1, '#4f7a3a'); }
        else if (pack.layout === 'cave') { for (let i = 0; i < 60; i++) rect(ctx, z.x + 8 + ((i * 41) % (z.w - 16)), z.y + 80 + ((i * 29) % (z.h - 84)), 3, 2, '#6f665e'); }
        else if (pack.layout === 'shop') { ctx.globalAlpha = 0.5; for (let i = 0; i < 60; i++) rect(ctx, z.x + 6 + ((i * 41) % (z.w - 12)), z.y + 70 + ((i * 29) % (z.h - 74)), 2, 1, '#6b4129'); }
        else if (pack.layout === 'lab') { ctx.globalAlpha = 0.4; rect(ctx, z.x, z.y, z.w, z.h, '#1a1020'); }
        else { ctx.globalAlpha = 0.5; for (let i = 0; i < 70; i++) rect(ctx, z.x + 10 + ((i * 41) % (z.w - 20)), z.y + 6 + ((i * 29) % (z.h - 10)), 2, 2, '#c9b28a'); }
        return c;
      });
      this.objs.push(this.add.image(0, 0, k).setOrigin(0).setDepth(2));
    }

    anchors.forEach((a, cell) => {
      if (cell >= capacity(slot)) return;
      const item = slot.items.find((i) => i.cell === cell);
      const def = item && getItemDef(slot.packId, item.itemId);
      const hw = a.tile ? a.tile.w : 48, hh = a.tile ? a.tile.h : 40;
      const hx = a.tile ? a.tile.x : a.x - 24, hy = a.tile ? a.tile.y : a.y - 36;
      const hit = this.add.zone(hx, hy, hw, hh).setOrigin(0).setInteractive({ useHandCursor: isMine || !!item });
      const hl = this.add.rectangle(hx, hy, hw, hh).setOrigin(0).setStrokeStyle(1, 0xfff6c8, 0.9).setDepth(3).setVisible(false);
      hit.on('pointerover', () => hl.setVisible(isMine || !!item));
      hit.on('pointerout', () => hl.setVisible(false));
      hit.on('pointerdown', (ptr) => {
        if (item) bus.emit('farm:item', { ownerId: owner.id, slotIdx: zi, uid: item.uid, x: ptr.x, y: ptr.y });
        else if (isMine) bus.emit('farm:cell', { slotIdx: zi, cell });
      });
      this.objs.push(hit, hl);
      // choosing where to plant: the free spots glow and pulse
      if (!item && isMine && this.placing && this.placing.slotIdx === zi) {
        const glow = this.add.rectangle(hx + 1, hy + 1, hw - 2, hh - 2, 0xfff6c8, 0.25).setOrigin(0).setStrokeStyle(2, 0xf2cf4a, 1).setDepth(4);
        this.tweens.add({ targets: glow, alpha: 0.45, duration: 500, yoyo: true, repeat: -1 });
        this.objs.push(glow);
      }
      if (item) this.itemPos[item.uid] = { x: a.x, y: a.y };
      if (!item || !def) return;

      const chores = choresFor(slot, item, day);
      // fresh compost on this plant: its soil looks dark and crumbly, with bits of green
      if (!item.dead && harvestBonus(slot, item, day) > 0) {
        const t = a.tile || { x: a.x - 16, y: a.y - 12, w: 32, h: 14 };
        const k = `rich:${t.w}x${t.h}`;
        canvasTexture(this, k, () => {
          const c = makeCanvas(t.w, t.h); const ctx = c.getContext('2d');
          ctx.globalAlpha = 0.35; rect(ctx, 1, 1, t.w - 2, t.h - 3, '#2a1a0e'); ctx.globalAlpha = 1;
          for (let i = 0; i < Math.round(t.w * t.h / 30); i++) {
            rect(ctx, 2 + ((i * 37) % Math.max(1, t.w - 4)), 2 + ((i * 53) % Math.max(1, t.h - 6)), 2, 1, i % 5 === 0 ? '#6b8f3a' : i % 2 ? '#3a2414' : '#4a3020');
          }
          return c;
        });
        this.objs.push(this.add.image(t.x, t.y, k).setOrigin(0).setDepth(1));
      }
      if (a.tile && !item.dead && chores.filter((c) => c.def.scope === 'item').every((c) => !c.due)) {
        this.objs.push(this.add.rectangle(a.tile.x + 1, a.tile.y + 1, a.tile.w - 2, a.tile.h - 3, 0x3a2416, 0.28).setOrigin(0).setDepth(1)); // watered soil looks darker
      }
      const { key: tkey, gray, ready } = itemLook(this, slot, item, def);
      const img = this.add.image(a.x, a.y, tkey).setOrigin(0.5, 1).setScale(2).setDepth(10 + a.y / 1000);
      if (gray) img.setAlpha(0.85);
      this.objs.push(img);

      const motion = def.motion || (pack.layout === 'pond' ? 'swim' : pack.layout === 'pasture' ? 'wander' : 'sway');
      if (!item.dead && motion === 'swim') {
        img.setDepth(5);
        this.tweens.add({ targets: img, x: a.x + 18, duration: 2400 + Math.random() * 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', onYoyo: () => img.setFlipX(true), onRepeat: () => img.setFlipX(false) });
      } else if (!item.dead && motion === 'wander') {
        this.tweens.add({ targets: img, x: a.x + (Math.random() < 0.5 ? -10 : 10), duration: 1800 + Math.random() * 1500, yoyo: true, repeat: -1, hold: 800, repeatDelay: 1200, ease: 'Sine.easeInOut', onYoyo: () => img.setFlipX(!img.flipX), onRepeat: () => img.setFlipX(!img.flipX) });
      } else if (!item.dead && motion !== 'none') {
        this.tweens.add({ targets: img, scaleY: 2.06, duration: 1400 + Math.random() * 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      if (item.weeds) {
        [[-10, 0], [9, -2], [0, 3]].forEach(([dx, dy]) => this.objs.push(this.add.image(a.x + dx, a.y + dy, 'weed').setOrigin(0.5, 1).setScale(2).setDepth(11 + a.y / 1000)));
      }
      // status bubble
      let icon = null;
      if (item.dead) icon = null;
      else if (ready) icon = def.harvest.icon ? spriteTexture(this, `hicon:${slot.packId}:${def.id}`, def.harvest.icon) : null;
      else {
        const due = chores.find((c) => c.due && !c.optional); // (compost is never needed, so no bubble for it)
        if (due) icon = due.id === '_weeds' ? 'weed' : spriteTexture(this, `cicon:${slot.packId}:${due.id}`, pack.chores[due.id].icon);
      }
      if (icon && isMine) {
        const by = a.y - (img.height * 2) - 4;
        const b = this.add.image(a.x + 10, by, 'bubble').setOrigin(0.5, 1).setDepth(50);
        const ic = this.add.image(a.x + 10, by - 8, icon).setOrigin(0.5).setDepth(51);
        if (ic.width > 10 || ic.height > 9) ic.setScale(Math.min(10 / ic.width, 9 / ic.height));
        this.tweens.add({ targets: [b, ic], y: '-=2', duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        this.objs.push(b, ic);
        if (ready) b.setTint(0xfff2a8);
      } else if (icon && ready && !isMine) {
        this.objs.push(this.add.image(a.x + 10, a.y - img.height * 2 - 6, icon).setOrigin(0.5).setDepth(51));
      }
    });
    if (isMine && !slot.items.length) labels.push({ x: z.x + z.w / 2, y: z.y + z.h / 2, html: 'Open 🛒 Seeds at the top, or click a spot, to plant your first one', cls: 'zone-hint' });
    setLabels(labels, FARM_W, FARM_H);
  }
}
