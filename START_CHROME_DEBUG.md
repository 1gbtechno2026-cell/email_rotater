# 🚀 How to Start Chrome with Remote Debugging Port

## ⚠️ Error You're Getting
```
❌ Error: Cannot connect to Chrome. Start Chrome with: --remote-debugging-port=9222
```

**This means:** Chrome is NOT running with debugging enabled. You need to start it correctly!

---

## ✅ How to Fix It

### **Option 1: Mac - Using Terminal (RECOMMENDED)**

**Step 1: Open Terminal**
- Press `Cmd + Space`
- Type `Terminal`
- Press Enter

**Step 2: Paste this command**
```bash
open -a "Google Chrome" --args --remote-debugging-port=9222
```

**Step 3: Press Enter**
- Chrome will open in a new window
- You'll see a blank tab

**That's it!** Chrome is now ready for debugging.

---

### **Option 2: Mac - Quick AppleScript**

```bash
osascript -e 'tell application "Google Chrome" to do shell script "open -a \"Google Chrome\" --args --remote-debugging-port=9222"'
```

---

### **Option 3: Windows - Using Command Prompt**

**Step 1: Open Command Prompt**
- Press `Win + R`
- Type `cmd`
- Press Enter

**Step 2: Paste this command**
```cmd
"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
```

**Step 3: Press Enter**
- Chrome will open in a new window

---

### **Option 4: Windows - Using PowerShell**

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
```

---

### **Option 5: Linux**

```bash
google-chrome --remote-debugging-port=9222 &
```

Or if using Chromium:
```bash
chromium --remote-debugging-port=9222 &
```

---

## ✅ Verify It's Working

### **Check 1: Chrome Window Should Appear**
- Chrome opens normally
- You see a blank tab or home page
- **This is correct!**

### **Check 2: Test Connection**

Open another terminal and run:

**Mac/Linux:**
```bash
curl http://localhost:9222/json
```

**Windows (PowerShell):**
```powershell
Invoke-WebRequest http://localhost:9222/json
```

**You should see:**
```json
[ { "description": "", "devtoolsFrontendUrl": "...", ... } ]
```

If you see this ✅ Chrome is properly connected!

---

## 🔄 Then Start Your App

**In a NEW terminal window** (keep Chrome running in the first one):

```bash
cd /Users/it_admin_1gbtechno/Desktop/playwright-session
npm start
```

This will:
1. Start your server on http://localhost:3000
2. Connect to Chrome via port 9222
3. Automatically capture your Gmail session!

---

## 🎯 Complete Workflow

### **Terminal 1: Start Chrome (keep this open)**
```bash
# Mac
open -a "Google Chrome" --args --remote-debugging-port=9222

# Or Windows
"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
```

### **Terminal 2: Start your app (in a new window)**
```bash
cd /Users/it_admin_1gbtechno/Desktop/playwright-session
npm start
```

### **Browser: Go to your UI**
Open http://localhost:3000 in your browser

### **Phase 0: Capture Gmail**
1. Go to Phase 0 tab
2. Chrome window (from Terminal 1) is already open
3. Manually log into Gmail in that Chrome window
4. Click "Capture Session" button
5. Done! 🎉

---

## ❌ Troubleshooting

### **"Port 9222 already in use"**
- Another Chrome instance is running on that port
- Kill it: `lsof -i :9222` (Mac/Linux)
- Or: Restart your computer

### **"Chrome not found"**
- Chrome is not installed
- Install from: https://www.google.com/chrome/
- Or use Brave: `open -a "Brave Browser" --args --remote-debugging-port=9222`

### **"Cannot connect even after starting Chrome"**
- Make sure you used the EXACT command above
- Check port 9222 is not blocked by firewall
- Try restarting Chrome

### **"Chrome closes immediately"**
- Chrome might have been running already
- Kill all Chrome: `pkill -9 Chrome` (Mac) or Task Manager (Windows)
- Then run the command again

---

## ✨ Pro Tips

### **Tip 1: Keep Chrome running**
- Do NOT close the Chrome window from Terminal 1
- Keep it open while you use the app
- It's normal if it stays blank

### **Tip 2: Use real Chrome, not Chromium**
- The command uses "Google Chrome"
- Chromium is detected more easily by Google
- Stick with Chrome for best results

### **Tip 3: Multiple instances**
- You can run multiple Chrome windows if you want
- Each needs a different port: `--remote-debugging-port=9223`, `9224`, etc.
- For now, just use 9222

### **Tip 4: Clean shutdown**
- When done, just close the Chrome window
- Then `Ctrl+C` in Terminal 2 to stop your server

---

## 🎁 All-In-One Script (Mac)

Save this as `start-chrome.sh`:

```bash
#!/bin/bash
echo "🚀 Starting Chrome with debugging port 9222..."
open -a "Google Chrome" --args --remote-debugging-port=9222
echo "✅ Chrome started!"
echo "💡 Now run: npm start"
```

Then:
```bash
chmod +x start-chrome.sh
./start-chrome.sh
```

---

## 🎯 Next Steps

1. ✅ Start Chrome with debugging port (this file)
2. ✅ Run `npm start` in another terminal
3. ✅ Go to http://localhost:3000
4. ✅ Phase 0: Log into Gmail manually in Chrome
5. ✅ Click "Capture Session"
6. ✅ Continue to Phase 1 and batch process!

---

**Everything is set up correctly!** 🎉

Just follow the steps above and you're good to go!
