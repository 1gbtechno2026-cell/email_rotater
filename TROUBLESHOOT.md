# 🔧 Troubleshooting Guide - File Upload Issues

## Problem: File picker not showing .xlsx files

### Quick Diagnosis

Run the diagnostic tool to check your setup:

```bash
npm run diagnose
```

This will verify all components and show you exactly what's wrong.

---

## Common Issues & Solutions

### ❌ Issue 1: File picker doesn't filter for Excel files

**Symptoms:**
- Click "Choose File" button
- File picker shows all files, not just Excel files
- Or shows all files, can't see any Excel files

**Causes:**
1. Browser doesn't support file type filtering (rare)
2. File input missing `accept` attribute
3. Missing MIME type definitions

**Solution:**

✅ The updated code now includes proper MIME types:
```html
accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
```

**What to do:**
1. Make sure you have the latest `index.html`
2. Try a different browser (Chrome, Firefox, Safari)
3. Clear browser cache: Ctrl+Shift+Delete (Windows) or Cmd+Shift+Delete (Mac)

---

### ❌ Issue 2: "Upload failed: Failed to fetch"

**Symptoms:**
- File picker works fine
- Select an Excel file
- Get error: "Upload failed: Failed to fetch"

**Causes:**
1. Server not running
2. Server crashed
3. Port 3000 already in use
4. CORS issue

**Solution:**

**Step 1: Check if server is running**
```bash
# Terminal should show:
# 🚀 Stealth Session Processor running at http://localhost:3000
npm start
```

**Step 2: Check if port is available**
```bash
# On Mac/Linux:
lsof -i :3000

# If something is using it:
kill -9 <PID>

# Then try again:
npm start
```

**Step 3: Check browser console for details**
- Press F12 to open Developer Tools
- Go to "Console" tab
- Look for detailed error message
- Take a screenshot and check what it says

**Step 4: Check server logs**
- Look at terminal where `npm start` is running
- Server should log file upload attempts
- Look for "File received:" message

---

### ❌ Issue 3: "Invalid file type" error

**Symptoms:**
- File picker shows, select .xlsx file
- Get error: "Invalid file type: unknown"

**Causes:**
1. Operating system not mapping .xlsx to Excel MIME type
2. File is corrupted
3. File has wrong extension

**Solution:**

**Step 1: Verify file is valid Excel**
- Open the file in Excel or LibreOffice Calc
- Make sure it opens without errors
- If it doesn't, the file is corrupted

**Step 2: Check file properties**
```bash
# On Mac:
file your_file.xlsx
# Should show: Microsoft Excel 2007+

# On Windows:
# Right-click → Properties → Type: Microsoft Excel Worksheet
```

**Step 3: Use test file**
```bash
npm run create-test
# This creates test_data.xlsx
# Try uploading this instead
```

---

### ❌ Issue 4: "Missing required columns" error

**Symptoms:**
- File uploads successfully
- Error shows: "Missing required columns"
- Lists what's available vs what's needed

**Causes:**
1. Column names don't match exactly
2. Using commas instead of tab as separator
3. Data in first row instead of headers

**Solution:**

**Check your Excel file:**

| ✅ Correct | ❌ Wrong |
|-----------|---------|
| Column: `email` | Column: `Email` (capitalized) |
| Column: `new_domain_email` | Column: `new domain email` (spaces) |
| Column: `new_domain_email` | Column: `New_Domain_Email` (mixed case) |

**Fix it:**

1. Open file in Excel
2. Make sure row 1 has headers:
   - First column: `email`
   - Second column: `new_domain_email`
3. No special characters or spaces
4. Data starts in row 2
5. Save as .xlsx format (not .csv or .xls)

---

### ❌ Issue 5: File selected but nothing happens

**Symptoms:**
- Select file from picker
- No error message
- Nothing happens, no upload

**Causes:**
1. File too large (>10MB)
2. Browser security restriction
3. Network timeout

**Solution:**

**Check file size:**
```bash
# On Mac/Linux:
ls -lh your_file.xlsx
# Should be < 10 MB

# On Windows:
# Right-click → Properties → Size
# Should be < 10 MB
```

**If file is too large:**
1. Split into smaller chunks
2. Remove unnecessary rows
3. Try test file: `npm run create-test`

---

## Full Setup Checklist

Before uploading, verify:

- [ ] Node.js 16+ installed: `node --version`
- [ ] npm installed: `npm --version`
- [ ] Dependencies installed: `npm install`
- [ ] Server running: `npm start` (see message at port 3000)
- [ ] Can access `http://localhost:3000` in browser
- [ ] Excel file has `.xlsx` extension
- [ ] Excel file has columns: `email`, `new_domain_email`
- [ ] File is under 10MB
- [ ] File opens fine in Excel

---

## Diagnostic Commands

```bash
# Check everything
npm run diagnose

# Create test data
npm run create-test

# Start server with debug logs
DEBUG=* npm start

# Check if port is in use
lsof -i :3000

# Verify Excel file is valid
file your_file.xlsx
```

---

## Browser Compatibility

| Browser | File Picker | Accept Filter | Status |
|---------|-------------|---------------|--------|
| Chrome  | ✅ | ✅ | Fully supported |
| Firefox | ✅ | ✅ | Fully supported |
| Safari  | ✅ | ✅ | Fully supported |
| Edge    | ✅ | ✅ | Fully supported |

---

## Still Having Issues?

1. **Run diagnostics:**
   ```bash
   npm run diagnose
   ```

2. **Check browser console (F12):**
   - Look for red error messages
   - Screenshot the error

3. **Check server logs:**
   - Terminal where `npm start` runs
   - Look for "File received:" message
   - Look for parsing errors

4. **Try test file:**
   ```bash
   npm run create-test
   # Then upload test_data.xlsx
   ```

5. **Restart everything:**
   ```bash
   # 1. Stop server: Ctrl+C in terminal
   # 2. Clear cache: Ctrl+Shift+Delete in browser
   # 3. Restart: npm start
   # 4. Reload browser: F5
   ```

---

## File Format Examples

### ✅ Correct Format (CSV → Excel)

If you have a CSV file, convert it:

```bash
# Install csvtojson if needed
npm install -g csvtojson

# Or use Excel to open CSV and Save As .xlsx
```

### ✅ Correct Excel Structure

```
Row 1 (Headers):  | email              | new_domain_email      |
Row 2 (Data):     | user1@example.com  | user1@newcompany.com  |
Row 3 (Data):     | user2@example.com  | user2@newcompany.com  |
```

### ❌ Wrong Structures

```
# Wrong: Headers in wrong case
Email | New_Domain_Email

# Wrong: Data in first row
user1@example.com | user1@newcompany.com
user2@example.com | user2@newcompany.com

# Wrong: Extra spaces
email  | new_domain_email  (note the extra spaces)

# Wrong: Different separators in Excel
email	new_domain_email  (tab separated - Excel will combine into one column)
```

---

## Getting Help

After running `npm run diagnose`, the output will show:
- ✅ What's working
- ❌ What's broken
- 🔧 How to fix it

Share that output if you need help!

---

**Ready to upload?** Make sure to:
1. Run `npm run diagnose` ✅
2. Have valid Excel file ✅
3. Run `npm start` ✅
4. Go to `http://localhost:3000` ✅
