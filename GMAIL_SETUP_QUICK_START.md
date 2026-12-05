# 🚀 Gmail Session Capture - Quick Start

## 🎉 System Ready!

The Gmail session capture system has been fully integrated into your Stealth Session Processor.

---

## 📋 New Workflow

```
Phase 0: Capture Gmail Session (Optional)
   ↓
Phase 1: Upload Excel
   ↓
Phase 2: Preview Data
   ↓
Phase 3A: Setup Additional Sessions (if needed)
   ↓
Phase 3B: Batch Process (uses Gmail session automatically!)
```

---

## ⚡ Quick Start Guide

### **Step 1: Start Server**
```bash
npm start
```

Go to: `http://localhost:3000`

### **Step 2: Open Chrome with Debugging**

**On Mac:**
```bash
open -a "Google Chrome" --args --remote-debugging-port=9222
```

**On Windows:**
```cmd
"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
```

**On Linux:**
```bash
google-chrome --remote-debugging-port=9222
```

### **Step 3: Manually Log Into Gmail**
- Chrome window opens
- Navigate to Gmail
- Enter your email
- Enter your password
- Complete 2FA if needed
- Fully logged in!

### **Step 4: Capture Session**
- Go back to browser with Stealth UI (Phase 0)
- Click "💾 Capture Gmail Session" button
- System extracts cookies and tokens
- Status shows: ✅ Session Captured

### **Step 5: Batch Process**
- Phase 1: Upload Excel with emails
- Phase 2: Preview data
- Phase 3B: Batch process
- System automatically uses Gmail session (no re-login needed!)

---

## 🎯 What Gets Captured

✅ **Gmail Cookies** (authentication)  
✅ **Session Tokens** (access)  
✅ **Local Storage** (settings)  
✅ **IndexedDB** (Gmail data)  

**Result:** You're logged in for batch processing!

---

## 📊 Session Lifetime

- **Valid for:** 14 days
- **Storage:** Local (gmail_session.json)
- **Reusable:** Unlimited batches in those 14 days
- **No passwords:** Only cookies stored

---

## 🔄 Usage Examples

### **Example 1: Send Emails from Gmail**
```
1. Capture Gmail session
2. Upload emails list (Excel)
3. Batch process automatically sends emails
```

### **Example 2: Multiple Accounts**
```
1. Capture Gmail Session 1 (Account A)
2. For Account B, use Phase 3A multi-session
3. Batch processes both accounts simultaneously
```

### **Example 3: Reuse Session Later**
```
Day 1: Capture session
Days 2-14: Use same session for multiple batches
Day 15: Session expires - capture new one
```

---

## 💡 Key Points

✅ **One-time capture** - Log in once, use for 2 weeks  
✅ **No passwords** - Only cookies stored  
✅ **Works with 2FA** - Captures after 2FA complete  
✅ **Automatic** - Batch processing uses it automatically  
✅ **Optional** - Can skip and use multi-session mode instead  

---

## 🛠️ Troubleshooting

### **"Cannot connect to Chrome"**
- Make sure Chrome is running with `--remote-debugging-port=9222`
- Check you're using real Chrome, not Chromium
- Port 9222 not blocked

### **"Gmail cookies not found"**
- Not fully logged into Gmail
- Complete 2FA if needed
- Try manual login in Chrome window

### **"Session expired"**
- Sessions valid for 14 days only
- Go to Phase 0 and capture new session
- Delete old session first

---

## 🎁 Available Now

**Phase 0 UI includes:**
- 📧 Gmail session capture interface
- 💾 One-click capture button
- 📊 Session status display
- 🗑️ Delete session option
- ⏱️ Expiration countdown
- 🔗 Skip to multi-session option

**Backend includes:**
- POST `/api/gmail/capture-session` - Capture session
- GET `/api/gmail/session-status` - Check status
- POST `/api/gmail/delete-session` - Delete session

**Batch processing:**
- Auto-detects Gmail session
- Uses Gmail session if available
- Falls back to multi-session if not

---

## 🚀 Try It Now!

```bash
npm start
```

Then:
1. Go to Phase 0
2. Start Chrome with debugging port
3. Log in to Gmail
4. Click "Capture Session"
5. Continue to Phase 1 and upload emails
6. Batch process automatically uses captured session!

---

## 📱 System Features

✅ Captures Gmail session once  
✅ Session stored locally for 14 days  
✅ Automatic use in batch processing  
✅ Falls back to multi-session if needed  
✅ Delete old sessions manually  
✅ Real-time status display  
✅ Works with 2FA  
✅ No password storage  

---

**Everything is ready to use!** 🎉

Start the server and navigate to Phase 0 to get started with Gmail session capture!
