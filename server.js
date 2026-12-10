// Petje op petje af – server
// Start: PIN=1234 node server.js   (standaard-PIN: 1234, poort 3000)
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');
const vragenBestand = require('./vragen');

const PORT = process.env.PORT || 3000;
const PIN = process.env.PIN || '1234';
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');

// ---------- vragen (vragen.json) ----------
let vragen = vragenBestand.laad();
const vraagById = id => vragen.find(v => v.id === id) || null;

// ---------- stand (één JSON-bestand) ----------
// activeId: id van de vraag die nu op de telefoons staat (of null)
// fase:     'stemmen' | 'gesloten' | 'onthuld'
// votes:    { [vraagId]: { [voterId]: 'A' | 'B' } }
// onthuld:  [vraagId, ...]  vragen waarvan het antwoord al getoond is (telt mee voor de score)
// spelers:  { [voterId]: naam }
const leeg = () => ({ activeId: null, fase: 'stemmen', votes: {}, onthuld: [], spelers: {} });
let db = leeg();
try { db = { ...db, ...JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) }; } catch {}
if (db.activeId && !vraagById(db.activeId)) db.activeId = null;

let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(DATA_FILE, JSON.stringify(db, null, 2), () => {}), 200);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => {
  clearTimeout(saveTimer);
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
  process.exit(0);
});

function tally(vraagId) {
  const v = Object.values(db.votes[vraagId] || {});
  const a = v.filter(x => x === 'A').length;
  return { a, b: v.length - a, totaal: v.length };
}
const activeVraag = () => vraagById(db.activeId);
const isOnthuld = id => db.onthuld.includes(id);

// Wat elke telefoon ziet. Het juiste antwoord gaat pas mee na de onthulling.
const publicState = () => {
  const v = activeVraag();
  if (!v) return { vraag: null, fase: null, aantal: vragen.length };
  return {
    vraag: { id: v.id, nummer: v.nummer, vraag: v.vraag, a: v.a, b: v.b },
    aantal: vragen.length,
    fase: db.fase,
    onthulling: db.fase === 'onthuld' ? { juist: v.juist, uitleg: v.uitleg, telling: tally(v.id) } : null,
  };
};
const adminState = () => ({
  ...publicState(),
  vragen: vragen.map(v => ({ ...v, telling: tally(v.id), onthuld: isOnthuld(v.id) })),
  scorebord: scorebord(),
  online: online(),
});

function score(voterId) {
  let goed = 0, gespeeld = 0;
  for (const id of db.onthuld) {
    const v = vraagById(id);
    const keuze = (db.votes[id] || {})[voterId];
    if (!v || !keuze) continue;
    gespeeld++;
    if (keuze === v.juist) goed++;
  }
  return { goed, gespeeld };
}

// alle spelers met naam, meeste punten eerst, bij gelijke stand op naam
function scorebord() {
  const actief = activeVraag();
  return Object.entries(db.spelers)
    .map(([id, naam]) => ({
      naam, ...score(id),
      gestemd: !!(actief && (db.votes[actief.id] || {})[id]),
    }))
    .sort((x, y) => y.goed - x.goed || x.naam.localeCompare(y.naam, 'nl'));
}
const online = () => new Set([...io.sockets.sockets.values()].map(s => s.data.voterId).filter(Boolean)).size;
const schoneNaam = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 30);

// ---------- http ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_, res) => res.send('ok'));
app.get('/regie', (_, res) => res.sendFile(path.join(__dirname, 'public', 'regie.html')));

const auth = (req, res, next) =>
  req.get('x-pin') === PIN ? next() : res.status(401).json({ error: 'Onjuiste pincode' });

app.post('/api/login', (req, res) => res.json({ ok: req.body.pin === PIN }));
app.get('/api/stand', auth, (_, res) => res.json(adminState()));

// vragen.json opnieuw inlezen zonder herstart (na het toevoegen van vragen)
app.post('/api/vragen/herlaad', auth, (_, res) => {
  try {
    vragen = vragenBestand.laad();
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  if (db.activeId && !vraagById(db.activeId)) db.activeId = null;
  save(); broadcastAll();
  res.json({ ok: true, aantal: vragen.length });
});

// nieuwe ronde: alle stemmen en onthullingen wissen
app.post('/api/reset', auth, (_, res) => {
  db = { ...leeg(), spelers: db.spelers }; // namen blijven, scores gaan terug naar 0
  save(); broadcastAll();
  res.json({ ok: true });
});

// ---------- realtime ----------
const server = http.createServer(app);
const io = new Server(server);

function broadcastAdmin() { io.to('regie').emit('admin', adminState()); }
function broadcastAll() {
  io.emit('state', publicState());
  broadcastAdmin();
}

io.on('connection', socket => {
  socket.emit('state', publicState());

  // speler meldt zich met een naam (ook na herladen, met dezelfde voterId)
  socket.on('join', ({ voterId, naam } = {}, cb) => {
    naam = schoneNaam(naam);
    if (!voterId || !naam) return cb && cb({ ok: false, reden: 'Vul je naam in' });
    voterId = String(voterId).slice(0, 64);
    const bezet = Object.entries(db.spelers).some(([id, n]) => id !== voterId && n.toLowerCase() === naam.toLowerCase());
    if (bezet) return cb && cb({ ok: false, reden: 'Die naam is al in gebruik, kies een andere' });
    db.spelers[voterId] = naam;
    socket.data.voterId = voterId;
    save(); broadcastAdmin();
    cb && cb({ ok: true, naam });
  });
  socket.on('disconnect', () => { if (socket.data.voterId) broadcastAdmin(); });

  socket.on('join-regie', (pin, cb) => {
    if (pin !== PIN) return cb && cb(false);
    socket.join('regie');
    socket.data.regie = true;
    cb && cb(true);
    socket.emit('admin', adminState());
  });

  // presentator zet een vraag klaar → stemmen gaat open (of meteen onthuld als dat al eerder gebeurde)
  socket.on('activate', id => {
    if (!socket.data.regie || !vraagById(id)) return;
    db.activeId = id;
    db.fase = isOnthuld(id) ? 'onthuld' : 'stemmen';
    save(); broadcastAll();
  });

  socket.on('fase', fase => {
    if (!socket.data.regie || !db.activeId || !['stemmen', 'gesloten', 'onthuld'].includes(fase)) return;
    db.fase = fase;
    if (fase === 'onthuld' && !isOnthuld(db.activeId)) db.onthuld.push(db.activeId);
    if (fase !== 'onthuld') db.onthuld = db.onthuld.filter(x => x !== db.activeId);
    save(); broadcastAll();
  });

  socket.on('deactivate', () => {
    if (!socket.data.regie) return;
    db.activeId = null; db.fase = 'stemmen';
    save(); broadcastAll();
  });

  // stemmer kiest; alleen geldig voor de vraag die nú actief is en zolang het stemmen open is
  socket.on('vote', ({ voterId, vraagId, keuze } = {}, cb) => {
    const ok = db.activeId && db.fase === 'stemmen' && vraagId === db.activeId && voterId &&
      db.spelers[voterId] && (keuze === 'A' || keuze === 'B');
    if (!ok) return cb && cb({ ok: false, reden: 'Stemmen is gesloten of de vraag is gewisseld' });
    (db.votes[vraagId] ||= {})[String(voterId).slice(0, 64)] = keuze;
    save(); broadcastAdmin();
    cb && cb({ ok: true });
  });

  socket.on('my-vote', ({ voterId, vraagId } = {}, cb) => {
    cb && cb({ keuze: (db.votes[vraagId] || {})[voterId] || null });
  });
});

server.listen(PORT, () => {
  console.log(`Petje op petje af draait op http://localhost:${PORT}  (${vragen.length} vragen)`);
  console.log(`  stemmers: /        presentator: /regie  (PIN ${PIN === '1234' ? '1234 – wijzig met PIN=...' : 'ingesteld'})`);
});
