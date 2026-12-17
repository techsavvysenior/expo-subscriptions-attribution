# Architecture notes

## Layers

| Layer | Folder | Knows about |
| --- | --- | --- |
| Routes | `src/app` | expo-router. Each file wires navigation callbacks into one feature screen. |
| Screens | `src/features` | React, the design system, the two controllers. No SDKs. |
| Controllers | `src/state` | Service interfaces and domain rules. No React apart from the bindings file. |
| Services | `src/services` | One SDK each, behind an interface with a demo or in-memory twin. |
| Domain | `src/domain` | Nothing. Plain TypeScript, fully unit tested. |

`src/state/services.ts` is the composition root. It reads config, picks live or demo services, and builds the controllers. The web build resolves `liveServices.ts`, which returns nothing, so no native SDK ends up in the web bundle. iOS and Android resolve `liveServices.native.ts`.

## Entitlement states

The client and the database use the same six states.

| State | Has access | Shown as | Primary action |
| --- | --- | --- | --- |
| `trial` | yes | "Converts to Pro in N days" or "Ends on DATE. Renewal is off." | Manage |
| `active` | yes | "Renews DATE" or "Lifetime access" | Manage |
| `cancelled` | yes, until expiry | "Access until DATE. Renewal is off." | Manage (renewal can only be turned back on from the store) |
| `grace` | yes, until expiry | "Update your payment method by DATE" | Update payment method |
| `expired` | no | "Pro has ended" | Resubscribe |
| `refunded` | no | "This purchase was refunded" | See plans |

Precedence on the client: refund, then expired, then billing issue, then trial, then renewal off.

## Webhook events

| RevenueCat event | Entitlement after | Sent to Meta (server channel) |
| --- | --- | --- |
| `INITIAL_PURCHASE` with `period_type` TRIAL | `trial` | StartTrial, value 0 |
| `INITIAL_PURCHASE` otherwise | `active` | Subscribe, price |
| `RENEWAL` (including `is_trial_conversion`) | `active` | Subscribe, price |
| `NON_RENEWING_PURCHASE` | `active` | Purchase, price |
| `UNCANCELLATION`, `SUBSCRIPTION_EXTENDED`, `REFUND_REVERSED`, `TEMPORARY_ENTITLEMENT_GRANT` | `trial` or `active` | nothing |
| `CANCELLATION` with `cancel_reason` CUSTOMER_SUPPORT | `refunded` | nothing |
| `CANCELLATION` otherwise, `SUBSCRIPTION_PAUSED` | `cancelled` | nothing |
| `BILLING_ISSUE` with expiry after the event | `grace` | nothing |
| `BILLING_ISSUE` otherwise, `EXPIRATION` | `expired` | nothing |
| `TEST`, `PRODUCT_CHANGE`, `TRANSFER` and the rest | unchanged, stored as `ignored` | nothing |

`PRODUCT_CHANGE` is ignored on purpose. The renewal that follows it carries the new product and is the event that should move state.

Every event gets one of five outcomes: `applied`, `stale` (an older event arriving after a newer one), `duplicate` (a retry), `ignored` or `unlinked` (an anonymous app user id with no matching account yet). Only `applied` events are forwarded to Meta, so a retry can never send twice.

## A trial purchase

```mermaid
sequenceDiagram
  actor U as User
  participant App
  participant RC as RevenueCat
  participant WH as Edge Function
  participant DB as Postgres
  participant Meta

  U->>App: Start 7-day free trial
  App->>RC: purchasePackage($rc_annual)
  RC-->>App: customerInfo (periodType TRIAL)
  App->>App: entitlement = trial, record StartTrial:<transaction id>
  RC->>WH: INITIAL_PURCHASE (TRIAL)
  WH->>DB: apply_store_event() = applied
  WH-->>RC: 200
  WH-)Meta: StartTrial, value 0, event_id StartTrial:<transaction id>
  Note over RC,Meta: Seven days later, with the app closed
  RC->>WH: RENEWAL (is_trial_conversion)
  WH->>DB: apply_store_event() = applied (active)
  WH-)Meta: Subscribe, 59.99 USD
```

With `EXPO_PUBLIC_PURCHASE_EVENTS_CHANNEL=device`, the app logs StartTrial itself and the server sends nothing. The conversion seven days later then never reaches Meta, which is why `server` is the default.

## Consent

```mermaid
stateDiagram-v2
  [*] --> NotDetermined
  NotDetermined --> Explainer: routine finished, second session or later, not in checkout
  Explainer --> SystemAlert: Continue (the only action)
  SystemAlert --> Authorized
  SystemAlert --> Denied
  Authorized --> Denied: changed in Settings
  Denied --> Authorized: changed in Settings
```

The status is read again whenever the app returns to the foreground, because the user can change it in Settings at any time.

| Status (iOS) | Meta `advertiser_tracking_enabled` | IDFA, IP sent to RevenueCat |
| --- | --- | --- |
| authorized | on | yes |
| denied, restricted, not determined | off | no |

Android has no ATT. The advertising ID follows the user's device setting.

## Why the demo store exists

The demo `PurchasesService` implements the full contract in memory, with a scenario switch in Settings (succeeds, cancels, fails, Ask to Buy) and buttons that push a billing issue or a refund. It lets every branch be clicked through without a sandbox account, it powers the web build, and the controller and screen tests run against it, so they exercise the same code paths the app uses.
