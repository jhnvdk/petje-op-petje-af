// Laadt en controleert de vragen uit vragen.json (of VRAGEN_FILE).
const fs = require('fs');
const path = require('path');

const VRAGEN_FILE = process.env.VRAGEN_FILE || path.join(__dirname, 'vragen.json');

function laad() {
  const lijst = JSON.parse(fs.readFileSync(VRAGEN_FILE, 'utf8'));
  if (!Array.isArray(lijst) || !lijst.length) throw new Error(`${VRAGEN_FILE}: verwacht een lijst met minstens één vraag`);
  const ids = new Set();
  lijst.forEach((v, i) => {
    const waar = `${path.basename(VRAGEN_FILE)}, vraag ${i + 1}`;
    for (const veld of ['id', 'vraag', 'a', 'b', 'juist', 'uitleg']) {
      if (typeof v[veld] !== 'string' || !v[veld].trim()) throw new Error(`${waar}: veld "${veld}" ontbreekt of is leeg`);
    }
    if (!/^[a-z0-9_-]+$/i.test(v.id)) throw new Error(`${waar}: id mag alleen letters, cijfers, - en _ bevatten`);
    v.juist = v.juist.trim().toUpperCase();
    if (v.juist !== 'A' && v.juist !== 'B') throw new Error(`${waar}: "juist" moet "A" of "B" zijn`);
    if (ids.has(v.id)) throw new Error(`${waar}: id "${v.id}" komt dubbel voor`);
    ids.add(v.id);
    v.nummer = i + 1;
  });
  return lijst;
}

module.exports = { laad, VRAGEN_FILE };
