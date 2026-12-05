# 🎯 Multi-Session Workflow Plan

## Overview

**New Workflow: Save 2 Sessions Once, Use Forever**

Instead of logging in for every email, you:
1. Set up Session 1 (from URL 1) - log in once, save
2. Set up Session 2 (from URL 2) - log in once, save
3. These sessions persist and are remembered
4. In batch processing, just load saved sessions - no login needed!

---

## 📋 Workflow Structure

```
Phase 1: Upload Excel
    ↓
Phase 2: Preview Data
    ↓
Phase 3A: Setup Sessions (NEW)
    ├─ Session 1: Paste URL → Open → Login → Save
    └─ Session 2: Paste URL → Open → Login → Save
    ↓
Phase 3B: Batch Processing (uses saved sessions)
    ├─ For each email:
    │  ├─ Load Session 1 (no login needed)
    │  └─ Perform action
    └─ Results saved
```

---

## 🔧 Technical Implementation

### File Structure
```
sessions/
├── session_1.json          # Saved from URL 1
├── session_2.json          # Saved from URL 2
└── sessions_metadata.json  # Tracks which URL = which session
```

### Data Flow

#### Phase 3A: Session Setup
```javascript
{
  sessions: [
    {
      id: 1,
      url: "https://site1.com/login",
      name: "Session 1 - Site A",
      status: "saved",
      timestamp: "2026-12-05 10:30:00",
      filePath: "sessions/session_1.json"
    },
    {
      id: 2,
      url: "https://site2.com/login", 
      name: "Session 2 - Site B",
      status: "saved",
      timestamp: "2026-12-05 10:45:00",
      filePath: "sessions/session_2.json"
    }
  ]
}
```

#### Phase 3B: Batch Processing
```javascript
// For each email
{
  email: "user1@example.com",
  new_email: "user1@newdomain.com",
  sessionId: 1,  // Use Session 1
  sessionFile: "sessions/session_1.json",
  status: "completed"
}
```

---

## 🎨 UI Changes Required

### Phase 3A: Session Setup Tab

```
┌─────────────────────────────────────────────┐
│ 🔐 Phase 3A: Setup Sessions                │
├─────────────────────────────────────────────┤
│ ⚙️ Session Setup (Do this once)             │
├─────────────────────────────────────────────┤
│                                             │
│ SESSION 1:                                  │
│ ┌─────────────────────────────────────┐    │
│ │ URL: [https://site1.com/login   ] │    │
│ │                                     │    │
│ │ [Open Session 1 in Browser]        │    │
│ │ (Login manually, then click below)  │    │
│ │ [Save Session 1]  [Clear]          │    │
│ │                                     │    │
│ │ Status: ✅ Session 1 Saved         │    │
│ └─────────────────────────────────────┘    │
│                                             │
│ SESSION 2:                                  │
│ ┌─────────────────────────────────────┐    │
│ │ URL: [https://site2.com/login   ] │    │
│ │                                     │    │
│ │ [Open Session 2 in Browser]        │    │
│ │ (Login manually, then click below)  │    │
│ │ [Save Session 2]  [Clear]          │    │
│ │                                     │    │
│ │ Status: ⏳ Waiting...               │    │
│ └─────────────────────────────────────┘    │
│                                             │
│        [← Back] [Next → Batch Process]     │
│                                             │
└─────────────────────────────────────────────┘
```

### Phase 3B: Batch Processing Tab

```
┌─────────────────────────────────────────────┐
│ 🔄 Phase 3B: Batch Processing               │
├─────────────────────────────────────────────┤
│ 📊 Saved Sessions Available:                │
│                                             │
│ ✅ Session 1: https://site1.com/login      │
│    Saved at: 2026-12-05 10:30:00            │
│                                             │
│ ✅ Session 2: https://site2.com/login      │
│    Saved at: 2026-12-05 10:45:00            │
│                                             │
├─────────────────────────────────────────────┤
│ 📋 Processing Options:                      │
│                                             │
│ Process: [All Emails] [Session 1 Only]     │
│          [Session 2 Only]                   │
│                                             │
│ Current: Processing all emails              │
│          Session 1: 50 emails               │
│          Session 2: 50 emails               │
│          Total: 100 emails                  │
│                                             │
├─────────────────────────────────────────────┤
│ 📊 Progress:                                │
│                                             │
│ Session 1: 45/50 ████████░░░ 90%           │
│ Session 2: 38/50 ███████░░░░░ 76%          │
│                                             │
│ Overall: 83/100 ████████░░░ 83%            │
│                                             │
│        [Stop] [Start Batch Processing]     │
│                                             │
└─────────────────────────────────────────────┘
```

---

## 📌 Backend Implementation

### New Endpoints

```javascript
// Setup Sessions
POST /api/session/open
  { sessionId: 1, url: "https://site1.com/login" }
  → Returns: session ID, opens browser

POST /api/session/save
  { sessionId: 1 }
  → Saves session cookies to file, returns status

GET /api/sessions/list
  → Returns: { sessions: [{id, url, status, timestamp}, ...] }

// Batch Processing with Sessions
POST /api/batch/process-with-sessions
  { 
    sessionIds: [1, 2],
    emailData: [...],
    strategy: "round-robin" or "both"
  }
  → Returns: job ID, starts processing

GET /api/batch/status
  → Returns: progress stats for each session
```

### Session Persistence

```javascript
// Store sessions metadata
{
  sessions: [
    {
      id: 1,
      url: "https://site1.com/login",
      status: "saved",
      savedAt: "2026-12-05T10:30:00Z",
      filePath: "sessions/session_1.json",
      expiresAt: "2026-12-20T10:30:00Z" // 2 weeks
    },
    {
      id: 2,
      url: "https://site2.com/login",
      status: "saved",
      savedAt: "2026-12-05T10:45:00Z",
      filePath: "sessions/session_2.json",
      expiresAt: "2026-12-20T10:45:00Z"
    }
  ],
  lastUpdated: "2026-12-05T10:45:00Z"
}
```

---

## 🔄 Process Flow

### Session Setup Phase

```
User Input URL1 & URL2
       ↓
[Open Session 1 Browser] ← User logs in manually
       ↓
User clicks "Save Session 1" → Saves cookies to file
       ↓
[Open Session 2 Browser] ← User logs in manually
       ↓
User clicks "Save Session 2" → Saves cookies to file
       ↓
Both sessions persisted ✅
```

### Batch Processing Phase

```
Load Session 1 from file → User1@email ✓
Load Session 2 from file → User2@email ✓
Load Session 1 from file → User3@email ✓
Load Session 2 from file → User4@email ✓
...and so on
```

---

## 💾 Session Storage Strategy

### Session Files Location
```
project/
├── sessions/
│   ├── session_1.json         # Site A login cookies
│   ├── session_2.json         # Site B login cookies
│   └── sessions_index.json    # Metadata
├── server.js
└── index.html
```

### Session Lifecycle
```
1. User opens URL1 in browser → Logs in
2. Click "Save Session 1" → Cookies extracted
3. Cookies saved to sessions/session_1.json
4. Status updated to "saved"
5. Available for 2 weeks
6. Can be reused multiple times
7. Can manually refresh/re-login to update
```

---

## 🎯 Key Features

### ✅ Session Persistence
- Saved sessions survive server restarts
- Stored as JSON files locally
- Each session independent

### ✅ Session Reusability
- Use same 2 sessions for multiple batches
- No need to re-login each time
- Just refresh if session expires

### ✅ Session Management
- View all saved sessions
- Delete old sessions
- Update/refresh sessions
- See session creation date

### ✅ Batch Flexibility
- Process with Session 1 only
- Process with Session 2 only
- Process with both (round-robin)
- Different batches can use different sessions

### ✅ Error Handling
- If session expires: retry with fresh login
- If session not found: show error
- Automatic session timeout: 2 weeks

---

## 📊 Excel Column Mapping (Phase 3B)

### Option 1: Simple (Just Process All)
```
email | new_domain_email
user1 | user1@new.com
user2 | user2@new.com
```
Result: Emails alternate between Session 1 and Session 2

### Option 2: Advanced (Explicit Session Assignment)
```
email | new_domain_email | session
user1 | user1@new.com    | 1
user2 | user2@new.com    | 2
user3 | user3@new.com    | 1
```
Result: Each email uses specified session

---

## 🔐 Security Considerations

- ✅ Sessions stored locally only
- ✅ Not uploaded anywhere
- ✅ Files contain cookies (not passwords)
- ✅ Cookies expire (default 2 weeks)
- ✅ Can manually delete sessions
- ✅ All processing on user's machine

---

## 📈 Expected Timeline

### Session Setup (First Time)
```
Time needed: ~5-10 minutes total
├─ Open Session 1: 2 min
├─ Login to Site A: 1-3 min
├─ Save Session 1: 10 seconds
├─ Open Session 2: 2 min
├─ Login to Site B: 1-3 min
└─ Save Session 2: 10 seconds
```

### Batch Processing (Using Saved Sessions)
```
Time per email: ~5-15 seconds (no login needed!)
Batch of 100: ~8-25 minutes total
Batch of 1000: ~80-250 minutes total
```

---

## 🎉 Benefits

| Aspect | Before | After |
|--------|--------|-------|
| Login time | Per email | Once per session |
| Batch of 100 | 1-2 hours | 10-30 min |
| Session setup | N/A | 5-10 min one-time |
| Reusability | None | 2 weeks per session |
| Reliability | Manual login each time | Automated with saved sessions |

---

## 📝 Implementation Steps

1. ✅ Update Phase 3 UI with tabs (Setup / Processing)
2. ✅ Add session management endpoints
3. ✅ Create session file storage
4. ✅ Implement session loading/saving logic
5. ✅ Update batch processing to use sessions
6. ✅ Add session metadata tracking
7. ✅ Add session lifecycle management
8. ✅ Update WebSocket for session status
9. ✅ Add session expiration handling
10. ✅ Create session management UI

---

## 🚀 Next Steps

**Ready to implement?** I will:

1. ✅ Restructure Phase 3 into two tabs (Setup / Process)
2. ✅ Add session persistence layer
3. ✅ Create session management endpoints
4. ✅ Update batch processing engine
5. ✅ Build new UI for session setup
6. ✅ Add session lifecycle management

This way you set up 2 sessions once, and they're automatically remembered for all future batches! 🎯
