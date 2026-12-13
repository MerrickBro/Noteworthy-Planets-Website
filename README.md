# Noteworthy Planets Website

My code.org app in website form. Used to publish discovered planets from the game, "No Man's Sky".

## Planet API

Planets are stored in Cloudflare D1 (`noteworthy-planets`) and served by `src/worker.js`. Everything else is static from `public/`.

| Route | What it does |
| --- | --- |
| `GET /api/planets` | All visible planets |
| `GET /api/planets/:id` | One planet |
| `POST /api/planets` | Post a planet (5 per hour per visitor) |
| `POST /api/images` | Upload a planet picture (signed in, raw JPEG/PNG/WebP/GIF body, 500 KB max, 20 per hour). Returns `/images/:id` to use as a planet's `image` |
| `PUT /api/planets/:id/image` | Change a planet's picture, poster's account only. Body: `{"image": "/images/12"}` or an https link |
| `GET /images/:id` | Uploaded picture, stored in D1 |
| `GET /api/posters` | Poster leaderboard |
| `POST /api/planets/:id/report` | Report a planet (signed in, one report per account per planet) |
| `/api/admin/*` | Reports, planets and comments for the admin page, signed-in admins only |
| `GET /api/featured` | Planet of the week |
| `PUT /api/featured` | Pick the planet of the week, admins only. Body: `{"planet_id": 13}`, optional `"week": "2026-12-14"` to schedule ahead |
| `DELETE /api/featured` | Clear a pick, admins only. Optional `?week=2026-12-14` |

Pictures can be an uploaded file or a pasted https link. The site shrinks uploads to 1600px and under 500 KB before sending. Uploads not used by a post within a day are removed, and a replaced picture is deleted.

Dropdown choices live in `public/data/options.json` and the Worker only accepts values from it.

Weeks start Monday 00:00 UTC. With no pick for the current week, the site picks a visible planet automatically, so it changes every Monday on its own. Pick one from the Planets tab of the admin page.

## Admin

The admin page is `/admin.html`. Admins are accounts listed in the `admins` table. To make an account an admin, sign in on the admin page and enter the `ADMIN_KEY` secret once (`npx wrangler secret put ADMIN_KEY`). Deleting a planet or comment hides it and can be undone from the same page.

Run locally: `npx wrangler d1 migrations apply noteworthy-planets --local` then `npx wrangler dev`
