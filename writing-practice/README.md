# Writing Practice Service

Japanese handwriting practice service with OCR and AI feedback.

## Prerequisites

- Python 3.10+
- Go backend running on port 8080 (see lang-portal README for setup)
- Environment variables configured (see below)

## Environment Variables

Create a `.env` file in the `writing-practice/` directory:

```bash
# Clerk JWT Configuration
CLERK_JWKS_URL=https://clerk.your-domain.com/.well-known/jwks.json
# OR
CLERK_ISSUER=https://clerk.your-domain.com

# Go Backend URL (required)
GO_BACKEND_URL=http://localhost:8080

# Groq API Key (for AI feedback)
GROQ_API_KEY=your_groq_api_key
LLM_MODEL=openai/gpt-oss-20b
LLM_MAX_TOKENS=1536
LLM_TEMPERATURE=0.3

# Google Cloud Vision API (for OCR)
GOOGLE_API_KEY=your_google_api_key

# Kanji OCR rollout toggles
KANJI_OCR_V2_ENABLED=true
KANJI_OCR_DEBUG=false
```

The model settings above are optional overrides. Select a Groq model with [JSON object support](https://console.groq.com/docs/structured-outputs) for generating practice sentences. Each request uses the same completion limit, including reasoning. If you previously set a 100-token limit for short feedback, remove that override to use the new default. Both GPT-OSS sizes use [low reasoning effort](https://console.groq.com/docs/reasoning) and exclude reasoning from responses.

## Starting the Service

1. **Ensure Go backend is running:**
   ```bash
   cd lang-portal
   make dev  # Starts Go backend on port 8080
   ```

2. **Start the writing practice service:**
   ```bash
   cd writing-practice
   uv run --frozen uvicorn api:api --reload --port 8001
   ```

## API Endpoints

- `GET /api/writing/kanji/random` - Get a random kanji with SVG stroke data
- `POST /api/writing/kanji/feedback` - Submit kanji drawing for feedback
- `GET /api/writing/random-sentence` - Get a random sentence for practice
- `POST /api/writing/feedback-sentence` - Submit sentence writing for feedback
- `GET /api/writing/random-word-sentence` - Get a random word and generate sentence
- `POST /api/writing/feedback-word` - Submit word writing for feedback

## Troubleshooting

### "Connection refused" errors

If you see errors like:
```
Failed to call Go backend API: Connection refused
```

This means the Go backend is not running. Start it with:
```bash
cd lang-portal
make dev
```

The Go backend must be running on `http://localhost:8080` (or the URL specified in `GO_BACKEND_URL`).
