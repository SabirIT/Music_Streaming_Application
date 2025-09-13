# Music Streaming

A minimal Flask web app to search YouTube, play audio-only streams with `yt-dlp`, and save favorite songs in a local JSON file.

## Features
- Uses a fixed YouTube Data API v3 key baked into the server (configurable in app.py or via YOUTUBE_API_KEY env var)
- Search songs by name (YouTube Search API)
- Play audio-only in the browser (audio URL extracted with `yt-dlp`)
- Controls: play/pause, volume, save to library
- Saved songs are stored in `data/library.json` (no database)

## Project Structure
\`\`\`
Music-Streaming/
├─ app.py                 # Flask backend
├─ requirements.txt       # Python dependencies
├─ templates/
│  ├─ layout.html         # Base layout + Settings modal + Player bar
│  ├─ index.html          # Home + search
│  └─ library.html        # Saved songs
├─ static/
│  ├─ css/
│  │  └─ styles.css       # Minimal, responsive styles
│  └─ js/
│     └─ main.js          # Frontend logic
├─ data/
│  ├─ library.json        # Saved songs (created and maintained by the app)
│  └─ config.json         # Stores your YouTube API key
└─ README.md
\`\`\`

## Prerequisites
- Python 3.9+ 
- Internet access
- YouTube Data API v3 key
  - In Google Cloud Console, enable “YouTube Data API v3”
  - Create an API key (restrict it as needed)

## Install
1) (Recommended) Create and activate a virtual environment

macOS/Linux:
\`\`\`
python3 -m venv .venv
source .venv/bin/activate
\`\`\`

Windows PowerShell:
\`\`\`
python -m venv .venv
.venv\Scripts\Activate.ps1
\`\`\`

2) Install Python dependencies
\`\`\`
pip install -r requirements.txt
\`\`\`

3) Install/upgrade `yt-dlp` (if needed)
\`\`\`
pip install --upgrade yt-dlp
\`\`\`

## Run
\`\`\`
python app.py
\`\`\`
Open http://127.0.0.1:5000/ in your browser.

## Configure the API key
You do not need to enter a key in the UI. The server uses a fixed key:

- Edit `app.py` and set:
  - `FIXED_YOUTUBE_API_KEY = "YOUR_REAL_YOUTUBE_API_KEY"`
- Or set an environment variable before starting the app:
  - macOS/Linux: `export YOUTUBE_API_KEY="YOUR_REAL_YOUTUBE_API_KEY"`
  - Windows PowerShell: `$env:YOUTUBE_API_KEY="YOUR_REAL_YOUTUBE_API_KEY"`

The Settings UI is read-only and shows that the key is fixed in code.

## Use
1. No setup needed for API key (it is fixed in the server).
2. On Home, search for a song/artist and press Search.
3. Click Play on a result to start audio-only playback.
4. Use the player controls (play/pause, volume) in the bottom bar.
5. Click Save on a result (or the player bar’s Save) to add to your Library.
6. Visit the Library page to manage saved songs (play or remove).

## Notes
- Audio stream URLs are temporary; the app re-extracts them as needed via `/play?video_id=...`.
- Data is stored locally in `data/` as JSON (no database).
- Educational/demo use only; respect YouTube’s Terms and API quotas.

## Troubleshooting
- Search errors: ensure the API key is saved and YouTube Data API v3 is enabled for your key.
- Playback issues: click Play again (browser autoplay policies), check connectivity, or update `yt-dlp`.
- If you see extraction errors, upgrade `yt-dlp` and retry.
