# Enrichment services catalogue

Services usable with the **enrichment field** (`docs/FORMULA-FUNCTIONS.md`
§11–12): the field's `urlTemplate` gets `{input}` substituted with the
URL-encoded result of the input formula, the JSON response is stored with
provenance, and `resultPath` keeps just the part you want.

**Read §7 (key handling) before configuring anything that needs an API key.**

> **Verification status:** compiled from documentation knowledge (early 2026);
> the development environment cannot reach arbitrary hosts, so none of these
> were live-tested from here. Each row must be smoke-tested once during the
> live verification pass — endpoints move (see the BAN note below, which is
> exactly such a move).

## 1. Addresses & geocoding

The category the enrichment field was built for (legacy's 70 `addressInfo*`
functions). The BAL validator you used (adresse.data.gouv.fr/outils/validateur-bal)
is the *file-level* checker for Base Adresse Locale publishing; the row-level
equivalent for enrichment is the BAN geocoding API below.

| Service | Coverage | Key | Config |
| --- | --- | --- | --- |
| **BAN — Base Adresse Nationale** | FR only, but the best there is for FR: returns the normalised label, citycode (INSEE), postcode, coordinates and a match score | no | url `https://api-adresse.data.gouv.fr/search/?q={input}&limit=1` · resultPath `features.0` |
| BAN reverse | FR, lat/lon → address | no | url `https://api-adresse.data.gouv.fr/reverse/?lon={lon}&lat={lat}` — named inputs, §6 |
| **Nominatim (OpenStreetMap)** | worldwide | no, but strict usage policy: max 1 req/s, attribution, a real User-Agent/Referer required — fine for small workspaces, not for bulk | url `https://nominatim.openstreetmap.org/search?q={input}&format=jsonv2&limit=1` · resultPath `0` |
| Photon (Komoot) | worldwide, OSM-based, more liberal than Nominatim | no | url `https://photon.komoot.io/api/?q={input}&limit=1` · resultPath `features.0` |
| OpenCage | worldwide (what legacy used) | **yes** | url `https://api.opencagedata.com/geocode/v1/json?q={input}&key={secret:OPENCAGE}&limit=1` · resultPath `results.0` |
| Zippopotam | postcode → city, ~60 countries | no | url `https://api.zippopotam.us/fr/{input}` · resultPath `places.0` |
| geo.api.gouv.fr | FR communes/départements/régions reference | no | url `https://geo.api.gouv.fr/communes?codePostal={input}&fields=nom,code,population` · resultPath `0` |

Notes:
- **BAN migration**: the address API is being folded into IGN's Géoplateforme
  (`data.geopf.fr/geocodage/search?q=…`). As of early 2026 the historic
  `api-adresse.data.gouv.fr` domain still answered; verify which one to
  standardise on when testing, and prefer the Géoplateforme URL if both work.
- **Self-hosting for sovereignty**: BAN's geocoder (addok), Nominatim and
  Photon are all self-hostable — an enrichment URL pointing at your own
  instance changes nothing else.

## 2. Companies & VAT

Directly relevant to the invoicing/accounting positioning.

| Service | Coverage | Key | Config |
| --- | --- | --- | --- |
| **recherche-entreprises.api.gouv.fr** | FR SIRENE full-text: name/SIREN/SIRET → legal name, NAF, address, staff size, status | no | url `https://recherche-entreprises.api.gouv.fr/search?q={input}&per_page=1` · resultPath `results.0` |
| **VIES (EU VAT validation)** | EU-wide VAT number validity + registered name/address | no | url `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/{country}/vat/{vat}` — named inputs, ready-to-paste config in §6 |
| API Sirene (INSEE) | FR, authoritative SIRENE | **yes** (free, registration) | headers `{"Authorization": "Bearer {secret:INSEE_KEY}"}` — see §7 |
| OpenCorporates | worldwide company registries | **yes** | url `https://api.opencorporates.com/v0.4/companies/search?q={input}&api_token={secret:OPENCORP}` |
| UK Companies House | UK | **yes** | headers `{"Authorization": "Basic {secret:CH_KEY}"}` — see §7 |
| annuaire-entreprises.data.gouv.fr | FR, the human-facing sibling of recherche-entreprises | no | same API underneath — use recherche-entreprises |

## 3. Finance & banking

| Service | Coverage | Key | Config |
| --- | --- | --- | --- |
| **Frankfurter (ECB rates)** | EUR-based daily FX, historical too | no | url `https://api.frankfurter.dev/v1/latest?base=EUR&symbols={input}` · resultPath `rates` — pairs with the finance functions; self-hostable, data is the ECB reference feed |
| openiban | IBAN validation + bank name/BIC (DE/AT/NL/BE/… bank data) | no | url `https://openiban.com/validate/{input}?getBIC=true&validateBankCode=true` |
| CoinGecko | crypto spot prices | no (free tier) | url `https://api.coingecko.com/api/v3/simple/price?ids={input}&vs_currencies=eur` |
| abstractapi / apilayer FX & IBAN | commercial alternatives, non-sovereign | **yes** | `…&access_key={secret:APILAYER}` — see §7 |

Determinism note: an FX-rate enrichment is a **snapshot with provenance**
(`fetchedAt` says which day's rate you stored) — that is the intended
behaviour, and exactly why rates must not be a formula function.

## 4. Products & references

| Service | Coverage | Key | Config |
| --- | --- | --- | --- |
| **Open Food Facts** | EAN/barcode → product name, brand, nutrition | no | url `https://world.openfoodfacts.org/api/v2/product/{input}.json` · resultPath `product` — pairs with the existing barcode field |
| Open Library | ISBN → title, authors, pages | no | url `https://openlibrary.org/isbn/{input}.json` |
| Google Books | ISBN/queries | no (limited) | url `https://www.googleapis.com/books/v1/volumes?q=isbn:{input}` · resultPath `items.0.volumeInfo` |
| Wikidata / Wikipedia REST | entity summaries in 300 languages | no | url `https://fr.wikipedia.org/api/rest_v1/page/summary/{input}` · resultPath `extract` |
| restcountries | country code/name → capital, currency, languages, flag | no | url `https://restcountries.com/v3.1/alpha/{input}` · resultPath `0` |

## 5. Dates, weather, environment

| Service | Coverage | Key | Config |
| --- | --- | --- | --- |
| **Nager.Date public holidays** | worldwide, per country/year | no | url `https://date.nager.at/api/v3/PublicHolidays/{year}/{country}` with named inputs (§6) `year: year(today())`, `country: {{f-country}}` — **feeds `workdays(from, to, holidays)` directly**: `workdays({{f-start}}, {{f-end}}, pluck(getfield({{f-holidays}}, "value"), "date"))` |
| calendrier.api.gouv.fr | FR jours fériés (incl. Alsace-Moselle) | no | url `https://calendrier.api.gouv.fr/jours-feries/metropole/{input}.json` (input = year) |
| **Open-Meteo** | worldwide forecast + historical weather, generous free use, self-hostable | no | url `https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&daily=temperature_2m_max` — named inputs, §6 |
| Open-Meteo air quality | worldwide AQI | no | same family |

The holidays row is the flagship combo: one enrichment field on a "Year
settings" table plus the existing `workdays()` function gives correct
business-day maths for any country, with zero hardcoded calendars.

## 6. Templates with several values: named inputs

`config.inputs` maps placeholder names to formulas; each `{name}` in the
template is substituted with its own URL-encoded value. (One composed
`{input}` cannot do this: encoding would turn the `/` between path segments
into `%2F` and 404 every path-style API — which is why named inputs exist.)

VIES, ready to paste:

```json
{
  "urlTemplate": "https://ec.europa.eu/taxation_customs/vies/rest-api/ms/{country}/vat/{vat}",
  "inputs": {
    "country": { "formula": "left({{f-vat}}, 2)" },
    "vat":     { "formula": "mid({{f-vat}}, 3, 20)" }
  }
}
```

Reverse geocoding / weather use `{lat}`/`{lon}` the same way. Nothing fetches
while ANY input is blank — a partial URL would fetch garbage and cache it.

## 7. API keys: the workspace credential store

Never paste a key into `urlTemplate` — it would travel into app exports,
templates, config history and the certification digest (the exact leak legacy
had with its shared OpenCage key). Instead:

1. Workspace settings → **API credentials** → add a named secret, e.g.
   `OPENCAGE`. Stored AES-256-GCM-encrypted; no route ever returns it —
   the UI shows `••••` plus the last 4 characters, and "rotate" overwrites
   in place so configs keep working.
2. Reference it from the field config as `{secret:NAME}`:

```json
{
  "urlTemplate": "https://api.opencagedata.com/geocode/v1/json?q={input}&key={secret:OPENCAGE}",
  "headers": { "Authorization": "Bearer {secret:INSEE_KEY}" }
}
```

References resolve server-side at fetch time only. Auth headers are sent to
the original host exclusively — a cross-host redirect gets the bare request,
so a misbehaving source cannot bounce the key elsewhere. A missing credential
name stores a visible error on the cell instead of fetching a URL containing
the literal placeholder.

This unlocks the header-auth rows above (INSEE Sirene, UK Companies House)
and query-key services (OpenCage, apilayer). **apilayer.com** deserves its own
note: it is a marketplace of ~100 APIs under one key (FX, phone/email
validation, IBAN, geocoding…) — convenient, US-hosted, non-sovereign; treat it
as the fallback when no keyless/EU option exists, not the default.

### Multiple keys & rate limits

A credential can hold **several keys for the same service** plus an allowance
(`max` uses per key per window). Each enrichment fetch draws exactly one slot
on one key:

- **spill** (default): key 1 carries the steady load; keys 2, 3… absorb
  bursts — right when extra keys are "backup quota";
- **round-robin**: load spreads evenly across keys — right when the provider
  watches per-key usage patterns.

When every key's window is full, requests **queue** (FIFO per credential,
bounded at 30 s) instead of failing — a 200-row import trickles through at the
configured pace rather than producing 150 rate-limit errors. A request that
outwaits the cap stores a retryable error on its cell and is picked up by the
next write or recalculation. Counting uses the shared limiter: with
`REDIS_URL` the windows are enforced across all API instances; without it,
per-process (the same caveat as every in-memory limit).

Respecting published limits this way is also simply good citizenship toward
the free public APIs above — Nominatim's 1 req/s policy, configured as
`max 1 / 1s`, is enforced by the platform instead of by hope.

Ops notes: `CREDENTIALS_SECRET` in the server environment encrypts the store
(falls back to `BETTER_AUTH_SECRET` — set it separately in production, or
rotating the auth secret breaks stored credentials). Workspace purge deletes
credentials first. The per-app **SMTP password** is encrypted at rest with the
same key since migration 0025; rows saved before then hold plaintext and are
re-encrypted on their next save.

## 8. Sovereignty shortlist

For the "everything on FR/EU public infrastructure" story: BAN/Géoplateforme +
geo.api.gouv.fr (addresses, geography), recherche-entreprises + VIES
(companies, VAT), calendrier.api.gouv.fr (holidays), Frankfurter/ECB (FX),
and self-hosted Nominatim/Photon/Open-Meteo where worldwide coverage is
needed. Every one of them keyless and self-hostable or state-operated.
