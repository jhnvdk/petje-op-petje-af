# Petje op petje af

Een quiz voor op een avond of in de uitzending: de presentator stelt een vraag met twee antwoorden en de stemmers kiezen met hun telefoon 🧢 **petje op** (antwoord A) of 🧢 **petje af** (antwoord B). Daarna onthult de presentator het juiste antwoord met uitleg, en ziet iedereen of hij goed zat. De presentator houdt een scorebord bij van alle spelers.

- **`/`**: de spelerspagina. Je vult eerst je naam in, daarna zie je de actieve vraag en de twee antwoorden. Na de onthulling zie je het juiste antwoord, de uitleg, hoe er gestemd is en of je goed zat. De totaalscore staat niet op de telefoons.
- **`/regie`**: de presentatorpagina, achter een pincode. Hier zet je een vraag klaar, zie je de stemmen live binnenkomen, sluit je het stemmen, onthul je het antwoord en ga je naar de volgende vraag. Het **scorebord** toont alle spelers met hun punten, hoeveel er online zijn en wie de actieve vraag al beantwoord heeft.

## Spelers en scorebord

- Elke speler kiest bij binnenkomst een naam. Een naam kan maar één keer voorkomen (hoofdletters tellen niet).
- De telefoon onthoudt de naam, dus na herladen speel je gewoon verder. Met **wijzig** kies je een andere naam; je punten blijven.
- Je krijgt één punt per goed antwoord, op het moment dat de presentator het antwoord onthult.
- **Nieuwe ronde** zet alle scores op 0. De spelers blijven in de lijst staan.

## Vragen toevoegen

Alle vragen staan in [`vragen.json`](vragen.json). Een vraag ziet er zo uit:

```json
{
  "id": "bottas-fietsen",
  "vraag": "Wat heeft Valtteri Bottas dit jaar waarschijnlijk meer gedaan?",
  "a": "Meer kilometers gefietst dan gereden tijdens alle F1-races en sprintraces samen.",
  "b": "Meer kilometers gereden tijdens F1-races en sprintraces dan gefietst.",
  "juist": "A",
  "uitleg": "Een volledig F1-seizoen inclusief sprintraces is ongeveer 7.600 km. ..."
}
```

- `a` is het antwoord bij **petje op**, `b` het antwoord bij **petje af**.
- `juist` is `"A"` of `"B"`.
- `id` is een unieke korte naam (letters, cijfers, `-` en `_`). Stemmen worden bij dit id bewaard, dus verander het niet midden in een quiz.
- De volgorde in het bestand is de volgorde van de quiz.
- Controleer het bestand met `npm run check`. Draait de server al, tik dan in `/regie` op **vragen.json herladen**.

Het juiste antwoord en de uitleg gaan pas naar de telefoons als je op **Onthul antwoord** tikt, dus spieken in de broncode van de pagina kan niet.

## Verloop

1. Tik in `/regie` op **Start met vraag 1** (of **Activeer** bij een vraag). Elke telefoon springt direct naar die vraag en het stemmen gaat open.
2. Spelers kiezen petje op of petje af. Zolang het stemmen open is, mogen ze wisselen. Elke telefoon heeft één stem per vraag.
3. **Stemmen sluiten** (optioneel), dan **Onthul antwoord**. De telefoons tonen het juiste antwoord, de uitleg, de verdeling en of je goed zat, en het scorebord in `/regie` wordt bijgewerkt.
4. **Volgende: vraag 2 →**. Met **Nieuwe ronde** wis je alle stemmen en scores en begin je opnieuw.

De stand wordt bewaard in `data.json` en blijft bewaard als de server herstart.

## Lokaal draaien

```bash
npm install
PIN=4821 npm start          # standaard-PIN is 1234, poort 3000
```

Telefoons die op hetzelfde wifi-netwerk zitten, kunnen dan naar `http://<ip-van-je-laptop>:3000`.

## Online zetten

Net als de grappen-app draait dit op elke Node-host met WebSockets (Render, Railway, Fly.io, een eigen VPS).

- **Start-commando:** `npm start`
- **Omgevingsvariabelen:** `PIN` (verplicht wijzigen) en optioneel `PORT`, `DATA_FILE` en `VRAGEN_FILE`

### Fly.io (aanbevolen)

`fly.toml` staat klaar: regio Amsterdam, één machine die altijd aan staat, een volume op `/data` en een health check op `/health`.

```bash
brew install flyctl
fly auth login
fly apps create petje-op-petje-af         # of een andere naam, pas dan 'app' in fly.toml aan
fly volumes create petje_data --region ams --size 1
fly secrets set PIN=<eigen-pincode>
fly deploy --ha=false                     # precies één machine (de stand staat in het geheugen)
```

Daarna draait de app op `https://petje-op-petje-af.fly.dev`. Nieuwe vragen in `vragen.json` komen online met een nieuwe `fly deploy`.

### Docker

```bash
docker build -t petje-op-petje-af .
docker run -p 3000:3000 -e PIN=4821 -v petje-data:/data petje-op-petje-af
```
