# DeshiSwap Server

REST API for **DeshiSwap**, a community marketplace where people in Bangladesh buy and sell pre-owned goods.
Built for Programming Hero Assignment 10, category 0004 (Bechedaw.com), renamed to DeshiSwap with permission.

- Client repository: https://github.com/IFTI737/deshiswap-client
- Server repository: https://github.com/IFTI737/deshiswap-server
- Live website: _added after deployment_
- Live API: _added after deployment_

## Test accounts

`npm run seed` creates one account per role. The password is the `SEED_PASSWORD` you choose.

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@deshiswap.com | _added after deployment_ |
| Seller | seller@deshiswap.com | _added after deployment_ |
| Buyer | buyer@deshiswap.com | _added after deployment_ |

## Features

- Verifies Better Auth JWTs with the public keys (JWKS) of the client, then reads the role from the database
- Three roles: `admin`, `seller`, `user`. Pending, rejected and suspended sellers cannot use seller APIs
- Listings with admin approval, search, filters, sorting and pagination done by MongoDB
- Stripe Checkout in BDT. A payment is accepted only after the server checks it with Stripe
- A product is reserved while a buyer pays, so it cannot be sold twice
- Refund requests, one review per delivered order, notifications and price drop alerts
- Dashboard numbers from MongoDB aggregation pipelines
- **DeshiSwap Assistant**, a RAG chatbot that recommends real listings only (see below)
- NID documents are kept private and are never sent to a public image host

## Tech and npm packages

Node.js, Express 5, TypeScript, MongoDB with `mongoose`, `zod`, `jose`, `stripe`, `multer`, `helmet`, `cors`,
`express-rate-limit`, `dotenv`, `@google/genai`

## How the AI assistant works

The assistant uses RAG (retrieval-augmented generation): it searches the database first and answers from what it found.

1. **Understand.** The AI turns "used iPhone under 30k in Dhaka" into a search with a category, conditions, a price limit and a place. Questions about the rules are answered from a fixed FAQ.
2. **Retrieve.** Two searches run at the same time. MongoDB Vector Search compares the meaning (Gemini embeddings, 768 numbers per listing), and MongoDB Search compares the words and forgives spelling mistakes. Reciprocal rank fusion joins both lists. Price, place, condition and availability are exact MongoDB filters.
3. **Generate.** The AI sees only the public text of the listings that were found, and returns their numbers. The product cards come straight from the database.
4. **Check.** An answer with a price that is not in our data is thrown away and replaced.

Models are tried in order: Gemini Flash-Lite, a backup Gemini model, then GPT-OSS on Groq. If a search index is missing, a plain word search is used. Listings are indexed when an admin approves them.

## Run it locally

```bash
npm install
cp .env.example .env    # then fill in the values
npm run seed            # optional: categories, demo accounts and demo listings
npm run ai-setup        # once: embeddings and search indexes for the assistant
npm run dev             # http://localhost:5000
```

Start the client as well. The server needs it to verify logins.

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the API and restarts it on changes |
| `npm run build` / `npm start` | Builds to `dist` and runs it |
| `npm run seed` | Adds demo data. Safe to run again |
| `npm run ai-setup` | Prepares the search for the AI assistant. Safe to run again |
| `npm run make-admin -- email` | Gives the admin role to an existing account |

## Environment variables

`PORT`, `NODE_ENV`, `SERVER_URL`, `CLIENT_URL`, `DB_URI`, `BETTER_AUTH_URL`, `STRIPE_SECRET_KEY`,
`STRIPE_WEBHOOK_SECRET`, `IMGBB_API_KEY`, `GEMINI_API_KEY`, `GEMINI_AI_MODEL`, `GEMINI_BACKUP_MODEL`,
`GEMINI_EMBEDDING_MODEL`, `GROQ_API_KEY`, `GROQ_AI_MODEL`, `SEED_PASSWORD`

Each one is explained in `.env.example`.

## API

All routes start with `/api/v1`. Every answer looks like `{ success, message, data }`. Lists also have `pagination`.

| Method and path | Who | Purpose |
| --- | --- | --- |
| `GET /categories` | Everyone | Active categories |
| `GET /listings` | Everyone | `search`, `category`, `condition`, `location`, `minPrice`, `maxPrice`, `sort`, `page`, `limit` |
| `GET /listings/:id`, `POST /listings/:id/views` | Everyone | One listing, count a view |
| `GET /reviews/testimonials` | Everyone | Good reviews for the home page |
| `GET, PATCH /users/me` | Signed in | Own profile |
| `GET /users/me/wishlist`, `PUT, DELETE /users/me/wishlist/:id` | Signed in | Wishlist |
| `GET, PATCH /notifications` | Signed in | Read notifications, mark them as read |
| `POST /uploads/images` | Signed in | Upload one image |
| `GET /seller-applications/me`, `POST /seller-applications` | Buyer, seller | Apply to sell |
| `GET, POST /orders`, `GET /orders/:id` | Buyer, seller | Orders. `?as=seller` shows sales |
| `PATCH /orders/:id/status` | Buyer, seller | `shipped`, `delivered`, `cancelled` |
| `POST /orders/:id/refund-request` | Buyer | Ask for a refund |
| `POST /payments/checkout-sessions` | Buyer | Start a Stripe payment |
| `GET /payments/stripe/callback`, `POST /payments/stripe/webhook` | Stripe | Verified payment results |
| `GET /payments/me` | Buyer, seller | Payment history |
| `GET /reviews/me`, `POST /reviews` | Buyer, seller | Own reviews |
| `GET, POST /seller/listings`, `GET, PATCH, DELETE /seller/listings/:id` | Approved seller | Own listings |
| `POST /chat/messages` | Everyone | Ask the AI assistant. Limited per visitor |
| `GET /stats/buyer`, `/stats/seller`, `/stats/admin` | By role | Dashboard numbers |
| `/admin/users`, `/admin/seller-applications`, `/admin/listings`, `/admin/categories`, `/admin/orders`, `/admin/payments`, `/admin/reviews` | Admin | Management |
