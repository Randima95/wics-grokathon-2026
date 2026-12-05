# OmniCura

**Know the cost. Trust the booking.**

One place to compare what a visit will cost and how reliable the appointment is, before you book.

Frontend-only demo using synthetic data. No real patient information, no real authentication, no real calendar APIs.

## Features

- Search by symptom or specialty (20 specialties)
- Insurance provider + in-network / out-of-network status
- Estimated out-of-pocket cost (range + formula). Label: “Estimate, not a guarantee.”
- Reliability score, cancellation rate badge, cancellation fee, double-booking indicator
- Availability calendar (next 14 days, 30-minute slots)
- Demo sign-up / log-in (localStorage only)
- Simulated calendar conflict check (Google / Outlook / Apple)
- Compare up to 3 providers
- How it works page

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # cost calculator unit tests (7 tests)
npm run build
```

## Deploy

Netlify or Vercel: use the included config files. No backend required.

## Notes

- All providers, prices, availability, and busy times are synthetic.
- Symptom text is not stored.
- Demo account warning: “Demo account. Do not use a real password.”
- Calendar note: “Demo: calendar is simulated.”
- Not medical advice. For emergencies, call 911.
