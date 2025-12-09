# Enter VR Backend

FastAPI backend service for the Enter VR application.

## Features

- YouTube video proxy (bypass CORS for VR playback)
- YouTube transcript fetching
- AI-powered fact card generation using Claude

## Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /` | Service info |
| `GET /health` | Health check |
| `GET /api/youtube/{video_id}` | Get direct video URL |
| `GET /api/youtube/{video_id}/stream` | Stream video (CORS proxy) |
| `GET /api/youtube/{video_id}/transcript` | Get video transcript |
| `GET /api/youtube/{video_id}/fact-cards` | Generate AI fact cards |

## Deploy to Railway

### 1. Create Railway Project

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login to Railway
railway login

# Initialize project (from backend/python directory)
cd backend/python
railway init
```

### 2. Set Environment Variables

In Railway dashboard, add these environment variables:

```
ANTHROPIC_API_KEY=sk-ant-api03-...  # For AI fact card generation
PORT=8000                            # Railway sets this automatically
```

### 3. Deploy

```bash
railway up
```

Or connect your GitHub repo for automatic deployments.

### 4. Get Your URL

After deployment, Railway will provide a URL like:
`https://your-app.up.railway.app`

Update your frontend `.env`:
```
VITE_BACKEND_URL=https://your-app.up.railway.app
```

## Local Development

```bash
# Install dependencies
pip install -r requirements.txt

# Set environment variables (optional, for AI features)
export ANTHROPIC_API_KEY=sk-ant-...

# Run server
python app.py

# Or with uvicorn directly
uvicorn app:app --reload --port 8000
```

## API Usage Examples

### Get Transcript

```bash
curl http://localhost:8000/api/youtube/dQw4w9WgXcQ/transcript
```

### Generate Fact Cards

```bash
curl "http://localhost:8000/api/youtube/dQw4w9WgXcQ/fact-cards?use_ai=true"
```

Response:
```json
{
  "video_id": "dQw4w9WgXcQ",
  "title": "Rick Astley - Never Gonna Give You Up",
  "duration": 213,
  "fact_cards": [
    {
      "timestamp": 30,
      "title": "Fun Fact",
      "content": "This song was released in 1987...",
      "duration": 45
    }
  ]
}
```

## Notes

- YouTube fact cards require the video to have captions/subtitles
- AI generation uses Claude 3 Haiku for speed and cost efficiency
- Falls back to basic fact cards if AI unavailable or no transcript
- For VR playback, use direct video URLs (YouTube iframes don't work in WebXR)
