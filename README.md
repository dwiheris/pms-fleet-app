# Ship Status Tracker

Web app for tracking vessel status, reports, PMS data, certificates, class status, critical spares, defects, noon reports, and outstanding requisitions.

## Development

```bash
npm install
npm run dev
```

Create a local `.env` from `.env.example` before running features that use Supabase or OpenAI.

## Build

```bash
npm run build
```

The app is configured for TanStack Start with Nitro's Cloudflare module preset.

## Deploy

Deployment is configured in `.github/workflows/deploy-cloudflare.yml`.

Add these GitHub repository secrets before pushing to `main`:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `OPENAI_API_KEY`

After the secrets are set, every push to `main` runs the production build and deploys with `npx nitro deploy --prebuilt`.
