# YouTube Proxy Service (Python + yt-dlp)

This is a simple FastAPI service that uses `yt-dlp` to extract YouTube video URLs. This bypasses YouTube's bot detection and works reliably.

## Quick Setup

### Option 1: Deploy to Railway (Easiest)

1. **Install Railway CLI:**
   ```bash
   npm i -g @railway/cli
   railway login
   ```

2. **Deploy:**
   ```bash
   cd backend/python
   railway init
   railway up
   ```
   
   **Note:** Railway will automatically detect FastAPI and use `uvicorn` to start the app. The `app.py` file must be in the root of the `python/` directory.

3. **Get your service URL** (e.g., `https://your-app.railway.app`)

4. **Set in Supabase:**
   ```bash
   # Use the URL from Railway (add https:// prefix)
   supabase secrets set YTDLP_SERVICE_URL=https://your-app.up.railway.app
   ```
   
   **Note:** Railway URLs typically look like `your-app.up.railway.app` - make sure to include the `https://` prefix!

### Option 2: Deploy to Render

1. Create a new **Web Service** on Render
2. Connect your GitHub repo
3. Set:
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn youtube_proxy_service:app --host 0.0.0.0 --port $PORT`
4. Deploy and get your URL
5. Set `YTDLP_SERVICE_URL` in Supabase

### Option 3: Deploy to Fly.io

```bash
cd backend/python
fly launch
fly deploy
```

### Option 4: Run Locally (for testing)

```bash
cd backend/python
pip install -r requirements.txt
uvicorn youtube_proxy_service:app --reload
```

Then test:
```bash
curl http://localhost:8000/api/youtube/dQw4w9WgXcQ
```

## Configure Frontend

Once deployed, update your frontend `.env` file:

```env
VITE_YOUTUBE_PROXY_URL=https://your-app.up.railway.app
```

**Important:** 
- Use the Railway service URL directly (no `/api/youtube` suffix needed)
- The frontend will automatically append `/api/youtube/{videoId}` to the URL
- Make sure to include `https://` prefix

### Alternative: Use Supabase Edge Function (Optional)

If you prefer to use Supabase Edge Function as a proxy, set the environment variable in Supabase:

```bash
supabase secrets set YTDLP_SERVICE_URL=https://your-service-url.com
```

Or in Supabase Dashboard:
- Go to Edge Functions > youtube-proxy > Settings > Secrets
- Add: `YTDLP_SERVICE_URL` = `https://your-service-url.com`

Then set `VITE_SUPABASE_URL` in your frontend `.env` instead.

## How It Works

1. Frontend requests video URL from Supabase Edge Function
2. Edge Function checks for `YTDLP_SERVICE_URL` environment variable
3. If set, it calls your Python service
4. Python service uses `yt-dlp` to extract the video URL (bypasses bot detection)
5. Returns direct video URL to frontend
6. Frontend uses the URL for VideoTexture

## Why This Works

- `yt-dlp` handles YouTube's bot detection automatically
- Works with encrypted URLs
- Handles age-restricted videos
- Works with region-locked videos
- More reliable than HTML parsing

