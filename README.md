# Trowel & Wren NYC — Dig, Bird, Connect

Discover botanical events, park stewardship, nature walks, green volunteer and bird watching activities across New York City.

## Local Development

```bash
npm install
npm run dev
```

Useful scripts:
- `npm run build` — build the production bundle into `dist/`
- `npm run start` — run the production server (`NODE_ENV=production node server.ts`)
- `npm run lint` — run TypeScript type checking (`tsc --noEmit`)
- `npm test` — run unit tests under `src/**/*.test.ts`

## Analytics (Umami Cloud)

This app uses cookieless, privacy-first analytics via **Umami Cloud**. No cookies are set and no consent banner is required.

- **Production builds only:** The Umami script tag is injected into `dist/index.html` during `npm run build` so local development does not pollute live stats.
- **Configuration (`VITE_UMAMI_WEBSITE_ID`):** Optional override for the public Umami Cloud website ID (see `.env.example`). Leave unset to use the default project property, or set to `""` to disable script injection during build.
- **Custom events helper:** `src/utils/analytics.ts` provides `trackEvent(name, props)` using portable `snake_case` names so migrating providers later (e.g., to PostHog or GA4) only requires changing one file.

### Excluding Your Own Browser

To stop Umami from recording your visits in a specific browser:

1. Open the **published site URL** in that browser (`localStorage` is stored per domain).
2. Open the browser **Console**:
   - **Mac (Chrome/Edge/Brave/Arc):** `Cmd + Option + J`
   - **Windows/Linux:** `Ctrl + Shift + J`
   - **Safari:** Enable *Develop* in Settings → Advanced, then `Cmd + Option + C`
3. Run:
   ```js
   localStorage.setItem('umami.disabled', '1');
   ```
   *(If the browser blocks pasting, type `allow pasting`, press Enter, and paste again.)*

To turn tracking back on later in that browser:
```js
localStorage.removeItem('umami.disabled');
```

**Notes:**
- `umami.disabled` only applies to **regular tabs in that one browser** on that domain. **Incognito/Private windows** (empty `localStorage`), **other browsers**, and **other devices** still send views unless disabled there too.
- Because Umami is cookieless, it generates a rotating anonymous visitor hash from IP address + browser type. Visits from your normal window and an Incognito window on the same network may still count as the same unique visitor even though Incognito records new pageviews.
- Clearing browser storage resets this flag, so you will need to re-run the command afterward.

### Tracked Events

- `event_opened` — opening an event details modal (`event_id`, `event_title`, `category`, `borough`, `source_name`)
- `event_saved` / `event_unsaved` — bookmarking or removing a saved event (`event_id`, `event_title`, `category`, `borough`, `source_name`)
- `external_link_clicked` — clicking an outbound link from a card or event modal (`event_id`, `event_title`, `source_name`, `link_type`: `event_details`, `google_maps`, `org_website`, or `data_source`, `url`)
- `view_switched` — changing main tabs or sub-views (`view`, `sub_view`)
- `filters_applied` — submitting filters via **Get events** or **Enter** (`trigger`, `results_count`, `active_filter_count`, plus only the active non-default filter fields such as `search_query`, `activity_types`, `location_types`, `days_of_week`, `hour_window`, `recurrence`, `registration_types`, `selected_org`, `transit_hub`, `max_transit_minutes`, `kid_filter`, `virtual_filter`, `duration_filter`, `volunteer_filter`, `nonprofit_only`, `data_source`)

