from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import List, Optional
import yt_dlp
import os
import httpx
import traceback
import json
import re

try:
    from youtube_transcript_api import YouTubeTranscriptApi
    from youtube_transcript_api._errors import TranscriptsDisabled, NoTranscriptFound
    TRANSCRIPT_API_AVAILABLE = True
except ImportError:
    TRANSCRIPT_API_AVAILABLE = False

app = FastAPI(title="Enter VR Backend", description="YouTube proxy and Fact Card generation service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class FactCard(BaseModel):
    timestamp: float
    title: str
    content: str
    duration: Optional[float] = 60.0

class FactCardsResponse(BaseModel):
    video_id: str
    title: str
    duration: float
    fact_cards: List[FactCard]

class TranscriptSegment(BaseModel):
    text: str
    start: float
    duration: float

class TranscriptResponse(BaseModel):
    video_id: str
    title: str
    segments: List[TranscriptSegment]
    full_text: str

@app.get("/")
async def root():
    return {
        "message": "Enter VR Backend Service",
        "endpoints": {
            "video_url": "/api/youtube/{video_id}",
            "video_stream": "/api/youtube/{video_id}/stream",
            "transcript": "/api/youtube/{video_id}/transcript",
            "fact_cards": "/api/youtube/{video_id}/fact-cards",
        },
        "docs": "/docs"
    }

@app.get("/health")
async def health():
    return {"status": "healthy"}

async def fetch_youtube_transcript(video_id: str) -> dict:
    title = "Unknown"
    duration = 0
    
    try:
        ydl_opts = {'quiet': True, 'no_warnings': True, 'skip_download': True}
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(f'https://www.youtube.com/watch?v={video_id}', download=False)
            title = info.get('title', 'Unknown')
            duration = info.get('duration', 0)
    except Exception as e:
        pass
    
    segments = []
    full_text = ""
    
    if TRANSCRIPT_API_AVAILABLE:
        try:
            api = YouTubeTranscriptApi()
            transcript_data = api.fetch(video_id)
            
            for item in transcript_data:
                segments.append({
                    'text': item.text,
                    'start': item.start,
                    'duration': getattr(item, 'duration', 0)
                })
                full_text += item.text + " "
                
        except TranscriptsDisabled:
            pass
        except NoTranscriptFound:
            pass
        except Exception as e:
            traceback.print_exc()
    
    if not segments:
        raise HTTPException(status_code=404, detail="No transcript available for this video")
    
    return {
        'video_id': video_id,
        'title': title,
        'duration': duration,
        'segments': segments,
        'full_text': full_text.strip()
    }

@app.get("/api/youtube/{video_id}/transcript", response_model=TranscriptResponse)
async def get_transcript(video_id: str):
    if not video_id or len(video_id) != 11:
        raise HTTPException(status_code=400, detail="Invalid video ID format")
    
    transcript_data = await fetch_youtube_transcript(video_id)
    
    if not transcript_data['segments']:
        raise HTTPException(status_code=404, detail="No transcript available for this video")
    
    return transcript_data

CLAUDE_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")

async def generate_fact_cards_with_claude(transcript: dict, video_duration: float) -> List[dict]:
    if not CLAUDE_API_KEY:
        return generate_fallback_fact_cards(transcript, video_duration)
    
    transcript_with_times = []
    for seg in transcript['segments'][:200]:
        minutes = int(seg['start'] // 60)
        seconds = int(seg['start'] % 60)
        transcript_with_times.append(f"[{minutes:02d}:{seconds:02d}] {seg['text']}")
    
    transcript_text = "\n".join(transcript_with_times)
    
    prompt = f"""Analyze this YouTube video transcript and generate educational fact cards that appear at specific timestamps during playback.

Video Title: {transcript['title']}
Video Duration: {int(video_duration // 60)} minutes {int(video_duration % 60)} seconds

Transcript:
{transcript_text}

Generate 5-8 fact cards with the following requirements:
1. Each fact card should appear at a meaningful moment in the video
2. The timestamp should be when the topic is being discussed
3. Facts should be interesting, educational, and add value
4. Keep content concise (1-2 sentences)
5. Space the cards throughout the video (not all at the beginning)

Return ONLY a JSON array with this exact format (no other text):
[
  {{"timestamp": 30, "title": "Key Point", "content": "Brief interesting fact about what's being discussed", "duration": 45}},
  {{"timestamp": 90, "title": "Did You Know?", "content": "Another interesting fact", "duration": 45}}
]

Important: timestamps should be in seconds, duration is how long to show the card (30-60 seconds recommended)."""

    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key": CLAUDE_API_KEY,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
                json={
                    "model": "claude-3-haiku-20240307",
                    "max_tokens": 2048,
                    "messages": [
                        {"role": "user", "content": prompt}
                    ]
                },
                timeout=60.0
            )
            
            if response.status_code == 200:
                result = response.json()
                content = result.get('content', [{}])[0].get('text', '[]')
                
                json_match = re.search(r'\[[\s\S]*\]', content)
                if json_match:
                    fact_cards = json.loads(json_match.group())
                    valid_cards = []
                    for card in fact_cards:
                        if all(k in card for k in ['timestamp', 'title', 'content']):
                            valid_cards.append({
                                'timestamp': float(card['timestamp']),
                                'title': str(card['title']),
                                'content': str(card['content']),
                                'duration': float(card.get('duration', 45))
                            })
                    return valid_cards
                
    except Exception as e:
        traceback.print_exc()
    
    return generate_fallback_fact_cards(transcript, video_duration)

def generate_fallback_fact_cards(transcript: dict, video_duration: float) -> List[dict]:
    cards = []
    
    fixed_intervals = [15, 45, 90, 150, 240, 360, 600, 900]
    
    intervals = [t for t in fixed_intervals if t < video_duration - 30]
    
    if len(intervals) < 3 and video_duration > 60:
        intervals = [15, 30, 60]
    
    titles = ["Key Point", "Highlight", "Note", "Did You Know?", "Insight", "Summary", "Fun Fact", "Takeaway"]
    
    for i, timestamp in enumerate(intervals):
        nearest_text = ""
        for seg in transcript['segments']:
            if seg['start'] <= timestamp <= seg['start'] + seg['duration'] + 10:
                nearest_text = seg['text'][:150]
                break
        
        if not nearest_text and transcript['segments']:
            closest = min(transcript['segments'], key=lambda s: abs(s['start'] - timestamp))
            nearest_text = closest['text'][:150]
        
        cards.append({
            'timestamp': float(timestamp),
            'title': titles[i % len(titles)],
            'content': nearest_text if nearest_text else f"Key moment at {int(timestamp//60)}:{int(timestamp%60):02d}",
            'duration': 45.0
        })
    
    return cards

@app.get("/api/youtube/{video_id}/fact-cards", response_model=FactCardsResponse)
async def get_fact_cards(video_id: str, use_ai: bool = True):
    if not video_id or len(video_id) != 11:
        raise HTTPException(status_code=400, detail="Invalid video ID format")
    
    try:
        transcript_data = await fetch_youtube_transcript(video_id)
    except HTTPException as e:
        if e.status_code == 404:
            return {
                'video_id': video_id,
                'title': 'Unknown',
                'duration': 0,
                'fact_cards': [
                    {'timestamp': 10, 'title': 'Welcome', 'content': 'Enjoy the immersive video experience!', 'duration': 45},
                    {'timestamp': 60, 'title': 'Tip', 'content': 'Use WASD to move and mouse to look around.', 'duration': 45},
                    {'timestamp': 120, 'title': 'Note', 'content': 'Press E to exit the portal view.', 'duration': 45}
                ]
            }
        raise
    
    if not transcript_data['segments']:
        raise HTTPException(status_code=404, detail="No transcript available for this video")
    
    if use_ai:
        fact_cards = await generate_fact_cards_with_claude(
            transcript_data, 
            transcript_data['duration']
        )
    else:
        fact_cards = generate_fallback_fact_cards(
            transcript_data,
            transcript_data['duration']
        )
    
    return {
        'video_id': video_id,
        'title': transcript_data['title'],
        'duration': transcript_data['duration'],
        'fact_cards': fact_cards
    }

@app.get("/api/youtube/{video_id}")
async def get_video_url(video_id: str):
    if not video_id or len(video_id) != 11:
        raise HTTPException(status_code=400, detail="Invalid video ID format")
    
    ydl_opts = {
        'format': 'best[ext=mp4]/best',
        'quiet': True,
        'no_warnings': True,
        'no_check_certificate': True,
    }
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            video_url = f'https://www.youtube.com/watch?v={video_id}'
            info = ydl.extract_info(video_url, download=False)
            
            video_url_direct = info.get('url')
            if not video_url_direct:
                formats = info.get('formats', [])
                if formats:
                    best_format = max(formats, key=lambda f: f.get('height', 0) or 0)
                    video_url_direct = best_format.get('url')
            
            if not video_url_direct:
                raise HTTPException(status_code=500, detail="Could not extract video URL")
            
            return {
                'url': video_url_direct,
                'format': {
                    'quality': f"{info.get('height', 'unknown')}p",
                    'mimeType': 'video/mp4',
                    'hasVideo': True,
                    'hasAudio': True,
                },
                'videoId': video_id,
                'title': info.get('title', ''),
                'duration': info.get('duration', 0),
            }
    except yt_dlp.utils.DownloadError as e:
        raise HTTPException(status_code=404, detail=f"Video not found: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error extracting video: {str(e)}")

@app.get("/api/youtube/{video_id}/stream")
async def stream_video(video_id: str, request: Request):
    if not video_id or len(video_id) != 11:
        raise HTTPException(status_code=400, detail="Invalid video ID format")
    
    ydl_opts = {
        'format': 'best[ext=mp4]/best',
        'quiet': True,
        'no_warnings': True,
        'no_check_certificate': True,
    }
    
    video_url = f'https://www.youtube.com/watch?v={video_id}'
    
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(video_url, download=False)
            
            video_url_direct = info.get('url')
            if not video_url_direct:
                formats = info.get('formats', [])
                if formats:
                    for fmt in sorted(formats, key=lambda f: f.get('height', 0) or 0, reverse=True):
                        if fmt.get('url'):
                            video_url_direct = fmt.get('url')
                            break
            
            if not video_url_direct:
                raise HTTPException(status_code=500, detail="Could not extract video URL")
            
            range_header = request.headers.get('range')
            headers = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': '*/*',
                'Referer': 'https://www.youtube.com/',
            }
            
            if range_header:
                headers['Range'] = range_header
            
            async with httpx.AsyncClient(timeout=300.0, follow_redirects=True) as client:
                async with client.stream('GET', video_url_direct, headers=headers) as response:
                    if response.status_code in [200, 206]:
                        content_type = response.headers.get('Content-Type', 'video/mp4')
                        stream_headers = {
                            'Content-Type': content_type,
                            'Accept-Ranges': 'bytes',
                        }
                        
                        if response.headers.get('Content-Length'):
                            stream_headers['Content-Length'] = response.headers['Content-Length']
                        if response.headers.get('Content-Range'):
                            stream_headers['Content-Range'] = response.headers['Content-Range']
                        
                        return StreamingResponse(
                            response.aiter_bytes(chunk_size=8192),
                            status_code=response.status_code,
                            headers=stream_headers,
                            media_type=content_type
                        )
                    
                    raise HTTPException(status_code=response.status_code, detail="Failed to fetch video")
                    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error streaming video: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
