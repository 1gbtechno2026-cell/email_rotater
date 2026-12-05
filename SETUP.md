# 🚀 Stealth Session Processor - Setup Guide

## Prerequisites

- Node.js 16+ installed
- npm or yarn package manager
- Excel file with `email` and `new_domain_email` columns

## Installation

```bash
# Navigate to project directory
cd playwright-session

# Install dependencies
npm install
```

## Starting the Server

```bash
npm start
```

The application will start at `http://localhost:3000`

## Creating a Test Excel File

You can create a sample Excel file to test the system:

```bash
node -e "
const XLSX = require('xlsx');
const data = [
  { email: 'user1@oldomain.com', new_domain_email: 'user1@newdomain.com' },
  { email: 'user2@oldomain.com', new_domain_email: 'user2@newdomain.com' },
  { email: 'user3@oldomain.com', new_domain_email: 'user3@newdomain.com' }
];
const ws = XLSX.utils.json_to_sheet(data);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
XLSX.writeFile(wb, 'test_data.xlsx');
console.log('✅ Created test_data.xlsx');
"
```

Then use this file to test the upload in the UI.

## Troubleshooting

### "Upload failed: Failed to fetch"

**Cause:** Server not running or connection refused

**Solution:**
1. Make sure server is running: `npm start`
2. Check that it says listening at `http://localhost:3000`
3. Open browser DevTools (F12) → Console tab to see detailed error
4. Verify port 3000 is available: `lsof -i :3000`

### "Missing required columns"

**Cause:** Excel file doesn't have the required columns

**Solution:**
1. Ensure your Excel has exactly these column headers:
   - `email`
   - `new_domain_email`
2. Column names are case-sensitive
3. Check the first row contains headers, not data

### "Failed to parse Excel file"

**Cause:** File is corrupted or not a valid Excel file

**Solution:**
1. Try opening the file in Excel to verify it's valid
2. Re-save it in .xlsx format
3. Ensure it's not password protected

### Browser opens but nothing happens after login

**Cause:** "Save Session" button not visible in browser window

**Solution:**
1. The save button is in the same browser window in Phase 3 progress panel
2. Look for "Save Session & Close Browser" button
3. Make sure to actually log in before clicking save

### Batch processing stops after first email

**Cause:** WebSocket connection lost

**Solution:**
1. Check browser console for errors (F12)
2. Reload the page and retry
3. Ensure firewall isn't blocking WebSocket connections

### Sessions not saving

**Cause:** Sessions directory doesn't have write permissions

**Solution:**
1. Check `sessions/` directory exists: `ls -la sessions/`
2. Create it if missing: `mkdir sessions`
3. Check permissions: `chmod 755 sessions`

## File Structure

```
playwright-session/
├── index.html              # Web UI (3 phases)
├── server.js               # Express server
├── save-session.mjs        # CLI alternative (optional)
├── stealth.js              # Stealth utilities
├── package.json            # Dependencies
├── uploads/                # Temp Excel uploads
├── sessions/               # Saved session files
└── README.md              # Documentation
```

## Workflow Overview

### Phase 1: Upload Excel
- Select your .xlsx file
- System validates required columns
- Shows file info (name, row count)

### Phase 2: Preview Data
- Review parsed data in table format
- See first 10 rows
- Validate structure before processing

### Phase 3: Process Sessions
- Enter target login URL
- Click "Start Batch Processing"
- For each email:
  - Browser opens in stealth mode
  - You log in manually
  - Click "Save Session" button
  - Session saved and browser closes
- Progress shown in real-time
- Results displayed after each completion

## Example Excel File Format

| email                      | new_domain_email          |
|----------------------------|---------------------------|
| john.doe@example.com      | john.doe@newcompany.com   |
| jane.smith@example.com    | jane.smith@newcompany.com |
| bob.wilson@example.com    | bob.wilson@newcompany.com |

## Security Notes

- ✅ Anti-detection enabled for all browsers
- ✅ Stealth mode masks automation signals
- ✅ Sessions stored locally (not uploaded)
- ✅ All data processing happens on your machine
- ✅ WebSocket uses local connection only

## Performance Tips

- **Large batches:** Process 50-100 emails at a time
- **Network:** Faster network = faster batch processing
- **System:** Close other apps to free up memory
- **UI:** Keep browser window in focus for stealth mode

## Support

For issues:
1. Check this SETUP.md file first
2. Check browser console (F12 → Console tab)
3. Check server logs (terminal where npm start runs)
4. Verify Excel file format and columns

---

**Ready to start?** Run `npm start` and navigate to `http://localhost:3000` 🎉
