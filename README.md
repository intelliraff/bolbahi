# BolBahi

BolBahi is a voice-first bookkeeping app for small shops. It includes a React/Vite frontend, Express API, PostgreSQL storage, JWT authentication, optional Gemini intent extraction, Sarvam and local Whisper speech transcription, browser speech synthesis, and Docker Compose deployment.

## Run with Docker Compose

1. Copy `.env.example` to `.env`.
2. Set `POSTGRES_PASSWORD` and `JWT_SECRET` to private, strong values. You can leave `GEMINI_API_KEY` empty to use the included local intent parser.
3. Start everything:

   ```sh
   docker compose up --build
   ```

4. Open **http://localhost:8080**. The API health endpoint is **http://localhost:4000/api/health**.

The app creates the PostgreSQL schema on startup. The `postgres_data` named volume keeps records when containers are stopped or recreated. To stop the services without deleting records, use `docker compose down`, then `docker compose up --build` to start again. Do not add `-v` if you want to keep the database.

## Configure Gemini (optional)

Set `GEMINI_API_KEY` in `.env`, and optionally set `GEMINI_MODEL` (defaults to `gemini-3.8-flash`). Restart the backend with `docker compose up -d --build backend`. The key is passed only to the backend container. Without a key, the deterministic local parser supports common English, Hindi and Telugu phrases; its language and phrasing coverage is more limited than Gemini.

All reports and balances are calculated from PostgreSQL. Gemini only extracts intent and transaction details; it does not supply financial figures. The assistant presents every proposed financial entry for confirmation before saving.

## Accounts and voice

Register an account in the app, then sign in. Passwords are hashed with bcrypt and API routes require a signed JWT. The mic captures mono 16 kHz PCM in an AudioWorklet, packages it as WAV, and sends it to the backend. Docker Compose includes a local OpenAI Whisper service (`base` multilingual model) and Sarvam Saaras v4 as an optional cloud provider. With the default `VOICE_TRANSCRIPTION_PROVIDER=auto`, Sarvam is used when `SARVAM_API_KEY` is set, and Whisper handles requests when Sarvam is unavailable. Set the provider to `whisper` or `sarvam` to select one directly. Whisper downloads its model the first time it transcribes; the `whisper_models` volume keeps that model across container restarts. Set `WHISPER_MODEL` to choose another Whisper model. Microphone access requires localhost or HTTPS. Spoken replies use the browser's SpeechSynthesis voices.

Supported preference codes are English (`en`), Hindi (`hi`) and Telugu (`te`). BolBahi passes `en-IN`, `hi-IN` or `te-IN` to Sarvam; Whisper uses the matching language code. Speech synthesis uses the matching browser voice when one is installed.

## Customers, credit and repayments

The Customers search matches names from the first letter onward, without case sensitivity. Each customer shows credit sales, repayments collected, and the remaining balance due. The balance is calculated as **credit sales − repayments**; cash and UPI sales are not added to customer credit. The dashboard and payment reminders use the same outstanding balance.

To record a repayment, tell the assistant something like “Ramesh gave ₹500 back,” “Ramesh paid back 500,” or “₹500 received from Ramesh.” Check the proposed customer and amount, then confirm it. The repayment is saved to that customer’s transaction history, collected total increases, and balance due decreases. Repayments larger than the outstanding balance are rejected.

## Inspect and verify persistent data

Inspect tables inside the PostgreSQL service:

```sh
docker compose exec postgres psql -U bolbahi -d bolbahi -c '\dt'
docker compose exec postgres psql -U bolbahi -d bolbahi -c 'SELECT id,name,email FROM users;'
docker compose exec postgres psql -U bolbahi -d bolbahi -c 'SELECT id,transaction_type,amount,payment_method,created_at FROM transactions ORDER BY id DESC LIMIT 20;'
```

If you customize database name/user in `.env`, use those values in the `psql` commands. To check persistence, create a record in the app, run `docker compose down`, start it again with `docker compose up --build`, and inspect the same table. The named volume is retained by `down`.

## Local development

Requires Node.js 20+ and PostgreSQL. Start PostgreSQL and export `DATABASE_URL` and `JWT_SECRET`, then:

```sh
npm install
npm install --prefix backend
npm install --prefix frontend
npm run migrate --prefix backend
npm run dev
```

The Vite frontend defaults to `http://localhost:5173` and the API to `http://localhost:4000`.

## Data model

`users`, `customers`, `transactions`, and `expenses` are initialized by `backend/src/database/init.sql`. Amount columns use `NUMERIC(12,2)`, customer balances are derived from credit sales less repayments, indexes support account/date and customer lookups, and transaction idempotency keys prevent duplicate commits on retries.
