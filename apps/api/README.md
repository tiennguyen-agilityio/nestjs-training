# Coffee Shop API

A NestJS backend for a coffee shop catalog — Clerk-authenticated users, role-based
access (Admin/User), and catalog management (categories, products, variants, images) backed by
PostgreSQL via MikroORM.

**Live:** [Website](https://nestjs-training-develop.vercel.app/) ·
[API Swagger](https://nestjs-training-develop.onrender.com/api/docs)

## Table of Contents

- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Features](#features)
- [Project Structure](#project-structure)
- [Entity Relationship Diagram (ERD)](#entity-relationship-diagram-erd)
- [API Endpoints](#api-endpoints)
- [Database & Migrations](#database--migrations)
- [Testing](#testing)
- [Deploy](#deploy)

## Tech Stack

- [Node.js](https://nodejs.org) v24 (ESM)
- [TypeScript](https://www.typescriptlang.org) v6
- [NestJS](https://nestjs.com) v12
- [Clerk](https://clerk.com) (`@clerk/express` v2)
- [Svix](https://www.svix.com) v1
- [PostgreSQL](https://www.postgresql.org) v18
- [MikroORM](https://mikro-orm.io) v7
- [Zod](https://zod.dev) v4
- [class-validator](https://github.com/typestack/class-validator) v0.15
- [`@repo/constants`](../../packages/constants) (workspace)
- [Vitest](https://vitest.dev) v5
- [Supertest](https://github.com/ladjs/supertest) v7
- [Swagger](https://swagger.io) (`@nestjs/swagger` v12)
- [`@nestjs/observe`](https://www.npmjs.com/package/@nestjs/observe) v0.3
- [Docker](https://www.docker.com) + [Docker Compose](https://docs.docker.com/compose/)

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) >= 24
- [pnpm](https://pnpm.io) 10.34.5 (pinned by `packageManager` in the root `package.json`)
- [Docker](https://www.docker.com) + [Docker Compose](https://docs.docker.com/compose/) (for running PostgreSQL, or the whole stack, in containers)
- A [Clerk](https://clerk.com) application (publishable key, secret key, webhook signing secret)

### Installation

1. Clone the repo and install the workspace at the root. This also builds `@repo/constants` and
   installs the git hooks.

   ```bash
   git clone -b develop git@github.com:tiennguyen-agilityio/nestjs-training.git
   cd nestjs-training && pnpm install
   cd apps/api
   ```

2. Create `.env` and `.env.docker` (both are needed) and fill them in, see
   [Environment Variables](#environment-variables).

   ```bash
   cp .env.example .env
   cp .env.example .env.docker
   ```

3. Start PostgreSQL only (the dev override exposes its port); the app runs on the host.

   ```bash
   docker compose --env-file .env -f docker-compose.yml -f docker-compose.dev.yml up -d postgres
   ```

4. Apply the migrations.

   ```bash
   pnpm run migration:up
   ```

5. Start the API from the repo root (see [Running Locally](#running-locally)).

   ```bash
   pnpm dev:api
   ```

   The API listens on `http://localhost:<PORT>`; Swagger is at `/api/docs`.

### Environment Variables

`.env.example` lists every variable; the app checks them at startup
(`src/configs/env.validation.ts`) and does not boot if one is missing or empty.

- `APP_KEY` and `APP_SECRET` are optional: delete their lines instead of leaving them empty.
- `CLERK_SYNC_TIMEOUT_MS` and `GRACEFUL_SHUTDOWN_TIMEOUT_MS` are optional: empty means the default.
- `.env`: `NODE_ENV=development`, `PORT=3000`, `CORS_ORIGIN=http://localhost:3001`,
  `DB_HOST=localhost`, `DB_PORT=5432`.
- `.env.docker`: the same values as `.env`, except `DB_HOST=postgres` and `DB_PORT=5432`.

| Variable                       | Description                                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                     | `development` \| `test` \| `production`                                                                                       |
| `PORT`                         | HTTP port the API listens on                                                                                                  |
| `DB_HOST`                      | PostgreSQL host                                                                                                               |
| `DB_PORT`                      | PostgreSQL port                                                                                                               |
| `DB_NAME`                      | PostgreSQL database name                                                                                                      |
| `DB_USER`                      | PostgreSQL user                                                                                                               |
| `DB_PASSWORD`                  | PostgreSQL password                                                                                                           |
| `CORS_ORIGIN`                  | Allowed origins, comma-separated; `*` matches one run of lowercase letters or digits                                          |
| `THROTTLE_TTL`                 | Rate-limit window, in milliseconds                                                                                            |
| `THROTTLE_LIMIT`               | Max requests per IP per `THROTTLE_TTL` window                                                                                 |
| `CLERK_SECRET_KEY`             | Clerk backend secret key                                                                                                      |
| `CLERK_PUBLISHABLE_KEY`        | Clerk publishable key                                                                                                         |
| `CLERK_WEBHOOK_SECRET`         | Clerk webhook signing secret                                                                                                  |
| `CLERK_SYNC_TIMEOUT_MS`        | Clerk API timeout, in milliseconds (default `5000`)                                                                           |
| `GRACEFUL_SHUTDOWN_TIMEOUT_MS` | Wait after `SIGTERM` before shutting down, in milliseconds; health probes answer 503 meanwhile (default `5000`, `0` disables) |
| `APP_KEY`                      | Nest Observe app key                                                                                                          |
| `APP_SECRET`                   | Nest Observe app secret                                                                                                       |
| `STRIPE_SECRET_KEY`            | Stripe secret key (sandbox)                                                                                                   |
| `STRIPE_WEBHOOK_SECRET`        | Stripe webhook signing secret                                                                                                 |
| `WEB_APP_URL`                  | Website URL Stripe Checkout returns the shopper to                                                                            |
| `PAYPAL_CLIENT_ID`             | PayPal REST app client id (sandbox app until a production environment exists)                                                 |
| `PAYPAL_CLIENT_SECRET`         | PayPal REST app secret                                                                                                        |
| `PAYPAL_WEBHOOK_ID`            | Id of the webhook added on that PayPal app; incoming events are verified against it                                           |
| `PAYPAL_API_URL`               | PayPal REST base URL: `https://api-m.sandbox.paypal.com` everywhere until a production environment exists                     |

### Running Locally

From the repo root, `pnpm dev:api` is the recommended way: it runs `nest --watch` together with
`tsc --watch` for `@repo/constants`, so changes to the shared package are rebuilt.

From `apps/api/`:

```bash
pnpm run start          # run
pnpm run start:dev      # watch mode (does not rebuild @repo/constants)
pnpm run start:prod     # run compiled dist/main.js
```

### Running with Docker

```bash
pnpm run docker:dev        # app + PostgreSQL, hot reload
pnpm run docker:dev:down

pnpm run docker:prod       # app + PostgreSQL, detached
pnpm run docker:prod:down
```

## Features

### Auth & Authorization

- **Authentication** — Clerk sign-in; the API verifies Clerk session tokens.
- **User sync** — Clerk webhooks keep PostgreSQL in sync with Clerk.
- **Authorization** — two roles: **Admin** (full CRUD) and **User** (own profile, read-only
  catalog). Catalog reads are public.

> **Running locally:** a user exists in the database only after Clerk's webhook reaches
> `POST /webhooks/clerk` (Svix signature), so Clerk needs a public URL that reaches your local
> API; until then a signed-in user gets `401` from `/users/me`. The admin role comes from the
> user's `public_metadata.role` on Clerk (without it the user is a regular User).

### Catalog Management

- **Users** — CRUD with search, role and status filters, pagination.
- **Categories** — CRUD with unique name and auto-generated slug.
- **Products** — CRUD with images (2 to 6 at create, one primary) and variants; filter, search, sort and
  pagination.
- **Soft delete** — deleted rows are hidden by default and visible to active admins.

### Cart

- **Server cart** — a signed-in user's cart is kept in PostgreSQL, so it follows them across
  devices: one cart per user, one line per variant.
- **Never above the stock** — adding or changing a quantity that would pass the variant's stock
  answers `409 outOfStock`; only ACTIVE, non-deleted products can be added.
- **Current prices** — prices, discounts, sale prices, line totals, the subtotal and the total
  quantity are worked out on every read; a line whose stock fell below its quantity
  (`inStock: false`) or whose product is no longer buyable (`isAvailable: false`) is kept and
  flagged.

### Payments

- **Stripe Checkout** — the owner of a CARD order starts the payment; the API opens a card-only
  Stripe Checkout Session (USD) and returns its URL, so card numbers never reach the shop. The
  session ends with the order's `expires_at` (24 h after placing the order). A second call while
  the session is open returns the same URL.
- **Retry** — the same call retries a FAILED payment whose checkout ended unpaid (an expired Stripe
  session, a PayPal order closed with only declined captures, or one the gateway no longer has):
  it opens a new checkout with the same gateway on the same payment row, keyed by the checkout it
  replaces. The payment stays FAILED with its reason until the gateway reports the new attempt.
  The order's deadline does not move (an order with none, after a held PayPal capture was denied,
  gets 24 h); a closed checkout that may hold money, or a card retry with under 31 minutes left,
  answers 409 `paymentNotPayable`.
- **Webhook outcome** — `POST /webhooks/stripe`, verified by the `Stripe-Signature` header on the
  raw body: a paid session sets the payment PAID (`transaction_id` = the PaymentIntent id,
  `completed_at`) and the order CONFIRMED; a declined card or an expired session sets it FAILED
  with the reason. PAID never changes again, so repeated events change nothing.
- **PayPal** — for a PAYPAL order the same start call creates a PayPal order (Orders v2, intent
  CAPTURE) whose return and cancel URLs point at Order success, and returns PayPal's approval
  link: the website redirects the shopper there. When the shopper comes back approved, Order
  success calls `POST /orders/:id/payments/capture`, which captures it: COMPLETED sets PAID with
  the capture id and confirms the order, a decline sets FAILED with PayPal's reason (`retryable`
  tells whether the shopper can approve again with another funding source), a capture held for
  review stays PENDING.
  `POST /webhooks/paypal` (verified with PayPal against `PAYPAL_WEBHOOK_ID`) captures an approved
  order nobody captured (`CHECKOUT.ORDER.APPROVED`) and records `PAYMENT.CAPTURE.COMPLETED` /
  `PAYMENT.CAPTURE.DENIED`. An order past its `expires_at` is never captured.
- **Gateway-neutral rules** — `PaymentService` talks to gateways through `PaymentGateway`; PayPal
  adds a gateway, not new rules.

> **Running locally:** a payment is recorded only after Stripe's webhook reaches
> `POST /webhooks/stripe` (Stripe signature). Forward it with the Stripe CLI and use the `whsec_…`
> it prints as `STRIPE_WEBHOOK_SECRET`:
> `stripe listen --forward-to localhost:<PORT>/webhooks/stripe --events checkout.session.completed,checkout.session.expired,payment_intent.payment_failed,refund.created,refund.updated,refund.failed`.

> **PayPal credentials:** in [developer.paypal.com](https://developer.paypal.com) › Apps & Credentials
> (Sandbox), create an app: its client id and secret are `PAYPAL_CLIENT_ID` and
> `PAYPAL_CLIENT_SECRET`. On that app add a webhook for `CHECKOUT.ORDER.APPROVED`,
> `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`,
> `PAYMENT.REFUND.PENDING` and `PAYMENT.REFUND.FAILED`; its id is `PAYPAL_WEBHOOK_ID`. PayPal only
> calls public HTTPS URLs, so locally expose `/webhooks/paypal` through a tunnel (for example
> `ngrok http <PORT>`). Sandbox buyer accounts to approve payments with are under Testing Tools ›
> Sandbox Accounts. The Render develop service needs these values before this is deployed.

### Cross-cutting

- Environment validation at startup
- CORS allow-list
- Helmet security headers
- Rate limiting
- Consistent HTTP responses and errors
- Zod request validation
- Swagger-documented API (disabled when `NODE_ENV=production`)

## Project Structure

```text
apps/api/
├── src/
│   ├── common/                 # Shared code used by several modules
│   │   ├── constants/          # Shared constants
│   │   ├── decorators/         # Custom decorators
│   │   ├── dto/                # Shared DTOs and schemas
│   │   ├── entities/           # Base entities
│   │   ├── exceptions/         # Domain exceptions
│   │   ├── filters/            # Exception filters
│   │   ├── guards/             # Auth and role guards
│   │   ├── interceptors/       # Response interceptors
│   │   ├── interfaces/         # Shared interfaces
│   │   ├── middlewares/        # Request middlewares
│   │   ├── providers/          # Auth provider
│   │   ├── repositories/       # Base repository
│   │   └── utils/              # Helper functions
│   ├── configs/                # App and env configuration
│   ├── migrations/             # Database migrations
│   ├── modules/
│   │   └── <feature>/          # One folder per feature
│   │       ├── controllers/    # HTTP routes
│   │       ├── dto/            # Request schemas and response DTOs
│   │       ├── entities/       # Database entities
│   │       ├── repositories/   # Data access
│   │       ├── services/       # Business logic
│   │       └── <feature>.module.ts
│   ├── types/                  # TypeScript declarations
│   ├── app.module.ts           # Root module
│   └── main.ts                 # App bootstrap
└── test/
    ├── baseline/               # Response capture
    ├── e2e/                    # End-to-end tests
    ├── utils/                  # Test helpers
    ├── setup-env.ts            # Loads .env.test
    └── reset-test-db.ts        # Resets the test database
```

## Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USER {
        id uuid PK
        clerk_id string
        email string
        role string "ADMIN | USER"
        first_name string "max 120"
        last_name string "max 120"
        phone_number string "10 digits"
        avatar_url string
        status string "ACTIVE | INACTIVE"
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
        created_by uuid FK
        updated_by uuid FK
        deleted_by uuid FK
    }

    CATEGORY {
        id uuid PK
        name string "max 120"
        slug string
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
        created_by uuid FK
        updated_by uuid FK
        deleted_by uuid FK
    }

    PRODUCT {
        id uuid PK
        category_id uuid FK
        name string "max 120"
        slug string
        description string
        roast_level string "LIGHT | MEDIUM | DARK"
        is_organic boolean
        is_fair_trade boolean
        status string "DRAFT | ACTIVE | INACTIVE | ARCHIVED"
        tasting_notes string
        origin string
        processing_method string
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
        created_by uuid FK
        updated_by uuid FK
        deleted_by uuid FK
    }

    PRODUCT_IMAGE {
        id uuid PK
        product_id uuid FK
        url string
        is_primary boolean
        sort_order int "unique per product, null when deleted"
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
        created_by uuid FK
        updated_by uuid FK
        deleted_by uuid FK
    }

    PRODUCT_VARIANT {
        id uuid PK
        product_id uuid FK
        sku string
        size number
        unit string
        price number
        discount_type string "PERCENT | FIXED"
        discount_value number
        stock_quantity int ">= 0"
        reserved_quantity int "0 - stock_quantity, held for orders"
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
        created_by uuid FK
        updated_by uuid FK
        deleted_by uuid FK
    }

    CART {
        id uuid PK
        user_id uuid FK "unique"
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
    }

    CART_ITEM {
        id uuid PK
        cart_id uuid FK
        product_variant_id uuid FK "unique with cart_id"
        quantity int ">= 1"
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
    }

    SHIPPING_METHOD {
        id uuid PK
        name string "max 120, unique (case-insensitive)"
        description string
        price number "0 - 99,999,999.99"
        status string "ACTIVE | INACTIVE"
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
        created_by uuid FK
        updated_by uuid FK
        deleted_by uuid FK
    }

    ORDER {
        id uuid PK
        user_id uuid FK
        shipping_method_id uuid FK
        order_number string "unique, ORD-<base36 time>-<4 chars>"
        status string "PENDING | CONFIRMED | COMPLETED | CANCELLED"
        shipping_status string "PENDING | SHIPPING | DELIVERED | RETURNED"
        recipient_name string "max 120"
        recipient_phone string "10 digits"
        address_line string
        ward string
        district string
        city string
        postal_code string
        shipping_method_name string "copy of the method name"
        shipping_fee number "copy of the method price"
        tax number "10% of the subtotal"
        total_amount number "subtotal + shipping_fee + tax"
        note string
        expires_at timestamp "CARD, PAYPAL: created_at + 30 min"
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
        created_by uuid FK
        updated_by uuid FK
        deleted_by uuid FK
    }

    ORDER_ITEM {
        id uuid PK
        order_id uuid FK "unique with product_variant_id"
        product_variant_id uuid FK
        product_name string "copy"
        product_image string "copy of the primary image URL"
        variant_name string "copy, such as 250g"
        unit_price number "copy of the variant price"
        discount_amount number "per unit"
        quantity int ">= 1"
    }

    PAYMENT {
        id uuid PK
        order_id uuid FK
        type string "CHARGE | REFUND"
        method string "COD | CARD | PAYPAL"
        status string "PENDING | PAID | FAILED"
        amount number "> 0"
        currency string "USD"
        transaction_id string "unique when set"
        completed_at timestamp
        failure_reason string
        created_at timestamp
        updated_at timestamp
        deleted_at timestamp
        created_by uuid FK
        updated_by uuid FK
        deleted_by uuid FK
    }

    INVENTORY_MOVEMENT {
        id uuid PK
        product_variant_id uuid FK
        order_id uuid FK
        type string "RESERVE | RELEASE | SALE | RESTOCK | ADJUSTMENT"
        quantity int
        reason string
        created_by uuid FK
        created_at timestamp
    }

    CATEGORY ||--o{ PRODUCT : "contains"
    PRODUCT ||--o{ PRODUCT_IMAGE : "has"
    PRODUCT ||--o{ PRODUCT_VARIANT : "has"
    USER |o--o{ CATEGORY : "created, updated, deleted by"
    USER |o--o{ PRODUCT : "created, updated, deleted by"
    USER |o--o{ PRODUCT_IMAGE : "created, updated, deleted by"
    USER |o--o{ PRODUCT_VARIANT : "created, updated, deleted by"
    USER |o--o{ SHIPPING_METHOD : "created, updated, deleted by"
    USER |o--o{ USER : "created, updated, deleted by"
    USER ||--o| CART : "keeps"
    CART ||--o{ CART_ITEM : "holds"
    PRODUCT_VARIANT ||--o{ CART_ITEM : "in"
    USER ||--o{ ORDER : "places"
    SHIPPING_METHOD ||--o{ ORDER : "ships"
    ORDER ||--|{ ORDER_ITEM : "contains"
    PRODUCT_VARIANT ||--o{ ORDER_ITEM : "sold as"
    ORDER ||--|{ PAYMENT : "paid by"
    PRODUCT_VARIANT ||--o{ INVENTORY_MOVEMENT : "moves"
    ORDER |o--o{ INVENTORY_MOVEMENT : "reserves"
    USER |o--o{ ORDER : "created, updated, deleted by"
    USER |o--o{ PAYMENT : "created, updated, deleted by"
```

## API Endpoints

> Base path: `/api/v1` - API docs `/api/docs` (non-production only).
>
> **Auth:** 🔓 Public · 🔒 Authenticated (Clerk session token) · 👑 Admin

### Users

| Method   | Path         | Auth | Description                                              |
| :------- | :----------- | :--- | :------------------------------------------------------- |
| `GET`    | `/users/me`  | 🔒   | Get authenticated user profile and saved addresses       |
| `GET`    | `/users`     | 👑   | List users (search, role and status filters, pagination) |
| `GET`    | `/users/:id` | 👑   | Get user by ID                                           |
| `PATCH`  | `/users/:id` | 👑   | Update user                                              |
| `DELETE` | `/users/:id` | 👑   | Soft-delete user                                         |

### Categories

| Method   | Path                      | Auth | Description                   |
| :------- | :------------------------ | :--- | :---------------------------- |
| `GET`    | `/categories`             | 🔓   | List categories               |
| `GET`    | `/categories/:id`         | 🔓   | Get category by ID            |
| `POST`   | `/categories`             | 👑   | Create category               |
| `PATCH`  | `/categories/:id`         | 👑   | Update category               |
| `PATCH`  | `/categories/:id/restore` | 👑   | Restore soft-deleted category |
| `DELETE` | `/categories/:id`         | 👑   | Soft-delete category          |

### Products

| Method   | Path            | Auth | Description                                                                                              |
| :------- | :-------------- | :--- | :------------------------------------------------------------------------------------------------------- |
| `GET`    | `/products`     | 🔓   | List products (filter by category/status/roastLevel/price range, sort by name/price, search, pagination) |
| `GET`    | `/products/:id` | 🔓   | Get product by ID                                                                                        |
| `POST`   | `/products`     | 👑   | Create product (2–6 images with one primary, at least one variant)                                       |
| `PATCH`  | `/products/:id` | 👑   | Update product (add/update/remove images; update variant size, unit, price, discount, stock quantity)    |
| `DELETE` | `/products/:id` | 👑   | Archive + soft-delete product                                                                            |

### Cart

The signed-in user's own cart; every success returns the whole cart.

| Method   | Path              | Auth | Description                                                                                                                                                                     |
| :------- | :---------------- | :--- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`    | `/cart`           | 🔒   | Get my cart with current prices, totals and flags (an empty cart when I have none)                                                                                              |
| `POST`   | `/cart/items`     | 🔒   | Add a variant (`Idempotency-Key` required; an existing line adds up; never above the stock)                                                                                     |
| `PATCH`  | `/cart/items/:id` | 🔒   | Set a line's quantity (never above the stock)                                                                                                                                   |
| `DELETE` | `/cart/items/:id` | 🔒   | Remove a line                                                                                                                                                                   |
| `DELETE` | `/cart`           | 🔒   | Empty my cart                                                                                                                                                                   |
| `POST`   | `/cart/merge`     | 🔒   | Merge a guest cart (`Idempotency-Key` required; lines add up, capped at the stock; unbuyable variants are skipped; `adjusted` lists lowered or skipped lines; at most 50 lines) |

### Shipping methods

| Method   | Path                    | Auth | Description                                                                                             |
| :------- | :---------------------- | :--- | :------------------------------------------------------------------------------------------------------ |
| `GET`    | `/shipping-methods`     | 🔓   | List shipping methods (search, filter, sort, pagination)                                                |
| `GET`    | `/shipping-methods/:id` | 👑   | Get shipping method by ID                                                                               |
| `POST`   | `/shipping-methods`     | 👑   | Create shipping method                                                                                  |
| `PATCH`  | `/shipping-methods/:id` | 👑   | Update shipping method (name, description, price, status)                                               |
| `DELETE` | `/shipping-methods/:id` | 👑   | Soft-delete shipping method (409 `shippingMethodInUse` while an order uses it; set it INACTIVE instead) |

### Orders

| Method | Path                               | Auth | Description                                                                                                                                                                                                                                                                                                                                                                                                                   |
| :----- | :--------------------------------- | :--- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/orders`                          | 🔒   | Place an order from my cart (`Idempotency-Key` required): holds the stock (`reserved_quantity` + a `RESERVE` movement), copies names, prices and the method's fee, adds 10% tax, creates a PENDING CHARGE and empties the cart; any 400 saves nothing                                                                                                                                                                         |
| `POST` | `/orders/:id/payments`             | 🔒   | Start the online payment of my CARD or PAYPAL order: opens a card-only Stripe Checkout Session or a PayPal order and returns `{ paymentId, checkoutId, checkoutUrl, expiresAt }`; the same one while it is open; a FAILED payment whose checkout ended unpaid gets a new one on the same payment (retry). 404 for another user's order, 400 `paymentMethodNotOnline` for COD, 409 `paymentNotPayable` / `paymentOrderExpired` |
| `POST` | `/orders/:id/payments/capture`     | 🔒   | Capture the PayPal order I approved: `{ paymentId, paymentStatus, failureReason, retryable }` with PAID (order CONFIRMED), FAILED or PENDING (held for review). 404 for another user's order, 400 `paymentMethodNotOnline` / `paymentCaptureUnsupported` (CARD), 409 `paymentNotPayable` / `paymentOrderExpired`, 503 when PayPal cannot be reached                                                                           |
| `GET`  | `/orders`                          | 🔒   | My orders; an active admin with `all=true` gets every order (anyone else: 403). `search` (every word, accents ignored: order number, recipient, customer name or email), `status`, `shippingStatus`, `paymentStatus`, `sort`, `order`; paginated, newest first                                                                                                                                                                |
| `GET`  | `/orders/:idOrOrderNumber`         | 🔒   | My order (by id or order number) with its items, payments and customer; an active admin reads any order, plus `allowedStatuses` and `allowedShippingStatuses` (the moves allowed now); otherwise 404                                                                                                                                                                                                                          |
| `POST` | `/orders/:idOrOrderNumber/refunds` | 👑   | Refund part or all of the order's PAID card or PayPal charge (`amount`, `Idempotency-Key` required); a PENDING REFUND goes to the provider through the outbox; an order is refunded once (409 `alreadyRefunded` while a PENDING or PAID refund exists); 409 `refundExceedsPaid` above the PAID charge, `notRefundable` without a paid online charge                                                                           |
| `POST` | `/payments/:id/retry`              | 👑   | Retry a FAILED REFUND as a new PENDING one with the same amount (`Idempotency-Key` required); 409 for anything but a FAILED refund                                                                                                                                                                                                                                                                                            |

### Dashboard

| Method | Path                 | Auth | Description                                                                                                                                                                                                          |
| :----- | :------------------- | :--- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/dashboard/summary` | 👑   | Overview KPIs: pending and awaiting-payment orders (online, not COD), paid revenue (PAID charges minus PAID refunds) and paid orders, active and total products (deleted included), low-stock variants and the threshold |

### Health

Not under `/api/v1`: the probes sit at the root and are not versioned, so their path does not
change when the API gains or drops a version. Public probes for the orchestrator: no auth, never
rate-limited, and skipped by the Clerk and user-resolution middlewares (GET and HEAD). During the
`GRACEFUL_SHUTDOWN_TIMEOUT_MS` wait after `SIGTERM`, both answer 503 `shuttingDown`.

| Method | Path            | Auth | Description                                                                                                   |
| :----- | :-------------- | :--- | :------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/health/live`  | 🔓   | Liveness: the process answers; checks no dependency                                                           |
| `GET`  | `/health/ready` | 🔓   | Readiness: the database answers `select 1` within 1 s (result cached 2 s); 503 `serviceUnavailable` otherwise |

### Webhooks

Not under `/api/v1` and excluded from Swagger. Each verified event is recorded once in
`webhook_events` (`provider` CLERK, STRIPE or PAYPAL + the provider's event id: `svix-id`, `evt_…` or
`WH-…`), in the same transaction as its processing: a repeated event id answers 200 and is
skipped, an event that changed nothing is recorded `IGNORED`, and a processing error rolls the
record back so the provider sends the event again. No payload is stored.

| Method | Path               | Auth                 | Description                                                                                                                                                                                                                                                                                                                                     |
| :----- | :----------------- | :------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/webhooks/clerk`  | Svix signature       | Sync `user.created` / `user.updated` / `user.deleted` from Clerk                                                                                                                                                                                                                                                                                |
| `POST` | `/webhooks/stripe` | Stripe signature     | Record a Stripe payment: `checkout.session.completed` → PAID + order CONFIRMED; `payment_intent.payment_failed`, `checkout.session.expired` → FAILED; 401 for a bad signature; never rate-limited; `refund.created`/`refund.updated`/`refund.failed` settle the shop's REFUND or record a dashboard refund                                      |
| `POST` | `/webhooks/paypal` | Verified with PayPal | `CHECKOUT.ORDER.APPROVED` → capture the order if nobody did; `PAYMENT.CAPTURE.COMPLETED` → PAID + order CONFIRMED; `PAYMENT.CAPTURE.DENIED` → FAILED; 401 when PayPal does not verify it; never rate-limited; `PAYMENT.CAPTURE.REFUNDED`/`PAYMENT.REFUND.PENDING`/`PAYMENT.REFUND.FAILED` settle the shop's REFUND or record a dashboard refund |

## Database & Migrations

```bash
pnpm run migration:create   # generate a new migration from entity changes
pnpm run migration:up       # apply pending migrations
pnpm run migration:down     # revert the last migration
pnpm run seeder:create      # scaffold a seeder in src/seeders
pnpm run seeder:run         # run seeders
```

The transactional outbox (`@nestjs/outbox`) keeps its tables in the `nest_outbox` schema, created by a
migration like any other table. The store checks that schema at startup: until `migration:up` has run
on a database (local, `.env.test`'s e2e database, develop), the API does not start.

The order search needs Postgres's `unaccent` extension, created by a migration
(`create extension if not exists unaccent`). Until `migration:up` has run on a database (local,
`.env.test`'s e2e database, develop, production), `GET /orders?search=…` returns a 500.

## Testing

```bash
pnpm run test          # unit tests (Vitest, *.spec.ts next to the source)
pnpm run test:watch
pnpm run test:cov
pnpm run test:e2e      # e2e tests (requires a reachable PostgreSQL — e.g. `pnpm run docker:dev`)
```

## Deploy

The API is deployed by GitHub Actions: `.github/workflows/ci.yml` calls the reusable
`.github/workflows/deploy-api.yml` after the `quality` and `build-and-scan` jobs pass. It builds
`apps/api/Dockerfile` (target `production`), pushes the image to GHCR, then deploys it on Render.

| Trigger                                      | Image tag               | Render service                                                                  |
| -------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------- |
| Push to `develop`                            | `:develop` and `:<sha>` | develop service ([live](https://nestjs-training-develop.onrender.com/api/docs)) |
| Same-repo PR into `develop` that changes API | `:pull-request-<n>`     | preview `nestjs-training-api-preview-pull-request-<n>` (URL in the PR comment)  |

- A web-only PR gets no API preview; its web preview uses the develop API.
- Previews use the develop database, and CI never runs migrations. The PR comment warns when
  `src/migrations/` changes.
- A PR that adds a migration the API needs at startup (such as the outbox schema) must have that
  migration applied to the develop database before it is pushed, or its preview never starts.
- `.github/workflows/preview-cleanup.yml` deletes a PR's API preview when the PR closes.
- `:develop` only ever holds merged code. No production deploy is configured.
- Render Health Check Path: `/health/ready`, set in the Render dashboard (not from this repo).
  Set it only after the health endpoints are deployed: merge into `develop`, check that
  `https://nestjs-training-develop.onrender.com/health/ready` answers 200, then set the path. A PR
  preview copies the develop service's settings, so a path set earlier fails the health check of
  any deploy without the endpoints.
