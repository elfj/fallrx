# FallRx — AI-Powered Fall Prevention Prescription Generator

An evidence-based clinical decision support system that generates personalized, technology-assisted fall prevention training programs for rehabilitation physicians.

**Live Demo**: https://fallrx.vercel.app

## Features

- **Risk Stratification** — Automatic fall risk classification (Low / Medium / High) based on BBS, TUG, FES-I or ABC, and fall history
- **5-Category Training Plan** — Comprehensive exercise prescription covering balance, resistance, aerobic, flexibility, and functional training with cognitive dual-task integration
- **Audience-Adaptive Output** — Adjusts language and recommendations for rehab professionals, general medical staff, or patient home programs
- **Exercise Setting Aware** — Tailors equipment and modality recommendations for clinical, home-based, or community settings
- **Video Gait Analysis** — Upload a walking video (10-20s) for AI-powered gait pattern analysis via Claude Vision
  - Lateral (sagittal) and frontal (coronal) plane analysis
  - Straight-line walking and TUG test support
  - Automatic frame extraction (10 frames, 512px, JPEG 70%)
- **FRID Detection** — Flags fall-risk increasing drugs for physician review
- **Safety Alerts** — Evidence-based safety considerations tailored to patient profile
- **Free-Text Clinical Description** — Describe the patient in your own words; AI extracts diagnoses, medications, goals, and limitations automatically
- **Print / PDF** — One-click prescription export
- **Usage Analytics** — Background counter tracking page views and reports generated (Upstash Redis)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| AI Backend | Claude Sonnet 4.5 via Anthropic API |
| Vision | Claude Vision (multimodal, base64 frames) |
| Analytics | Upstash Redis (page views & report counter) |
| Hosting | Vercel (Serverless, streaming) |

## Architecture

```
src/
├── app/
│   ├── page.tsx              # Main UI (patient form, video upload, prescription display)
│   ├── api/generate/route.ts # Streaming API route (Claude API integration)
│   ├── api/stats/route.ts    # Usage analytics API (page views & report counter)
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

| Risk Level | BBS | TUG | FES-I | ABC | Falls/Year |
|-----------|-----|-----|-------|-----|------------|
| Low | >= 45 | < 12s | 16-23 | > 80% | 0 |
| Medium | 35-44 | 12-20s | 24-35 | 50-80% | 1 |
| High | < 35 | > 20s | > 35 | < 50% | >= 2 |

FES-I and ABC are both optional — use whichever scale is available in your clinical setting.

### Intervention-Goal Mapping

The system includes explicit know-how linking clinical goals to interventions:

- Improve dynamic balance → Perturbation platform, reactive step training
- Improve gait speed → Progressive treadmill training (m/s)
- Reduce fear of falling → Graded exposure, VR exergames, Tai Chi
- Improve lower-limb strength → Progressive resistance training
- Improve dual-task capacity → Cognitive-motor dual-task training

### Five Exercise Categories

Each training phase covers all five categories:

1. **Balance Training** — Static, dynamic, and reactive balance
2. **Resistance Training** — Lower limb, core strengthening
3. **Aerobic Training** — Walking, cycling, aquatic exercise
4. **Flexibility Training** — Stretching, mobility, Tai Chi
5. **Functional Training** — ADL-specific, community mobility

### Tiered Intervention

- **Low Risk** — Home/community: Otago-style exercises, Tai Chi, tablet exergames
- **Medium Risk** — Outpatient structured: dual-task treadmill, perturbation platforms, VR
- **High Risk** — Supervised intensive: exoskeleton gait training, body-weight support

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

### Usage Analytics (Optional)

To enable the page view / report counter, set up [Upstash Redis](https://console.upstash.com) (free tier):

1. Create a Redis database at https://console.upstash.com
2. Add environment variables in Vercel → Settings → Environment Variables:
   - `KV_REST_API_URL` = your Upstash REST URL
   - `KV_REST_API_TOKEN` = your Upstash REST Token
3. Redeploy: `npx vercel --prod --yes`

## Key Implementation Details

### Streaming Response
The API route uses token-by-token streaming to avoid Vercel's serverless function timeout (60s on Hobby plan). An immediate first byte is sent to establish the connection before Claude begins generating.

### JSON Auto-Repair
LLM-generated JSON can have missing commas or be truncated mid-string. The frontend includes a state-machine JSON repair that:
1. Tracks string/escape/delimiter state character-by-character
2. Detects unterminated strings and closes them at the truncation point
3. Counts unclosed `[` `{` delimiters and appends matching closers
4. Inserts missing commas at positions reported by `JSON.parse()`

### Usage Analytics
Background counter using Upstash Redis tracks page views and reports generated. Displayed in the footer. Gracefully degrades to showing 0 if Redis is not configured.

### Video Frame Extraction
Client-side extraction using HTML5 `<video>` + `<canvas>`:
- Extracts up to 10 evenly-spaced frames
- Scales to max 512px (longest side)
- JPEG quality 70% for bandwidth efficiency
- Frames sent as base64 in the API request

### Unit Consistency
All speed values in the system use metric units (m/s). The system prompt enforces this to prevent mixed unit output (e.g., mph vs m/s).

## Author

**Prof. Che-Wei Lin, PhD**
Department of Biomedical Engineering, National Cheng Kung University (NCKU)
Email: lincw@mail.ncku.edu.tw

Presented at the 2026 Taiwan Academy of Physical Medicine and Rehabilitation Annual Meeting (March 14-15, 2026, Taipei).

## License

For academic and research use. Not intended for clinical deployment without physician oversight.
