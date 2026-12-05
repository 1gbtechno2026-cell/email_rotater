# 🔐 Stealth Session Saver

Save browser sessions with anti-detection features using a beautiful web UI. Perfect for capturing authenticated cookies and session data while evading bot detection.

## ✨ Features

- **Web UI** - Clean, modern interface to paste URLs
- **Real-time Console** - See all server logs streaming in the browser
- **Anti-Detection** - Comprehensive stealth mode with:
  - Automated Chromium evasion flags
  - Client-side webdriver masking
  - Chrome runtime mocking
  - Permission query spoofing
  - Realistic navigator properties
- **Easy Session Saving** - Click a button to save when ready (no terminal needed!)
- **Session Persistence** - Saves to `session.json` for future use

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the Server
```bash
npm start
```

The server will launch at `http://localhost:3000`

### 3. Use the UI

1. **Paste URL** - Enter any URL in the input field
2. **Open Browser** - Click the button to launch a stealth browser
3. **Watch Logs** - See real-time console output in the browser
4. **Log In** - Log in manually in the opened browser window
5. **Save Session** - Click the "Save Session & Close Browser" button when done
6. **Done!** - Session saved to `session.json`

## 📋 Console Output in Browser

All server logs now stream directly to your browser UI:

```
📱 Launching stealth browser with URL: https://example.com
🌐 Navigating to URL...
====================================================
✅ Browser launched in stealth mode!
Log in manually in the browser window.
Once you are fully logged in, click the Save button.
====================================================
💾 Saving session...
✅ Session saved to /path/to/session.json
```

## 🎯 Use Cases

- Capture authenticated sessions for automation testing
- Store login cookies for headless browsers
- Evade basic bot detection while logging in
- Build session management tools

## 📁 Project Structure

```
playwright-session/
├── index.html           # Web UI frontend
├── server.js            # Express server with WebSocket
├── save-session.mjs     # CLI alternative (optional)
├── stealth.js           # Stealth utilities library
├── package.json         # Dependencies
└── session.json         # Generated session file (after saving)
```

## 🛠️ Advanced Options

### Environment Variables

```bash
BRAVE_PATH=/path/to/brave      # Use Brave browser instead
CHROME_PATH=/path/to/chrome    # Use Chrome browser instead
```

### CLI Alternative

If you prefer the terminal version:

```bash
node save-session.mjs https://example.com
```

## ⚠️ Legal Notice

This tool is designed for authorized security testing, automation, and development purposes only. Always ensure you have permission before accessing any website or service. Respect robots.txt and terms of service.

## 🤝 Contributing

Feel free to extend this tool with additional features or improvements!

---

**Happy session saving!** 🎉
