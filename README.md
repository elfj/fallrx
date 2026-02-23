# FallRx — AI-Powered Fall Prevention Prescription Generator

An evidence-based clinical decision support system that generates personalized, technology-assisted fall prevention training programs for rehabilitation physicians.

**Live Demo**: https://fallrx.vercel.app

## Features

- **Risk Stratification** — Automatic fall risk classification (Low / Medium / High) based on BBS, TUG, FES-I, and fall history
- **3-Phase Training Plan** — Personalized dual-task exercise prescription with motor tasks, cognitive tasks, dosage, and technology recommendations
- **Video Gait Analysis** — Upload a walking video (10-20s) for AI-powered gait pattern analysis via Claude Vision
  - Lateral (sagittal) and frontal (coronal) plane analysis
  - Straight-line walking and TUG test support
  - Automatic frame extraction (10 frames, 512px, JPEG 70%)
- **FRID Detection** — Flags fall-risk increasing drugs for physician review
- **Safety Alerts** — Evidence-based safety considerations tailored to patient profile
- **Print / PDF** — One-click prescription export

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| AI Backend | Claude Sonnet 4.5 via Anthropic API |
| Vision | Claude Vision (multimodal, base64 frames) |
| Hosting | Vercel (Serverless, streaming) |

## Architecture

```
src/
├── app/
│   ├── page.tsx              # Main UI (patient form, video upload, prescription display)
│   ├── api/generate/route.ts # Streaming API route (Claude API integration)
│   ├── globals.css           # Tailwind CSS theme
│   └── layout.tsx            # Root layout with metadata
└── lib/
    ├── prompts.ts            # System prompt (clinical knowledge) + user prompt builder
    └── types.ts              # TypeScript interfaces (PatientData, Prescription, VideoConfig)
```

## Clinical Knowledge Base

The system prompt encodes evidence from:

- Sherrington et al. Cochrane 2019 — Exercise for fall prevention (dosage guidelines)
- Okubo et al. J Gerontol A 2022 — Reactive Balance Training meta-analysis (29 RCTs)
- Mirelman et al. Lancet 2016 — V-TIME VR dual-task trial
- Chen et al. SAGE Open Med 2025 — VR balance training meta-analysis
- Lee et al. Health Informatics J 2024 — ICT-based fall prevention (RR=0.63)

### Risk Stratification

| Risk Level | BBS | TUG | FES-I | Falls/Year |
|-----------|-----|-----|-------|------------|
| Low | >= 45 | < 12s | 16-23 | 0 |
| Medium | 35-44 | 12-20s | 24-35 | 1 |
| High | < 35 | > 20s | > 35 | >= 2 |

### Tiered Intervention

- **Low Risk** — Home/community: tablet exergames, wearable monitors
- **Medium Risk** — Outpatient VR: dual-task treadmill, perturbation platforms
- **High Risk** — Robot-assisted: exoskeleton gait training, suspension systems

## Setup

### Prerequisites

- Node.js >= 18
- Anthropic API key ([console.anthropic.com](https://console.anthropic.com))

### Local Development

```bash
git clone <repo-url>
cd fallrx
npm install

# Create .env.local with your API key
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env.local

npm run dev
# Open http://localhost:3000
```

### Deploy to Vercel

```bash
npx vercel login
npx vercel --prod --yes

# Set the API key as an environment variable
echo "sk-ant-..." | npx vercel env add ANTHROPIC_API_KEY production
npx vercel --prod --yes  # Redeploy to pick up the env var
```

## Key Implementation Details

### Streaming Response
The API route uses token-by-token streaming to avoid Vercel's serverless function timeout (60s on Hobby plan). An immediate first byte is sent to establish the connection before Claude begins generating.

### JSON Auto-Repair
LLM-generated JSON can have missing commas or be truncated. The frontend includes a repair loop that:
1. Detects error position from `JSON.parse()` exceptions
2. Inserts missing commas at the reported position
3. Closes unclosed brackets/braces for truncated responses
4. Retries up to 20 times

### Video Frame Extraction
Client-side extraction using HTML5 `<video>` + `<canvas>`:
- Extracts up to 10 evenly-spaced frames
- Scales to max 512px (longest side)
- JPEG quality 70% for bandwidth efficiency
- Frames sent as base64 in the API request

## Access Control

Simple client-side password gate (sessionStorage-based). Password is configured in `page.tsx` as `ACCESS_PASSWORD`.

## Author

**Prof. Che-Wei Lin, PhD**
Department of Biomedical Engineering, National Cheng Kung University

Presented at the 2026 Taiwan Academy of Physical Medicine and Rehabilitation Annual Meeting (March 14-15, 2026, Taipei).

## License

For academic and research use. Not intended for clinical deployment without physician oversight.
