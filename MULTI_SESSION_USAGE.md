# 🎯 Multi-Session Workflow - Complete Usage Guide

## Overview

**New Multi-Session System:**
- **Phase 1:** Upload Excel with emails
- **Phase 2:** Preview the data
- **Phase 3A:** Setup 2 login sessions (do ONCE)
- **Phase 3B:** Batch process using saved sessions

---

## 🚀 Quick Start

### **Step 1: Install & Run**
```bash
npm install
npm start
```

Then open: `http://localhost:3000`

### **Step 2: Upload Excel**
- Phase 1: Upload your Excel file with:
  - Column 1: `email`
  - Column 2: `new_domain_email`

### **Step 3: Preview Data**
- Phase 2: Review your data in the table

### **Step 4: Setup Sessions (Do Once)**
- Phase 3A: 
  - Paste URL 1 (Site A login) → Click "Open Session 1"
  - You manually log in
  - Click "Save Session 1" button that appears (saves cookies)
  - Repeat for Session 2 with different URL
  - Both sessions are now saved!

### **Step 5: Batch Process (Unlimited Times)**
- Phase 3B:
  - Click "Start Batch Processing"
  - System loads saved sessions (pre-logged in!)
  - Processes all emails automatically
  - No manual login needed!

---

## 📊 Workflow Comparison

### Before (Old Way)
```
Upload Excel
    ↓
For each email:
    ├─ Open browser
    ├─ Manual login
    ├─ Save session
    └─ Close browser
    
Time for 100 emails: 1-2 hours
```

### After (New Multi-Session Way)
```
Upload Excel
    ↓
Setup Sessions (5-10 min one-time)
    ├─ Open Session 1 → Login
    ├─ Save Session 1
    ├─ Open Session 2 → Login
    └─ Save Session 2
    ↓
Batch Process (10-30 min for 100 emails)
    ├─ Load Session 1 & 2 (pre-logged in!)
    ├─ Process all emails
    └─ Done!
    
Time for 100 emails: 15-40 min total
```

---

## 🔄 Session Distribution

Sessions are automatically distributed in **round-robin fashion**:

```
Email 1 → Session 1
Email 2 → Session 2
Email 3 → Session 1
Email 4 → Session 2
...and so on
```

This load-balances across both sessions!

---

## 💾 Session Persistence

### Storage
```
sessions/
├── session_1.json              # Site A login cookies
├── session_2.json              # Site B login cookies
└── sessions_index.json         # Metadata
```

### Lifetime
- **Created:** When you click "Save Session X"
- **Expires:** 2 weeks from creation
- **Reusable:** Unlimited times until expiration
- **Storage:** Local only (not uploaded anywhere)

### Example Metadata
```json
{
  "1": {
    "status": "saved",
    "url": "https://siteA.com/login",
    "savedAt": "2026-12-05T10:30:00Z",
    "expiresAt": "2026-12-19T10:30:00Z",
    "filePath": "sessions/session_1.json"
  },
  "2": {
    "status": "saved",
    "url": "https://siteB.com/login",
    "savedAt": "2026-12-05T10:45:00Z",
    "expiresAt": "2026-12-19T10:45:00Z",
    "filePath": "sessions/session_2.json"
  }
}
```

---

## 📋 Excel Format

Your Excel file should have this structure:

| email                    | new_domain_email         |
|--------------------------|--------------------------|
| user1@olddomain.com     | user1@newdomain.com     |
| user2@olddomain.com     | user2@newdomain.com     |
| user3@olddomain.com     | user3@newdomain.com     |
| user4@olddomain.com     | user4@newdomain.com     |

**Important:**
- Column names must be exact: `email` and `new_domain_email`
- No extra spaces or capitalization
- Data starts in row 2 (row 1 is headers)
- Save as .xlsx format

---

## ⚙️ Phase 3A: Setup Sessions

### How It Works

**Step 1: Enter URL for Site A**
```
URL: https://siteA.com/login
```

**Step 2: Click "Open Session 1"**
- A browser window opens
- Navigate and log in manually
- Do whatever authentication is needed

**Step 3: Click "Save Session 1" Button**
- Look for the "Save Session & Close Browser" button in the UI
- Or close the browser → System saves automatically
- Session 1 is now saved with your login cookies!

**Step 4: Repeat for Session 2**
```
URL: https://siteB.com/login
```
- Click "Open Session 2"
- Log in manually
- Click "Save Session 2"

**Result:** Both sessions saved and remembered!

### Status Indicators

```
⏳ Waiting for setup...  → Session not set up yet
🔄 Opening...           → Browser opening
✅ Session 1 Saved      → Ready to use!
```

---

## 🔄 Phase 3B: Batch Processing

### What Happens

```
Session 1: https://siteA.com/login ✅ Ready
Session 2: https://siteB.com/login ✅ Ready

[Start Batch Processing]
    ↓
Load Session 1 → Email 1 processed ✓
Load Session 2 → Email 2 processed ✓
Load Session 1 → Email 3 processed ✓
Load Session 2 → Email 4 processed ✓
...
Session 1: 50/50 ████████████ 100%
Session 2: 50/50 ████████████ 100%
Overall: 100/100 ████████████ 100%
```

### Progress Tracking

Real-time stats show:
- **Total:** Total emails to process
- **Completed:** Successfully processed
- **Session 1:** Emails processed with Session 1
- **Session 2:** Emails processed with Session 2
- **Failed:** Any that encountered errors

### Console Output

Live logs show:
```
📧 [Session 1] Processing: user1@olddomain.com → user1@newdomain.com
   ✅ Session loaded, authenticated as: user1@olddomain.com
✅ Completed: user1@olddomain.com

📧 [Session 2] Processing: user2@olddomain.com → user2@newdomain.com
   ✅ Session loaded, authenticated as: user2@olddomain.com
✅ Completed: user2@olddomain.com
```

---

## 🎯 Use Cases

### Use Case 1: Same Sites, Different Accounts
```
Session 1: Account A at site.com
Session 2: Account B at site.com
→ Process emails using both accounts
```

### Use Case 2: Different Sites
```
Session 1: Login at siteA.com
Session 2: Login at siteB.com
→ Process emails that use different backends
```

### Use Case 3: Load Balancing
```
Session 1: Account with rate limit 100/hour
Session 2: Account with rate limit 100/hour
→ Process 200 emails/hour by using both
```

---

## ⚡ Performance Comparison

| Metric | Old Way | New Way | Improvement |
|--------|---------|---------|-------------|
| Setup time | N/A | 5-10 min | ----- |
| Time per 100 emails | 60-120 min | 10-30 min | 4-8x faster |
| Login overhead | Per email | Once | Huge saving |
| Reusability | None | 2 weeks | Maximum |
| Reliability | Manual each time | Automated | Much better |

---

## 🔒 Security & Privacy

✅ **What's Safe:**
- Sessions stored locally only
- No data uploaded anywhere
- Cookies stored securely
- 2-week expiration for safety
- Can delete sessions anytime

✅ **Best Practices:**
- Delete old sessions when not needed
- Save sessions on secure machine
- Don't share session files
- Keep browser updated
- Use HTTPS URLs when possible

---

## 🛠️ Troubleshooting

### "Sessions Not Saved"
**Problem:** Click "Save Session" but nothing happens
**Solution:**
1. Make sure you're logged in
2. Try closing the browser manually
3. Check server logs for errors
4. Reload page and try again

### "Session Expired"
**Problem:** "Session file not found" error during batch
**Solution:**
1. Sessions expire after 2 weeks
2. Go back to Phase 3A
3. Create new sessions
4. Batch process again

### "Only 1 Session Ready"
**Problem:** Only Session 1 saved, Session 2 empty
**Solution:**
1. All emails will use Session 1
2. Continue batch processing
3. Or go back and save Session 2
4. Can do new batch with just Session 1

### "Batch Processing Stopped"
**Problem:** Batch stopped mid-way
**Solution:**
1. Click "Start Batch Processing" again
2. It will resume from where it stopped
3. Or upload new Excel and restart
4. Check logs for specific errors

---

## 📊 Session Management

### View Saved Sessions
```
Phase 3B shows:
✅ Session 1: https://siteA.com/login
   Saved: 2026-12-05 10:30:00
   
✅ Session 2: https://siteB.com/login
   Saved: 2026-12-05 10:45:00
```

### Delete a Session
```
1. Go to Phase 3A
2. Click "Clear" button
3. Session deleted and status reset
4. Can create new session with different URL
```

### Refresh a Session
```
1. If session is about to expire
2. Go to Phase 3A
3. Clear the old session
4. Create a new one with same URL
5. Log in again
6. Save the new session
```

---

## 🚀 Advanced Tips

### Tip 1: Reuse Sessions Across Batches
```
Save sessions on Monday
Use for batch processing all week!
Sessions valid until Sunday
```

### Tip 2: Different URLs per Session
```
Session 1: https://siteA.com/login
Session 2: https://siteB.com/admin

Each session automatically handles its own site
```

### Tip 3: Monitor Progress
```
Watch the live progress bar
See which session is processing
Check real-time logs
Adjust if needed
```

### Tip 4: Batch Multiple Times
```
Save 2 sessions (5-10 min one-time)
Batch 100 emails (15 min)
Batch 200 more emails (30 min)
Batch 500 more emails (75 min)
All using same saved sessions!
```

---

## 📞 Support

### Common Commands
```bash
npm start                    # Start server
npm run create-test         # Create test Excel file
npm run diagnose           # Check system setup
```

### Logs & Debugging
- **Browser Console:** Press F12 → Console tab
- **Server Logs:** Terminal where `npm start` runs
- **Session Files:** Check `sessions/` folder
- **Excel File:** Verify columns and format

### Checklist Before Starting
- [ ] Node.js 16+ installed
- [ ] npm install completed
- [ ] Excel file ready with emails
- [ ] 2 URLs for sessions (can be same site)
- [ ] 10 minutes for first setup
- [ ] 5-30 minutes for batch processing

---

## 🎉 You're Ready!

```
1. npm start
2. Upload Excel (Phase 1)
3. Preview data (Phase 2)
4. Setup 2 sessions (Phase 3A) - 5-10 min
5. Batch process (Phase 3B) - 10-30 min
6. Done! ✨
```

**Benefits:**
- ✅ 4-8x faster than old way
- ✅ Sessions persist 2 weeks
- ✅ Reuse for unlimited batches
- ✅ Automatic load balancing
- ✅ Secure & local-only processing

---

**Happy processing!** 🚀
