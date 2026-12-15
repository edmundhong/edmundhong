# Edmund Hong

Homepage and planned routing project for **edmundhong.com**. Larger applications remain in their own repositories and deploy independently; Colour Hunting is built into this static site.

| Public path | Repository | Upstream path |
| --- | --- | --- |
| `/colour-hunting` | This repository | Static colour assignment mini app |
| `/` | [edmundhong](https://github.com/edmundhong/edmundhong) | Static homepage |
| `/wesplit` and children | [wesplit](https://github.com/edmundhong/wesplit) | Preserve `/wesplit` |

My Trips remains accessible directly at `/mytrips/` through the redirects and proxy routes in `vercel.json`, but is not linked from the homepage or navigation.

## Deployment

Publish changes by fetching the latest GitHub changes, integrating them, then committing and pushing to GitHub. Vercel automatically deploys the production branch. Do not publish directly with the Vercel CLI.

Use the Other framework preset and Node.js 22 or newer. Vercel builds the journal into `public/journal-build/` and runs the narrow authentication proxy in `api/studio-auth.js`. The proxy only accepts Studio endpoints. The homepage, apps directory and Studio are served from `public/`. Existing app rewrites are in `vercel.json`. Use the upstream app hosts as destinations to avoid loops.

## Local preview

Install with `npm ci --include=dev --ignore-scripts`. Run `npm run preview -- --demo` for a disposable journal on [the homepage](http://127.0.0.1:4317/) and [Studio](http://127.0.0.1:4317/studio/). The demo login appears above the form. It uses in-memory Postgres, temporary files and a simulated session. Restarting clears the demo. Running `npm run preview` without the demo flag connects to the real journal, including writes. Set PORT for a separate preview.

Run `npm test` for auth and publication tests, and `npm run build` to rebuild the browser bundles. A plain static server cannot proxy the API.

## Homepage

The Off screen portrait and four app shortcuts appear first. Select the portrait to reveal the original photo. The journal follows the apps, and `/world/` points to its section. Edit the introduction in `public/index.html` and the alternate Edmund Hong view in `public/portrait.js`. The journal is independent of My Trips.

## Photo journal and Studio

The dedicated Singapore Neon project is edmundhong-journal. The main branch holds Postgres, Managed Better Auth, the private journal-photos bucket and the journal function. Its public URL is in the Vercel rewrites and the local preview. Database and S3 credentials remain inside Neon. The website does not need a database password.

Email registration is off. Only the user UUID in journal_editor can manage postcards or retrieve unpublished photos. The email filter in the auth proxy is an additional check. For initial access choose **Set or reset password** in the Studio and enter the editor email. Use the emailed code there to choose a password. Changing the editor requires updating both the database assignment and proxy email.

The current database already has [the schema](neon/schema.sql). For a fresh instance, enable Neon Auth before applying it, create the editor in Neon Auth, assign its ID in journal_editor and create a private journal-photos bucket. Deploy the journal function separately when changing `neon/`. Run `node scripts/function.mjs` to package `dist/journal.zip` for Neon Functions, slug journal, Node.js 24. Test draft privacy from a signed-out browser before sharing the first postcard.

Open `/studio/` and choose **New postcard**. Pick up to 12 images, confirm the pin and date, and write the story. Studio reads the first photo’s capture date and GPS coordinates when available. It creates JPEGs and thumbnails without EXIF on the device. Use JPEG, PNG or WebP if a browser cannot decode the camera format.

**Publishing makes the pin coordinates public.** Studio uses the first photo’s exact GPS coordinates for the pin and the nearest town for the title. Choose **Use town centre** or search for a town to move the pin to its centre. If the photo has no usable GPS, select a town manually. Editing the title or changing the cover leaves the pin in place. Existing postcards keep their saved coordinates.

One unfinished edit is autosaved on the current device. **Save draft** stores a private postcard across devices. Signing out clears the device draft. **Publish** and **Update live** change what visitors see on their next page load. Tap the same pin to cycle through multiple postcards at a location. **Unpublish** moves a published story back to drafts. Deleting a postcard removes its row first, then its photos. A failed file cleanup can leave private objects in Storage.

The place index is generated from [cities.json](https://github.com/lutangar/cities.json) using [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The build joins region labels and converts coordinates to numbers. The globe uses D3, TopoJSON and @d3-maps/atlas.

## Colour Hunting

Visit `/colour-hunting` (or `/colour-hunting/`) to assign unique colours to 1–10 people. Random mode draws from red, orange, yellow, green, blue, purple, pink, brown, black, and white; manual mode requires exactly one selected colour per person. Ten participants use the full palette. Shuffle again redraws using the current mode; Edit setup preserves names and choices.

The app lives in `public/colour-hunting/`, uses vanilla JavaScript and scoped CSS alongside the shared theme, and keeps names only in page memory. Preview it at `http://localhost:8000/colour-hunting/` using the static server above. Vercel rewrites also support the URL without a trailing slash.
