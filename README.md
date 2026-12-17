# GAYRILLION — AI-judged edition

This is a deployable starter for a shareable queer-culture game. It uses:
- **Vercel** for the website and serverless API endpoint.
- **OpenAI Responses API** for structured answer validation.
- **Supabase** for an accumulating answer-frequency table.
- A browser-only frontend; no player account is required.

## What the scoring does

1. The server asks the AI judge whether an answer is valid, returning a canonical name and a conservative rarity estimate in a strict JSON schema.
2. Valid answers are recorded in Supabase by prompt and normalized canonical answer.
3. Before the community has 30 submissions for a prompt, scoring uses the AI's rarity prior.
4. Once there are at least 30 submissions, scoring uses the observed share of submissions for that answer. Less common answers earn more points.

This is an MVP rarity model, not a claim that it reproduces Krillion's proprietary scoring. Community-frequency scoring gets more meaningful as real players contribute. It is intentionally server-side so players cannot inspect the answer key or API secret in the browser.

## Setup

### 1. Create Supabase database

- Create a project at https://supabase.com.
- Open **SQL Editor**.
- Paste and run `supabase/schema.sql`.
- In Project Settings → API, copy the Project URL and `service_role` key. Keep the service-role key secret.

### 2. Get an OpenAI API key

Create an API key in the OpenAI developer platform. API usage is billed separately from a ChatGPT subscription. The default model is `gpt-4o-mini`; you can change `OPENAI_MODEL` in the Vercel environment settings.

### 3. Deploy to Vercel

- Put this folder in a GitHub repository.
- Import the repository at https://vercel.com/new.
- Add these environment variables in Vercel Project Settings → Environment Variables:
  - `OPENAI_API_KEY`
  - `OPENAI_MODEL` = `gpt-4o-mini`
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
- Deploy. Vercel serves `public/index.html` and the `/api/check` function.
- Your public game URL can then be posted to X.

### 4. Local testing

Install Node.js 20+ and Vercel CLI, then:

```bash
npm install -g vercel
vercel dev
```

Create a `.env` file from `.env.example` and fill in your secrets. Never commit `.env`.

## Important launch notes

- The API key and Supabase service-role key must only exist in server-side environment variables.
- Add rate limiting / bot protection before a large public launch to prevent API-cost abuse and score manipulation.
- The initial question set is a starter set. Review wording and broaden question diversity before launch.
- AI validation can make mistakes. The model is instructed to be conservative, but this is not a perfect fact-checking oracle.
- Community-frequency scoring can be gamed by repeated submissions. For a larger launch, deduplicate by player/session and add abuse controls.
- The database currently stores submitted answers without player identity. Add a privacy notice if you later collect identifiers.
- This is an independent fan-made game and is not affiliated with or endorsed by the creators of Krillion.


## Emoji answer code

The results screen includes **COPY EMOJI ANSWERS**. It copies a seven-emoji sequence in question order, with each emoji representing that answer's score tier:

- 🦄 100 — one in a Gayrillion
- 💎 85 — deep cut
- 🪩 60 — cult classic
- 🌈 40 — group chat lore
- 💅 25 — pop culture 101
- 🐣 10 — plankton
- 🫥 0 — no score

The copied text also includes the GAYRILLION name and total score. The X share text includes the same emoji code.


## Randomized rounds

The game now draws seven distinct prompts at random from a larger pool each time a new game starts. The current pool contains 40 prompts across the existing seven subject families. Each prompt receives its own question ID so community answer-frequency scoring is tracked per prompt rather than merged across every prompt in a category.


## 1,000-question prompt bank

The frontend now includes a 1,000-prompt pool spanning music, drag, film, television, literature, LGBTQ+ history, and internet culture. Each new game shuffles the pool and selects seven distinct prompts. The AI judge validates answers against the actual selected prompt. The pool is curated prompt wording and topic coverage, not 1,000 separately fact-checked answer keys; review and expand it over time based on player feedback.


## Daily shared challenge (V5 update)

The seven prompts are selected deterministically from the prompt pool using the Eastern Time calendar date as the seed. Everyone playing on the same Eastern Time date receives the same seven prompts, in the same order. The challenge changes at midnight America/New_York (Eastern Time). The date is included in the game and share text so players can compare the same daily round. No database or API changes are required for daily prompt selection.


## Daily challenge reset

The same seven prompts are shown to everyone worldwide for each calendar day in `America/New_York`. The daily key is calculated with the IANA time zone, so the reset happens at midnight Eastern Time and automatically follows EST/EDT daylight-saving changes.
