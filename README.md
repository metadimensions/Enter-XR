# Enter

A WebXR immersive video experience that transforms how you watch videos.

## Features

- Watch YouTube or direct video URLs in an immersive 3D environment
- Portal-based entry animation into the viewing space
- AI-generated fact cards that appear at key moments during playback
- First-person navigation with WASD movement and mouse look
- WebXR support for VR headsets

## Getting Started

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm run dev
```

3. Open in browser and enter a video URL to begin

## Controls

- Click to lock pointer
- WASD to move
- Mouse to look around
- Click or walk toward portal to enter
- Press E to exit portal view

## Backend Setup

The backend service provides YouTube transcript fetching and AI-powered fact card generation.

1. Navigate to backend directory:
```bash
cd backend/python
```

2. Install Python dependencies:
```bash
pip install -r requirements.txt
```

3. Run the backend:
```bash
python app.py
```
