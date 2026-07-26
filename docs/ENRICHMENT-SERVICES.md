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
| OpenCage | worldwide (what legacy used) | **yes** | url `https://api.opencagedata.com/geocode/v1/json?q={input}&key=…&limit=1` · resultPath `results.0` |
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
| API Sirene (INSEE) | FR, authoritative SIRENE | **yes** (free, registration) | header-auth — needs §7 |
| OpenCorporates | worldwide company registries | **yes** | url `https://api.opencorporates.com/v0.4/companies/search?q={input}&api_token=…` |
| UK Companies House | UK | **yes** | header-auth — needs §7 |
| annuaire-entreprises.data.gouv.fr | FR, the human-facing sibling of recherche-entreprises | no | same API underneath — use recherche-entreprises |

## 3. Finance & banking

| Service | Coverage | Key | Config |
| --- | --- | --- | --- |
| **Frankfurter (ECB rates)** | EUR-based daily FX, historical too | no | url `https://api.frankfurter.dev/v1/latest?base=EUR&symbols={input}` · resultPath `rates` — pairs with the finance functions; self-hostable, data is the ECB reference feed |
| openiban | IBAN validation + bank name/BIC (DE/AT/NL/BE/… bank data) | no | url `https://openiban.com/validate/{input}?getBIC=true&validateBankCode=true` |
| CoinGecko | crypto spot prices | no (free tier) | url `https://api.coingecko.com/api/v3/simple/price?ids={input}&vs_currencies=eur` |
| abstractapi / apilayer FX & IBAN | commercial alternatives | **yes** | query-param keys — read §7 first |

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

## 7. API keys — read before configuring a keyed service

The enrichment field has **no secret storage yet**. A key pasted into
`urlTemplate` is part of the field's config, which means it travels into **app
exports, templates, config history and the certification digest** — the exact
leak legacy had with its shared OpenCage key. Until the workspace-connector
credential reference lands (the planned follow-up):

- prefer the keyless services above — the FR/EU public ones cover the main
  address/company/VAT/holiday needs entirely without keys;
- if a keyed service is unavoidable, use a key that is restricted (per-referrer
  quota, revocable) and treat it as semi-public;
- header-based auth (INSEE Sirene, Companies House) is not possible at all yet.

## 8. Sovereignty shortlist

For the "everything on FR/EU public infrastructure" story: BAN/Géoplateforme +
geo.api.gouv.fr (addresses, geography), recherche-entreprises + VIES
(companies, VAT), calendrier.api.gouv.fr (holidays), Frankfurter/ECB (FX),
and self-hosted Nominatim/Photon/Open-Meteo where worldwide coverage is
needed. Every one of them keyless and self-hostable or state-operated.
