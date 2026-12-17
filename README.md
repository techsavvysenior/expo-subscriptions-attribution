# Expo subscriptions and attribution

A subscription app built with Expo and React Native: a RevenueCat paywall with free trials, App Tracking Transparency asked at the right moment, Meta measurement of trials and renewals, and a Supabase backend that keeps its own record of who is entitled to what.

The app is a small routine tracker called Cadence. It is a public sample I wrote to show how I structure this kind of work. It is not client code.

![Home, paywall, settings and dark paywall](docs/media/screens.png)

## What it covers

- **Paywall.** Annual, monthly and lifetime plans from the current RevenueCat offering, with per-week pricing, savings against the most expensive plan, trial eligibility per platform, and the renewal terms both stores expect next to the buy button. The trial is explained as dates (today, the last day to cancel, the first charge).
- **Every purchase outcome.** Success, a cancelled sheet, store errors in plain words, Ask to Buy approvals that land later, restore, refunds and billing grace periods.
- **Consent.** The ATT explainer appears only after the user has finished something, never on first launch and never during checkout. Device identifiers stay on the device until the user allows tracking.
- **Meta measurement.** StartTrial, Subscribe and Purchase reach Meta from exactly one sender. The default is the server, because only the server sees a trial convert or a subscription renew while the app is closed.
- **Server entitlement ledger.** A RevenueCat webhook on a Supabase Edge Function writes every store event once and moves each user's entitlement forward only, so retries and out-of-order deliveries are harmless. Row Level Security lets users read their own row and nothing else.
- **Tests.** 134 Jest tests (domain, controllers, RevenueCat mapping, screens with React Native Testing Library) and 35 Deno tests (webhook auth and signatures, Conversions API payloads, and the SQL ledger run against real Postgres in PGlite).

## Architecture

```mermaid
flowchart LR
  subgraph App["Expo app"]
    UI["Screens<br/>paywall · home · settings · ATT explainer"]
    SC["SubscriptionController"]
    AC["AttributionController"]
    D["Domain (pure TS)<br/>plans · entitlement · consent · attribution"]
    UI --> SC & AC
    SC --> D
    AC --> D
    SC --> P["PurchasesService"]
    AC --> T["TrackingService"] & M["AdEventsService"]
  end
  P -->|"react-native-purchases"| RC[(RevenueCat)]
  T -->|"expo-tracking-transparency"| ATT[iOS ATT]
  M -->|"react-native-fbsdk-next"| Meta[(Meta)]
  RC -->|"webhook"| WH["Edge Function<br/>revenuecat-webhook"]
  WH -->|"apply_store_event()"| DB[(Postgres<br/>store_events · entitlements)]
  WH -.->|"optional Conversions API"| Meta
  RC -.->|"or RevenueCat's Meta integration"| Meta
```

Screens never import a store or ad SDK. They talk to two controllers, which are plain TypeScript classes exposed through `useSyncExternalStore`. The controllers depend on three small service interfaces, and `src/state/services.ts` is the only place that decides which implementation is used. On iOS and Android with keys set, that is RevenueCat, ATT and the Meta SDK. On web, in tests and without keys, it is an in-memory demo store, which is how the screenshots above were taken.

The business rules live in `src/domain` with no React and no SDK imports: what an entitlement means (trial, active, renewal off, billing grace, expired, refunded), how prices compare, when the ATT explainer may appear and what each consent state allows to be sent. That is where most of the tests are.

More detail, including the lifecycle tables and the purchase sequence, is in [docs/architecture.md](docs/architecture.md).

## Decisions worth knowing

**One sender per purchase event.** Meta removes a duplicate only when the device event and the server event share the same name and event id. RevenueCat's own guidance is to turn off the Meta SDK's in-app purchase logging when its integration sends revenue, because the two do not share ids. So `EXPO_PUBLIC_PURCHASE_EVENTS_CHANNEL` picks one: `server` (default) or `device`. The device still sends Meta's install id to RevenueCat as `$fbAnonId`, which RevenueCat needs to attribute server events.

**Identifiers wait for consent.** RevenueCat is configured with `DEVICE_IDENTIFIER_COLLECTION_MODE.FUNCTIONAL`, so it sends nothing beyond the IDFV header it needs for receipts until `collectDeviceIdentifiers()` runs, and that only runs after the user allows tracking. The Meta SDK starts with advertiser tracking off and is switched on from the same decision.

**The explainer has one button.** Apple's guidelines allow a screen before the ATT alert if it has a single action, titled with a word like Continue, that opens the alert. Since there is no "Not now", timing is the only lever, and it is decided in `src/domain/consent.ts`: after the first session, at a moment of value, never during a purchase.

**The server never goes backwards.** `apply_store_event()` inserts the raw event keyed by RevenueCat's event id (retries reuse it), then upserts the entitlement only when the event is at least as new as the last one applied. A late `INITIAL_PURCHASE` cannot undo a `RENEWAL`. Anonymous purchases are kept as `unlinked` and apply once RevenueCat reports the real user id in `aliases`.

**Prices come from the store.** The plan shows the store's formatted price string. Derived numbers such as the weekly price are rounded down, so a badge never promises less than the receipt.

## Running it

```bash
npm install
npm run web        # demo store, no keys needed
npm run check      # typecheck, lint, Jest, Deno check and Deno tests
```

Real purchases need a development build (`npx expo run:ios`, `npx expo run:android` or EAS Build). Expo Go cannot talk to the stores.

To use real services, copy `.env.example` to `.env` and set:

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | RevenueCat public SDK keys. Without them the app uses the demo store. |
| `EXPO_PUBLIC_REVENUECAT_ENTITLEMENT` | Entitlement identifier, `pro` by default. |
| `EXPO_PUBLIC_PURCHASE_EVENTS_CHANNEL` | `server` or `device`. |
| `EXPO_PUBLIC_META_ENABLED`, `META_APP_ID`, `META_CLIENT_TOKEN` | Meta SDK. `app.config.ts` adds the config plugin only when the ID and token are present. |

In RevenueCat, create the `pro` entitlement and a current offering with annual, monthly and lifetime packages. This sample has no sign-in screen. In an app with accounts, pass the Supabase user id as `appUserId` so webhook events map straight to a user.

### Backend

```bash
supabase db push
supabase secrets set --env-file supabase/functions/.env
supabase functions deploy revenuecat-webhook --no-verify-jwt
```

In RevenueCat, add a webhook pointing at the function URL and set its Authorization header to the same value as `REVENUECAT_WEBHOOK_AUTH`. If webhook signing is on, set `REVENUECAT_WEBHOOK_SIGNING_SECRET` too and unsigned requests will be rejected.

The function answers within RevenueCat's time limit and does anything slow after responding. If you forward purchases to Meta from here (`META_DATASET_ID`, `META_CAPI_TOKEN`), leave RevenueCat's Meta integration off. Sandbox purchases are forwarded only when `META_TEST_EVENT_CODE` is set, so they show up in Test Events and never in production reporting.

## Tests

| Command | What runs |
| --- | --- |
| `npm test` | Jest with `jest-expo`. Domain rules, both controllers against the demo store, the RevenueCat mapping with SDK-shaped fixtures, and screens rendered with React Native Testing Library. |
| `npm run test:functions` | Deno. Webhook authorization, HMAC signatures with a 5 minute window, error codes that make RevenueCat retry, Conversions API payloads, and the migration loaded into PGlite to test ordering, idempotency and Row Level Security. |

CI runs both on every push.

## Layout

```
src/
  app/            expo-router routes, thin wrappers around feature screens
  domain/         pure rules: plans, entitlement, consent, attribution
  features/       paywall, home, settings, ATT explainer
  services/       PurchasesService (RevenueCat, demo), tracking, Meta
  state/          controllers, composition root, React bindings
  ui/             design tokens and components, light and dark
supabase/
  migrations/     store_events, entitlements, apply_store_event()
  functions/      revenuecat-webhook, shared Conversions API builder
  tests/          PGlite database tests
```

## License

MIT
