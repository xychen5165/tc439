// Make an invite code for one teammate.
//   node scripts/make-invite.mjs "Their name"
// Prints the code (send it to them privately) and a line to paste into src/invites.js.
// The code itself is never written to any file.
import { randomInt, createHash } from 'node:crypto';

const name = process.argv.slice(2).join(' ').trim();
if (!name) {
  console.error('Usage: node scripts/make-invite.mjs "Their name"');
  process.exit(1);
}
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I, so codes are easy to read aloud
const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const code = `TC439-${part()}-${part()}-${part()}`;
const hash = createHash('sha256').update(code.replace(/[^A-Z0-9]/g, '')).digest('hex');

console.log(`\nInvite code for ${name} (send this privately):\n\n    ${code}\n`);
console.log('Paste this line into INVITES in src/invites.js:\n');
console.log(`  { name: ${JSON.stringify(name)}, hash: '${hash}' },\n`);
