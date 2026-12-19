# Athens property map

## Purpose

A shared map for a group searching the Municipality of Athens for one property. To start one, open the site's address and choose **Create a map**. The new map gets its own link, which ends in `#` and a random id. To work on the map with others, share that link. Each map keeps its own notes and verdicts, and anyone with its link can see and change them.

When you create a map, a dialog shows its deletion link once. Anyone who opens that link can delete the map, so keep it private, for example in a password manager. The server keeps only a hash of the token at the end of the link, so it can't show you the link again. To delete the map, open the deletion link and confirm. The page removes the token from the address bar as it loads, so if you cancel, you can still share the map's address safely. Deleting removes the map with all its notes and verdicts, for everyone. Anyone who opens the map's link afterwards sees "No map at this link".

Maps created before deletion links came with a deletion token instead. To build their deletion link, add `/delete/` and the token to the end of the map's link, for example `https://kinimap.va-da.workers.dev/#<id>/delete/<token>`.

A map opens with every candidate parcel outlined in blue on a grey street map. To see aerial imagery instead, choose Satellite at the top right. Anyone with the link can add notes to a parcel or drop a note anywhere on the map. A note dropped on the map starts a thread at that spot: to add more notes and photos to it, choose its pin, then add a note as you would on a parcel. On a touch screen, a tap within 22 pixels of a pin's centre opens the nearest pin, so you can hit a small pin with a fingertip. To drop a separate note closer than that to a pin, zoom in until the two spots are further apart on screen. A pin with more than one note shows how many it holds. Each visitor gets their own colour, shown next to their notes, so you can see who wrote what. A pin takes the colour of whoever started its thread. When a thread loses its last note, its pin leaves the map. A popup opens in the middle of the screen, or as a drawer along the bottom on a phone, and the map centres on the point you clicked behind it. The map doesn't respond until you close the popup. To close it, choose its × button at the top right, press `Escape`, or click anywhere outside it. On a phone, you can also swipe the drawer down. A swipe that starts on a list of notes long enough to scroll scrolls the list instead, so swipe from the handle or the parcel details. While the popup holds text you haven't saved, `Escape`, an outside click, and a swipe leave it open, so close it with its × button instead. A parcel's notes scroll inside the popup, so the popup doesn't grow as notes are added. On a phone, while the keyboard is open, the drawer shrinks to fit above it, with its × button in view, and its notes scroll in the space left.

If the parcels don't load, a banner at the top asks you to check your connection and reload the page. If the map can't check for updates, a banner shows the error until the next check works. To hide it sooner, choose its × button.

A note can carry up to 6 photos, with or without text. To attach photos, choose the picture button under the note box and pick one or more images. On a phone, the camera button next to it opens the camera, so you can take a photo in place. Take more photos the same way to add them to the note. The photos show above the box until you add the note, and the × on a photo removes it. Before uploading, your browser redraws each photo as a JPEG at most 1,600 px on its long side. This keeps it under the 1 MB limit and removes its location and other metadata. Your browser also makes a small preview of each photo, 360 px on its long side. The server refuses a photo that isn't a JPEG under 1 MB, and a preview that isn't a JPEG under 100 KB. A map holds at most 300 photos, so delete notes with photos you no longer need to make room. The whole site also holds at most 9,000 photos and takes a limited number of photo uploads each day. When the site reaches either limit, adding photos fails with a message until people delete photos or the next day starts, at midnight UTC. The photos in a note show only as previews, so opening a note downloads little. To see a photo full size, choose it. The viewer opens over the map and loads the full photo, along with the photos just before and after it, so the arrows show them without a wait. If the note has more than one photo, choose the arrows or press the Left and Right arrow keys to move between them. To close the viewer and go back to the popup, choose its × button, press `Escape`, or click outside the photo. You can edit a photo note's text, but to change its photos, delete the note and add a new one. Deleting a note or a map deletes its photos.

To record the group's call on a parcel, open it and choose YES, MAYBE, or NO. The parcel is then outlined in green, dashed amber, or red, and filled faint green, with amber dots, or faint red. A parcel without a verdict keeps its solid blue outline. The latest choice wins for everyone. To clear it, click the highlighted button again. The **Parcels** panel at the bottom left counts the parcels for each verdict and every note on the map, whether dropped on a spot or attached to a parcel. To hide the parcels with one verdict, such as NO, choose that row in the panel, and choose it again to show them. The filter applies only in your browser and resets when you reload the page. A parcel whose verdict changes to a hidden one leaves the map. A KAEK search for a hidden parcel shows its verdict again.

To narrow the parcels further, use the controls under the verdict rows. The panel's header shows how many parcels are on the map, such as **147 of 1,247**, even while the panel is closed. The verdict counts include only the parcels that pass these controls.

The **Area, m²** and **Use** rows each keep the parcels that match any value you pick in them. **Any** turns a row off, and picking every value is the same as **Any**.

- **Area, m²** keeps parcels whose area falls in the ranges you pick. A range includes its lower bound, so a parcel of exactly 300 m² falls in 300–1,000.
- **Use** keeps parcels with the listed main uses you pick: **Office** is "Τράπεζα – Γραφείο – Επιχείρηση", **Retail** is "Εμπόριο", and **Hotel & dining** is "Ξενοδοχείο – Εστιατόριο".

Under **Only show parcels**, a parcel must match every switch you turn on, as well as the area and use rows. Next to each switch is the number of parcels the map would show with it on. A switch that would leave no parcels is greyed out.

- **With notes** keeps parcels with at least one note.
- **With photos** keeps parcels with at least one photo in their notes. It also hides the pins on the map with no photos in their notes.
- **Not divided into units** keeps parcels with no horizontal and no vertical properties registered. They can still have more than one co-owner.
- **Changed since your last visit** keeps parcels whose notes or verdict someone else changed since you last had this map open in this browser. It also hides the pins on the map whose notes nobody else changed in that time. Your own changes never count. Your last visit is when your open map last checked for updates, which it does every 10 seconds while its tab is showing, so on your first visit to a map the switch is greyed out. A deleted note doesn't count, and verdicts set before this switch existed don't count either.

Like the verdict rows, these controls apply only in your browser and reset when you reload the page. To turn them all off and show every verdict again, choose the × in the panel's header. It shows only while the map is filtered. A KAEK search for a parcel that the controls hide turns them all off.

On a phone, the **Parcels** panel is a drawer at the bottom of the screen. To open it, swipe it up or tap its header. To close it, swipe it down or tap the header again.

To find a place, type an address or a parcel's KAEK in the box at the top left and press Enter. An address zooms the map to it and circles it. Addresses are looked up with OpenStreetMap's Nominatim, limited to the municipality, so the box searches only on Enter, as Nominatim's usage policy requires. A KAEK finds only candidate parcels and opens the parcel's popup.

To see which parcels are around you, choose the arrow button under the zoom buttons. The first time, your browser asks for permission to share your location. The map then marks you with a blue dot, inside a faint circle that shows how accurate the position is, and follows you as you walk. While the map follows you, the arrow is filled. To look around, drag the map: it stops following, the dot keeps moving, and the arrow shows as an outline. To centre on yourself and follow again, choose the arrow. To stop showing your location, choose the filled arrow. Your location stays in your browser and isn't shared with the group.

To check a parcel on the official map, choose **Κτηματολόγιο ↗** in its popup. The Ktimatologio map opens in a new tab, centred on the parcel, and the parcel's KAEK is copied to your clipboard. That map can't select a parcel from its link, so to see the parcel's details, click the parcel in the middle of the map. You can also open the map's search and paste the KAEK.

To see the parcel's facades, street width, and surroundings, choose **Street View ↗** in its popup. Google Street View opens in a new tab on the street nearest the point where you clicked the parcel, facing that point. The street comes from the street map's own data: tunnels, service roads, and footways are left out, and pedestrian streets count. If no street lies within 100 m, Street View opens at the panorama nearest the point, facing an arbitrary direction. Google picks the panorama closest to the spot on the street, so the view can sit a few metres along from the parcel, or on a neighbouring street where the nearest one has no Street View.

There are no accounts. Your visitor colour comes from a random id kept in your browser's `localStorage`, next to a secret key that the server never shows to anyone. The first time a map sees your id, it ties the id to your key, and from then on it accepts changes under that id only with that key. On your first visit the map asks for your name, which everyone sees next to your notes. You can skip it, and the map doesn't ask again in that browser. To set or change your name later, choose the person button under the location button. Your browser keeps the name and saves it on each map you open. Each map stores its own copy, so your name shows on a map only after you open it in that browser. Two visitors on one map can't use the same name, ignoring case for Latin letters. If you pick a name someone there already uses, the dialog stays open and asks you to pick another. If your browser's name is taken on a map you open, that map shows your notes without a name until you set a new one. Only a note's author can edit or delete it, from the browser they wrote it in, so the Edit and Delete buttons show only on your own notes. If you clear your browser's site data or switch devices, you get a new id and can no longer change the notes you wrote before. Notes written before this rule came in belong to whoever last edited them, since an edit used to make the editor its author. A delete asks you to confirm in the note itself. If you change or delete a note in another tab while you edit it, your save is rejected and the popup shows the newer version. Your text stays in the editor, so you can copy from it and save again to replace it. A delete is rejected the same way if the note changed since your popup showed it.

## Data source

Parcels come from the Hellenic Cadastre (Ktimatologio) public parcel layer, which needs no token:

```
https://services-eu1.arcgis.com/40tFGWzosjaLJpmn/arcgis/rest/services/GEOTEMAXIA_LEITOURGOUN_ON_gdb/FeatureServer/0
```

The data covers land parcels (γεωτεμάχια), not building footprints. The search area in `public/search-area.geojson` is the Municipality of Athens boundary from OpenStreetMap (relation `R1370736`). The map opens framed on that boundary's bounding box, which `SEARCH_AREA_BOUNDS` in `shared/parcel.ts` holds. When you edit the file, update the constant to match: `pnpm test` fails until they agree.

A parcel is a candidate when all of these hold:

- It lies inside the municipality.
- Its main use (`MAIN_USE`) is commercial: "Εμπόριο" (`3100`), "Τράπεζα – Γραφείο – Επιχείρηση" (`3220`), or "Ξενοδοχείο – Εστιατόριο" (`3230`).
- Its legal area (`AREA`) is at least 120 m². `Shape__Area` is in Web Mercator and about 1.6 times too large, so it is not used.
- No touching parcel has a `DESCR` that contains "Κατοικία". The residential codes are `4000` ("Κατοικία >= 80%") and `4001` ("Κατοικία < 80%").

The Cadastre has no single commercial category. Its `3xxx` codes cover the whole tertiary sector, including public administration, health, education, culture, religious sites, and sport. The filter keeps only the privately run business uses. To change the set, edit `COMMERCIAL_CODES` in `scripts/filter.mjs` and run the extraction again.

Parcels touch when they intersect after a 0.5 m buffer, which absorbs small gaps between digitised edges. Roads are digitised as parcels ("Οδικό δίκτυο"), so parcels on opposite sides of a street do not touch.

The last extraction counted:

| Step                                                 | Parcels |
| ---------------------------------------------------- | ------- |
| Fetched, in the municipality grown by 50 m           | 69,055  |
| Commercial, at least 120 m², inside the municipality | 4,785   |
| Candidates without a residential neighbour           | 1,247   |

The fetched count matched the service's own `returnCountOnly` total for the same area.

Some parcels have no use at all: 714 parcels inside the municipality have an empty `DESCR`. The one checked by hand also shows a blank main use and no registered properties on the Ktimatologio map. 57 candidates touch at least one such parcel. That neighbour counts towards the popup's neighbour count but is missing from its list of neighbour uses, so it could be residential in reality. Those candidates start as MAYBE until someone checks them by hand.

To refresh the data, run the extraction:

```
pnpm extract
```

It writes `public/candidates.geojson` and prints the use codes and the counts above. The service has a shared rate limit, so the script sends one request every 2 seconds and waits 60 seconds after an error. A full run takes an hour or more. Each finished grid cell is cached in `data/raw/`, so a rerun resumes where it stopped and, once all cells are cached, sends only two small queries. To fetch fresh data, delete `data/raw/` first.

## Map tiles

The map is drawn with MapLibre GL. The street map is OpenFreeMap's Positron style, drawn from vector tiles, with building outlines stronger than the style's own so that buildings sharing walls read as separate shapes. The satellite view is Esri's World Imagery, with the street map's roads drawn faintly on top and its labels in white with a dark halo. Neither OpenFreeMap nor Esri needs a key.

OpenFreeMap's vector tiles stop at zoom 14. At closer zooms, the map draws the zoom-14 tiles larger, so it fetches no new street tiles.

On both basemaps, labels are drawn as text from the vector tiles, so they stay the same size while you zoom.

Both basemaps live in one MapLibre style, and choosing Map or Satellite only shows one set of layers and hides the other. The parcels, notes, and selection stay as they are. Both basemaps draw from the same vector tiles, so switching fetches no new street tiles, and MapLibre fetches no imagery while the street map shows.

MapLibre parses tiles in a web worker. `src/map/basemap.ts` passes the worker's URL to `setWorkerUrl`, because Vite's dependency pre-bundling breaks the relative URL that MapLibre would otherwise use, and the map stays blank with "Worker failed to load".

The tile credits fold into an i badge at the bottom right. To read them, hover over the badge, or tap it on a phone. To fold them again on a phone, tap anywhere else.

## Develop

You need Node and pnpm.

1. Install the dependencies:

   ```
   pnpm install
   ```

2. Create the local database:

   ```
   pnpm cf d1 migrations apply ffb1850d-5a78-424d-9b1d-5e48216de8fa --local
   ```

   The ID is the `id` of the `DB` binding in `cloudflare.config.ts`.

3. Start the dev server:

   ```
   pnpm dev
   ```

4. Open the URL that Vite prints, such as `http://localhost:5173/`, and choose **Create a map**.

`pnpm dev` serves the frontend and the `/api` routes together, on a local D1 database and R2 bucket in `.cloudflare/state`. The migrations command in step 2 writes to the same `.cloudflare/state`, so `pnpm dev` sees its tables. To reset local notes, delete `.cloudflare/state` and apply the migrations again.

When you pull a change that adds a migration, such as `0008_isolate_notes_and_visitors.sql`, apply it to your local database before you run `pnpm dev`:

```
pnpm cf d1 migrations apply ffb1850d-5a78-424d-9b1d-5e48216de8fa --local
```

The Worker needs the tables and columns from every migration, so until you apply it, the API answers with errors.

To check your changes, run the tests (`pnpm test`), the type checks (`pnpm typecheck`), the linter (`pnpm lint`), the format check (`pnpm format:check`), and the build (`pnpm build`) together:

```
pnpm test && pnpm typecheck && pnpm lint && pnpm format:check && pnpm build
```

The API tests in `test/worker.test.ts` call the Worker directly on an in-memory D1 database and R2 bucket from Miniflare, with every migration applied. They take the bindings from `cloudflare.config.ts`, so they always match the deployed Worker. The tests need no running server and leave `.cloudflare/state` alone. Local D1 runs one write at a time, so the concurrency tests check that parallel writes get unique `seq` values without errors, not how real D1 interleaves them.

The tests in `test/browser/` run frontend code in Node by stubbing browser globals such as `localStorage`, `navigator`, and `document`. They type-check with the DOM library through `tsconfig.json`. The other tests type-check with the Workers types through `tsconfig.test.json`, which leaves out `test/browser/`.

To fix the formatting, run:

```
pnpm format
```

### Test on phone emulators

Check each change on an Android emulator and an iOS simulator as well as a desktop browser. Both reach the dev server on your Mac.

1. On Android, start the emulator with software rendering, because the map stays blank on the emulator's default GPU mode:

   ```
   emulator -avd <avd name> -gpu swiftshader_indirect
   ```

2. Forward the emulator's port 5173 to the dev server:

   ```
   adb reverse tcp:5173 tcp:5173
   ```

3. Open the map's link, with `localhost:5173` as the host, in Chrome on the emulator.

4. On iOS, boot a simulator and open the map's link in its Safari. The simulator shares your Mac's network, so `127.0.0.1:5173` works as it is:

   ```
   xcrun simctl openurl booted "http://127.0.0.1:5173/#<map id>"
   ```

### How the API stays consistent

Each map counts its note and verdict changes in `maps.next_seq`. Every note create, edit, and delete, and every verdict save, takes the next number and writes the row in one D1 batch. The changes on a map then get increasing `seq` values in commit order, so a client that asks for changes `since` a number never misses one. A cleared verdict stays as a row with no verdict, so a sync passes the clear on like any other change.

Photos live in R2 under `<map id>/<note id>/<index>`, and their previews under `<map id>/<note id>/<index>/thumb`, so D1 and R2 can disagree when a request fails halfway. The Worker orders its writes so that a failure leaves at worst an unused photo, never a note without its photos:

- To add a note with photos, the Worker first checks that the note id is new on the map, and answers 409 with the saved note if it isn't. Without this check, a client that retries after a lost response would overwrite the saved note's photos. The Worker then counts the uploads against the day's R2 write budget, uploads the photos, and inserts the note. If no note is saved because the map or the site holds its photo limit, it deletes the uploaded photos and answers 507 or 503. If a concurrent request saved a note with the same id, it answers 409 and leaves R2 alone, because those photos belong to the saved note.
- To delete a note, the Worker marks it deleted in D1 first, and only then deletes its photos. A delete with an outdated `seq` changes nothing, so it never removes the photos of a note that someone edited in the meantime. If the photo delete fails, the Worker logs the error and still answers with the deleted note, and the photos stay in R2 until the map is deleted.
- To delete a map, the Worker checks the token, deletes the map's photos, and then deletes the map. If the photo delete fails, or the day's R2 write budget is spent, the map stays whole, and you can try again.

## Deploy

The app runs on Cloudflare Workers, with static assets, a D1 database, and an R2 bucket for note photos. You need a Cloudflare account.

1. Log in to Cloudflare:

   ```
   pnpm cf login
   ```

2. Create the database:

   ```
   pnpm cf d1 create --name athens-map
   ```

3. Copy the database ID it prints into the `id` of the `DB` binding in `cloudflare.config.ts`.

4. Create the bucket for note photos:

   ```
   pnpm cf r2 buckets create --name kinimap-photos
   ```

   R2 must be enabled on your account first, in the R2 section of the Cloudflare dashboard.

5. Create the tables in the remote database:

   ```
   pnpm cf d1 migrations apply <database id>
   ```

6. Build and deploy:

   ```
   pnpm run deploy
   ```

7. Open the Worker URL that the deploy printed, and create a map.

When you deploy an update that adds a migration, apply it to the remote database (step 5) before you deploy the Worker (step 6). For example, the Worker that isolates each map's notes and names needs `0008_isolate_notes_and_visitors.sql`, and fails on a database without it.

When a deploy changes the requests or responses of the notes API, bump `API_VERSION` in `shared/protocol.ts`. Open tabs then reload to get the new page the next time they call the API. A tab with text you haven't saved keeps it and shows a banner instead, so you can copy the text before you reload. Version 6 replaced the separate notes, verdicts, and visitors requests with one sync request, so tabs still open on version 5 reload after you deploy it.

### Keep R2 within the free tier

Cloudflare's spending limits cover Workers and Durable Objects but not R2, so nothing on your account stops an R2 bill. The Worker keeps R2 inside its free tier instead, because it is the only way into the bucket:

- **Storage:** the Worker refuses a photo that would take the live photos across all maps past `SITE_PHOTO_LIMIT` (9,000) and answers 503. Each photo is under 1 MB and its preview under 100 KB, so the bucket stays under the free 10 GB.
- **Uploads and listings:** these are R2's Class A operations. Before each one, the Worker adds it to the day's count in the `r2_writes` table and answers 503 once the count would pass `DAILY_R2_WRITE_LIMIT` (25,000). Any month then stays under the free 1 million.
- **Photo views:** these are Class B operations. They need no budget while the Worker is on Workers Free, whose 100,000 requests a day add up to under the free 10 million a month.

Both limits are in `worker/photos.ts`. For the free tier to hold, keep these as they are:

- Keep the Worker on Workers Free. If you move to Workers Paid, add a daily budget for photo views first.
- Keep the bucket's public `r2.dev` URL off, connect no custom domain to it, and create no R2 API tokens.

To hear about any charge on the day it starts, create a budget alert of $1 in the Cloudflare dashboard, under **Billing** > **Billable Usage** > **Create budget alert**.

The candidate parcels are public data and are served to anyone. Every `/api` route except map creation and photos needs the id of an existing map in the `X-Map-Id` header, and the visitor's id and key in the `X-Visitor-Id` and `X-Visitor-Key` headers. The `visitor_keys` table keeps only a hash of each key. A sync ties a visitor id that is new on the map to the key it came with. A write does the same, and then answers 401 if the key doesn't match the one tied to the id. Editing or deleting another visitor's note answers 403. Photos load through plain `<img>` tags, which can't send headers, so a photo's URL carries its map id instead: `/api/maps/<map id>/notes/<note id>/photos/<index>`. As a result, map ids show up in Cloudflare's request logs.

### Upgrade from the single shared map

Before maps, one shared link ending in `#k=<key>` opened the only map. Migration `0005_maps.sql` moves its notes and verdicts into a map with a new random id, and the old link stops working.

1. Apply the migration and deploy, as in steps 5 and 6.

2. Read the new map's id:

   ```
   pnpm cf d1 query <database id> --sql "SELECT id FROM maps"
   ```

3. Share the link `https://<worker>.workers.dev/#<id>` with your group.

4. Remove the old key, which the Worker no longer reads:

   ```
   pnpm cf workers secrets delete MAP_KEY --worker kinimap
   ```

This map has no deletion token. To delete it, run:

```
pnpm cf d1 query <database id> --sql "DELETE FROM maps WHERE id = '<id>'"
```
