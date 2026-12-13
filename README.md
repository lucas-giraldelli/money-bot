# Money Bot

WhatsApp bot for household finances. It runs on its own WhatsApp session (Baileys) and answers chat commands to track recurring bills, mark payments, log one-off expenses and show the month's balance.

Data lives in a local SQLite database. Nothing else is needed besides WhatsApp itself.

The bot speaks Brazilian Portuguese: commands and replies are in Portuguese, amounts are formatted as BRL.

![!contas](screenshots/!contas.jpeg)

## Stack

- Node.js 20 / TypeScript (run with `tsx`, no build step)
- [`@whiskeysockets/baileys`](https://github.com/WhiskeySockets/Baileys) for the WhatsApp connection
- `better-sqlite3` for storage
- `pino` and `qrcode-terminal` for logs and the login QR code

## Setup

Create a `.env` in the project root (see the variables below), then:

```bash
pnpm install
pnpm start
```

On the first run a QR code shows up in the terminal: scan it in **WhatsApp > Linked devices**. Credentials are stored in `data/auth/` and the database in `data/money.db`.

### Environment variables

| Variable          | Description                                                                 |
| ----------------- | --------------------------------------------------------------------------- |
| `ALLOWED_NUMBERS` | Comma-separated phone numbers allowed to use the bot (empty = anyone)       |
| `ADMIN_NUMBER`    | Admin phone number (for commands flagged `adminOnly`; none are, currently)  |
| `TIMEZONE`        | Timezone stored in settings (default `America/Manaus`)                      |
| `DB_PATH`         | SQLite file path (default `./data/money.db`)                                |
| `AUTH_DIR`        | Baileys credentials directory (default `./data/auth`)                       |

Month boundaries and weekly due dates follow the process clock, so set `TZ` too (the Docker image already sets `TZ=America/Manaus`).

### Scripts

- `pnpm start` - run once (production)
- `pnpm dev` - run with `tsx watch`

## Commands

Every command starts with `!`. They work in a DM with the bot or in groups registered with `!defgrupo`.

### Overview
- `!contas` - the month's list: bills plus one-off expenses
- `!saldo` - `income − bills − expenses = what's left`
- `!historico` - summary of the last 3 months

### Payments
- `!pago <bill>[, bill2, ...]` - mark as paid (by name or by its number in `!contas`)
- `!unpago <bill>` - undo a payment

### One-off expenses
- `!gasto <amount> <description>` - log a one-off purchase (e.g. `!gasto 150 Mercado`)

### Recurring bills
- `!addconta <name> <amount>` - add a monthly bill, or update the amount if it already exists
- `!addconta <name> <X/Y> <amount>` - bill paid in installments (e.g. `!addconta Malai 7/10 450`)
- `!rmconta <name>` - remove a bill
- `!valor <number> <amount>` - set a bill's amount (number from `!contas`)
- `!addvalor <number> <amount>` - add to a bill's current amount
- `!renda <amount>` - set the monthly income
- `!resetmes` - unmark every payment of the month

Installments move forward by one at each new month, and the bill retires itself after the last one.

### Weekly bills
- `!addconta <name> <amount> semanal [day]` - bill due every week (default day: `sexta`, Friday)
  e.g. `!addconta Nice 500 semanal` · `!addconta Nice 500 semanal quarta`
- Every due date adds the amount to what's pending, even if nobody marks it
- `!pago <bill>` - pays every accumulated week at once
- `!unpago <bill>` - undoes the last payment
- To change the day, run `!addconta <name> <amount> semanal <day>` again

Days are written in Portuguese: `domingo`, `segunda`, `terça`, `quarta`, `quinta`, `sexta`, `sábado`.

### Picking between similar bills
When `!rmconta` or `!unpago` matches more than one bill, the bot lists the options. Reply with the same command and the option's number (e.g. `!rmconta 2`) within 5 minutes, or use the exact name.

### Groups
- `!defgrupo` - register the current group as allowed (replies with the JID, for debugging)

### Help
- `!ajuda` - list the available commands

## Layout

```
src/
├── index.ts        # entry point: Baileys connection + message dispatcher
├── config.ts       # env reading
├── constants.ts    # time windows, thresholds, reconnect backoff
├── commands/       # one file per command + registry
├── db/             # schema, connection and queries (bills, payments, weekly, expenses, settings, messages)
└── lib/            # format (BRL/month), fuzzy match, bill picker, weekly dates, humanize (typing)
```

The monthly rollover is lazy: it runs at startup and before every command, comparing the current month to the last month seen in `settings`. On a new month it advances installments and creates that month's payment rows.

## Deploy (Docker)

Runs on Docker Compose (`compose.yaml`): a Node 20 image with `data/` mounted from the host and `.env` loaded as `env_file`.
There is no hot reload: the code is baked into the image at build time.

```bash
docker compose up -d --build   # start / apply code changes
docker logs -f money-bot       # logs
```

To log in again after WhatsApp drops the session (the log says `Sessão desconectada pelo WhatsApp (401)`): stop the container, move `data/auth/` aside, start it again and scan the QR code that shows in `docker logs -f money-bot`.

Never run two instances at once: they fight over the same WhatsApp session.
`infra/com.moneybot.plist` and `scripts/relogin.sh` belong to the old macOS (launchd) deploy.

## Notes

- Commands older than 10 minutes are ignored, so a restart doesn't replay old history. Messages sent from your own phone can reach the linked device minutes late, hence the wide window.
- Each message ID is processed only once (`processed_messages`, kept for 2 days), so redelivered messages don't run twice.
- After a reconnect the bot keeps asking WhatsApp for the offline backlog until it's drained, working around Baileys fetching only the first 100 items.
- Reconnects back off exponentially, from 3 s up to 5 min.
- Newsletters, unregistered groups and unauthorized senders are dropped before dispatch, and every dropped `!` command is logged with the reason.
- The bot only answers messages prefixed with `!`: free chat is ignored.
