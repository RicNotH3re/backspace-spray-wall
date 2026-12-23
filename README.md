# Backspace spray wall

A phone-first website for one spray wall. Climbers look at climbs on a photo of the wall, set new ones, and log their sends. After a reset, the owner uploads a photo and the site finds the holds.

- **Going live:** follow [SETUP.md](SETUP.md).
- **How it is meant to work:** [the design](docs/superpowers/specs/2026-12-23-spray-wall-design.md).

## Trying it on a computer

```bash
npm install
npx vite --mode demo
```

This opens a made-up wall that needs no accounts. Add `?as=owner`, `?as=jas` or `?as=wei` to the address to be one of its people.

## Tests

```bash
npm test        # climbing rules, database rules, hold finding
npm run e2e     # every screen, on a phone-sized browser
```

The database tests run the real rules from `supabase/migrations` in a real Postgres engine, and never touch the live site.

## Licence

[AGPL-3.0](LICENSE), because the model that finds holds is. The Backspace name, logo and drawings belong to the gym and are not part of that licence. See [public/models](public/models/README.md) for the models. Numbers in the handwriting are Covered By Your Grace by Kimberly Geswein, and the text is Poppins, both under the SIL Open Font License.
