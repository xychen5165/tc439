// Turn our hand-drawn canvases into Phaser textures (cached by key).
import { renderSheet, FRAMES, CHAR_W, CHAR_H } from '../character.js';
import { spriteCanvas } from '../pixel.js';

export function hashOf(obj) {
  const s = JSON.stringify(obj);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function canvasTexture(scene, key, makeCanvas) {
  if (scene.textures.exists(key)) return key;
  scene.textures.addCanvas(key, makeCanvas());
  return key;
}

export function replaceCanvasTexture(scene, key, canvas) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
  return key;
}

/** Sprite sheet for a player; frames are named like "sitB0", "sitB1". */
export function charTexture(scene, player) {
  const key = `char:${player.id}:${hashOf(player.look)}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.addCanvas(key, renderSheet(player.look));
  FRAMES.forEach(([name], i) => {
    for (let f = 0; f < 2; f++) tex.add(`${name}${f}`, 0, (i * 2 + f) * CHAR_W, 0, CHAR_W, CHAR_H);
  });
  return key;
}

export function spriteTexture(scene, key, sprite, opts) {
  return canvasTexture(scene, key, () => spriteCanvas(sprite, opts));
}
