# Noteworthy Planets Website

My code.org app in website form. Used to publish discovered planets from the game, "No Man's Sky".

## Planet API

Planets are stored in Cloudflare D1 (`noteworthy-planets`) and served by `src/worker.js`. Everything else is static from `public/`.

| Route | What it does |
| --- | --- |
| `GET /api/planets` | All visible planets |
| `GET /api/planets/:id` | One planet |
| `POST /api/planets` | Post a planet (5 per hour per visitor) |
| `GET /api/posters` | Poster leaderboard |
| `DELETE /api/planets/:id` | Hide a planet, needs the `x-admin-key` header |
| `GET /api/featured` | Planet of the week |
| `PUT /api/featured` | Pick the planet of the week, needs `x-admin-key`. Body: `{"planet_id": 13}`, optional `"week": "2026-12-14"` to schedule ahead |
| `DELETE /api/featured` | Clear a pick, needs `x-admin-key`. Optional `?week=2026-12-14` |

Dropdown choices live in `public/data/options.json` and the Worker only accepts values from it.

Weeks start Monday 00:00 UTC. With no pick for the current week, the site picks a visible planet automatically, so it changes every Monday on its own.

Pick a planet of the week:

```
curl -X PUT https://noteworthyplanets.merrickbro.org/api/featured -H "x-admin-key: YOUR_KEY" -d "{\"planet_id\": 13}"
```

Set the admin key once: `npx wrangler secret put ADMIN_KEY`

Run locally: `npx wrangler d1 migrations apply noteworthy-planets --local` then `npx wrangler dev`
