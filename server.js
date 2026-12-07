import express from 'express';
import readline from 'node:readline';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import http from 'node:http';
import multer from 'multer';
import XLSX from 'xlsx';
import { chromium } from 'playwright';
import { launchStealthBrowser, applyStealthToContext } from './stealth.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const PORT = 3000;

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(__dirname));

// File upload setup - ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        file.mimetype === 'application/vnd.ms-excel' ||
        file.originalname.endsWith('.xlsx') ||
        file.originalname.endsWith('.xls')) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel files are allowed'));
    }
  }
});

// Track session state and WebSocket clients
let sessionState = {
  saved: false,
  path: null,
};
let wsClients = [];
let browserProcess = null;
let saveResolver = null;

// Excel data and batch processing state
let excelData = {
  parsed: false,
  filename: null,
  rows: [],
  headers: [],
};

let batchState = {
  isProcessing: false,
  currentIndex: 0,
  results: [],
  stats: {
    total: 0,
    completed: 0,
    failed: 0,
    inProgress: 0,
    session1: { completed: 0, total: 0 },
    session2: { completed: 0, total: 0 },
  },
};

// Session management state
let sessions = {
  1: { status: 'empty', url: null, savedAt: null, filePath: null, expiresAt: null },
  2: { status: 'empty', url: null, savedAt: null, filePath: null, expiresAt: null },
};

const sessionsDir = path.join(__dirname, 'sessions');
const sessionsIndexFile = path.join(sessionsDir, 'sessions_index.json');

// Initialize sessions directory
if (!fs.existsSync(sessionsDir)) {
  fs.mkdirSync(sessionsDir, { recursive: true });
}

// Load saved sessions on startup
function loadSessionsIndex() {
  try {
    if (fs.existsSync(sessionsIndexFile)) {
      const data = JSON.parse(fs.readFileSync(sessionsIndexFile, 'utf-8'));
      sessions = data;
      console.log('✅ Loaded sessions index:', JSON.stringify(sessions, null, 2));
    }
  } catch (error) {
    console.error('Error loading sessions index:', error);
  }
}

// Save sessions index to file
function saveSessionsIndex() {
  try {
    fs.writeFileSync(sessionsIndexFile, JSON.stringify(sessions, null, 2));
  } catch (error) {
    console.error('Error saving sessions index:', error);
  }
}

loadSessionsIndex();

/**
 * Broadcast message to all WebSocket clients
 */
function broadcastLog(message, level = 'info') {
  const logMessage = {
    type: 'log',
    message,
    level,
    timestamp: new Date().toISOString(),
  };

  wsClients.forEach((ws) => {
    if (ws.readyState === 1) { // WebSocket.OPEN
      ws.send(JSON.stringify(logMessage));
    }
  });

  console.log(`[${level.toUpperCase()}] ${message}`);
}

/**
 * Broadcast special message to clients
 */
function broadcastSpecial(type, data = {}) {
  const message = { type, ...data };
  wsClients.forEach((ws) => {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(message));
    }
  });
}

/**
 * Gmail Session Management
 */
const gmailSessionFile = path.join(__dirname, 'gmail_session.json');
const instagramSessionFile = path.join(__dirname, 'instagram_session.json');

function getGmailSessionStatus() {
  try {
    if (!fs.existsSync(gmailSessionFile)) {
      return { exists: false, message: 'No session captured yet' };
    }

    const sessionData = JSON.parse(fs.readFileSync(gmailSessionFile, 'utf-8'));
    const expiresAt = new Date(sessionData.expiresAt);
    const now = new Date();

    if (expiresAt < now) {
      fs.unlinkSync(gmailSessionFile);
      return { exists: false, message: 'Session expired. Capture new one.' };
    }

    const daysRemaining = Math.ceil((expiresAt - now) / (24 * 60 * 60 * 1000));
    return {
      exists: true,
      capturedAt: sessionData.capturedAt,
      expiresAt: sessionData.expiresAt,
      daysRemaining,
      message: `Valid for ${daysRemaining} more days`,
    };
  } catch (error) {
    console.error('Error checking session:', error);
    return { exists: false, message: 'Error checking session' };
  }
}

/**
 * Get Instagram session status
 */
function getInstagramSessionStatus() {
  try {
    if (!fs.existsSync(instagramSessionFile)) {
      return { exists: false, message: 'No session captured yet' };
    }

    const sessionData = JSON.parse(fs.readFileSync(instagramSessionFile, 'utf-8'));
    const expiresAt = new Date(sessionData.expiresAt);
    const now = new Date();

    if (expiresAt < now) {
      fs.unlinkSync(instagramSessionFile);
      return { exists: false, message: 'Session expired. Capture new one.' };
    }

    const daysRemaining = Math.ceil((expiresAt - now) / (24 * 60 * 60 * 1000));
    return {
      exists: true,
      capturedAt: sessionData.capturedAt,
      expiresAt: sessionData.expiresAt,
      daysRemaining,
      message: `Valid for ${daysRemaining} more days`,
    };
  } catch (error) {
    console.error('Error checking Instagram session:', error);
    return { exists: false, message: 'Error reading session file' };
  }
}

/**
 * API endpoint to capture Gmail session
 */
app.post('/api/gmail/capture-session', async (req, res) => {
  try {
    const { port } = req.body;

    if (!port) {
      return res.status(400).json({
        error: 'No browser port provided. Chrome should be running on port 9222',
      });
    }

    try {
      // Connect to running Chrome instance
      let browser;
      try {
        // First, verify Chrome is responding on the port
        const response = await fetch(`http://localhost:${port}/json`);
        if (!response.ok) {
          throw new Error('Chrome not responding on port ' + port);
        }

        // Connect via CDP
        browser = await chromium.connectOverCDP(`http://localhost:${port}`);
      } catch (err) {
        throw new Error(`Chrome connection failed: ${err.message}`);
      }

      const contexts = browser.contexts();

      if (contexts.length === 0) {
        await browser.close();
        return res.status(400).json({
          error: 'No browser context found. Make sure you are logged in.',
        });
      }

      const context = contexts[0];

      // Capture storage state
      const storageState = await context.storageState();
      const cookies = await context.cookies();

      // Check if Gmail cookies present
      const hasGmailCookies = cookies.some(c =>
        c.domain.includes('google.com') &&
        (c.name === 'GSESSIONID' || c.name === 'SSID' || c.name.includes('NID'))
      );

      if (!hasGmailCookies) {
        await browser.close();
        return res.status(400).json({
          error: 'Gmail cookies not found. Make sure you are logged into Gmail.',
        });
      }

      // Save session
      const sessionData = {
        storageState,
        cookies,
        capturedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      };

      fs.writeFileSync(gmailSessionFile, JSON.stringify(sessionData, null, 2));

      await browser.close();

      broadcastLog('✅ Gmail session captured successfully!', 'success');
      broadcastLog('📧 Session valid for 14 days', 'success');

      res.json({
        success: true,
        message: 'Gmail session captured',
        expiresAt: sessionData.expiresAt,
      });
    } catch (error) {
      console.error('CDP connection error:', error.message);
      return res.status(400).json({
        error: `Cannot connect to Chrome on port ${port}: ${error.message}`,
      });
    }
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * API endpoint to get Gmail session status
 */
app.get('/api/gmail/session-status', (req, res) => {
  const status = getGmailSessionStatus();
  res.json(status);
});

/**
 * API endpoint to delete Gmail session
 */
app.post('/api/gmail/delete-session', (req, res) => {
  try {
    if (fs.existsSync(gmailSessionFile)) {
      fs.unlinkSync(gmailSessionFile);
      broadcastLog('🗑️ Gmail session deleted', 'info');
    }

    res.json({ success: true, message: 'Session deleted' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * API endpoint to open both Gmail and Linked sessions in separate visible browsers
 */
app.post('/api/open-both-sessions', async (req, res) => {
  try {
    const gmailSessionStatus = getGmailSessionStatus();
    if (!gmailSessionStatus.exists) {
      return res.status(400).json({ error: 'Gmail session not captured' });
    }

    // Check if Linked session exists
    const linkedSessionId = sessions[1]?.status === 'saved' ? 1 : (sessions[2]?.status === 'saved' ? 2 : null);
    if (!linkedSessionId) {
      return res.status(400).json({ error: 'No Linked session available' });
    }

    // Start both browsers in background (they'll stay open for user to see)
    openBothSessionsDemo(linkedSessionId).catch(err => console.error('Error in dual session demo:', err));

    res.json({ success: true, message: 'Both sessions opened' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * API endpoint to open Gmail + Linked + Custom URL in 3 separate browsers SIMULTANEOUSLY
 */
app.post('/api/open-triple-sessions', async (req, res) => {
  try {
    const { customUrl } = req.body;

    if (!customUrl || customUrl.trim().length === 0) {
      // If no custom URL, just open both
      const gmailSessionStatus = getGmailSessionStatus();
      if (!gmailSessionStatus.exists) {
        return res.status(400).json({ error: 'Gmail session not captured' });
      }

      const linkedSessionId = sessions[1]?.status === 'saved' ? 1 : (sessions[2]?.status === 'saved' ? 2 : null);
      if (!linkedSessionId) {
        return res.status(400).json({ error: 'No Linked session available' });
      }

      openBothSessionsDemo(linkedSessionId).catch(err => console.error('Error in dual session demo:', err));
    } else {
      // Open all 3 browsers in parallel
      const gmailSessionStatus = getGmailSessionStatus();
      if (!gmailSessionStatus.exists) {
        return res.status(400).json({ error: 'Gmail session not captured' });
      }

      const linkedSessionId = sessions[1]?.status === 'saved' ? 1 : (sessions[2]?.status === 'saved' ? 2 : null);
      if (!linkedSessionId) {
        return res.status(400).json({ error: 'No Linked session available' });
      }

      openTripleSessionsDemo(linkedSessionId, customUrl).catch(err => console.error('Error in triple session demo:', err));
    }

    res.json({ success: true, message: 'Browsers opening' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Open both Gmail and Linked sessions in demo mode (visible browsers)
 */
async function openBothSessionsDemo(linkedSessionId) {
  try {
    broadcastLog(`\n🌐 OPENING BOTH SESSIONS - WATCH YOUR SCREEN!`, 'success');
    broadcastLog(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`, 'info');

    // Launch BOTH browsers in PARALLEL using Promise.all()
    await Promise.all([
      openGmailSessionDemo().catch(err => {
        console.error('Gmail session error:', err);
        broadcastLog(`❌ Gmail Browser Error: ${err.message}`, 'error');
      }),
      openLinkedSessionDemo(linkedSessionId).catch(err => {
        console.error('Linked session error:', err);
        broadcastLog(`❌ Linked Browser Error: ${err.message}`, 'error');
      })
    ]);

  } catch (error) {
    broadcastLog(`❌ Error: ${error.message}`, 'error');
  }
}

/**
 * Open Gmail session in visible browser
 */
async function openGmailSessionDemo() {
  let browser;
  try {
    broadcastLog(`\n📧 Browser 1: Opening Gmail Session...`, 'success');

    const browser1 = await launchStealthBrowser('chromium', {
      headless: false,
      args: ['--start-maximized', '--new-window']
    });

    broadcastLog(`   ✅ Browser 1 launched`, 'success');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Load Gmail session
    const sessionData = JSON.parse(fs.readFileSync(gmailSessionFile, 'utf-8'));
    const context1 = await browser1.newContext({
      storageState: sessionData.storageState,
      viewport: { width: 1366, height: 768 }
    });

    await applyStealthToContext(context1);
    const page1 = await context1.newPage();

    broadcastLog(`   📂 Loading Gmail session...`, 'info');
    await page1.goto('https://mail.google.com', { waitUntil: 'domcontentloaded', timeout: 30000 });

    broadcastLog(`   ✅ Gmail inbox loaded! You're logged in!`, 'success');
    broadcastLog(`   👀 Browser 1 will stay open - you can interact with it`, 'info');

    // Keep browser open indefinitely (user will close manually)
    // Don't close the browser - let user keep it open

  } catch (error) {
    broadcastLog(`   ❌ Error: ${error.message}`, 'error');
    throw error;
  }
}

/**
 * Open Linked session in visible browser
 */
async function openLinkedSessionDemo(sessionId) {
  let browser;
  try {
    broadcastLog(`\n🔗 Browser 2: Opening Linked Session #${sessionId}...`, 'success');

    const browser2 = await launchStealthBrowser('chromium', {
      headless: false,
      args: ['--start-maximized', '--new-window']
    });

    broadcastLog(`   ✅ Browser 2 launched`, 'success');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Load Linked session
    const sessionFile = sessions[sessionId].filePath;
    if (!fs.existsSync(sessionFile)) {
      throw new Error(`Session ${sessionId} file not found`);
    }

    const sessionData = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));
    const context2 = await browser2.newContext({
      storageState: sessionData,
      viewport: { width: 1366, height: 768 }
    });

    await applyStealthToContext(context2);
    const page2 = await context2.newPage();

    broadcastLog(`   📂 Loading Linked Session #${sessionId}...`, 'info');
    const targetUrl = sessions[sessionId].url;
    await page2.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

    broadcastLog(`   ✅ Linked session loaded! You're logged in!`, 'success');
    broadcastLog(`   👀 Browser 2 will stay open - you can interact with it`, 'info');

    // Keep browser open indefinitely (user will close manually)

  } catch (error) {
    broadcastLog(`   ❌ Error: ${error.message}`, 'error');
    throw error;
  }
}

/**
 * Open 3 browsers in PARALLEL: Gmail + Linked + Custom URL
 */
async function openTripleSessionsDemo(linkedSessionId, customUrl) {
  try {
    broadcastLog(`\n🌐 OPENING 3 BROWSERS SIMULTANEOUSLY - WATCH YOUR SCREEN!`, 'success');
    broadcastLog(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`, 'info');

    // Launch ALL 3 browsers in PARALLEL using Promise.all()
    await Promise.all([
      openGmailSessionDemo().catch(err => {
        console.error('Gmail session error:', err);
        broadcastLog(`❌ Gmail Browser Error: ${err.message}`, 'error');
      }),
      openLinkedSessionDemo(linkedSessionId).catch(err => {
        console.error('Linked session error:', err);
        broadcastLog(`❌ Linked Browser Error: ${err.message}`, 'error');
      }),
      openCustomSessionDemo(customUrl).catch(err => {
        console.error('Custom session error:', err);
        broadcastLog(`❌ Custom Browser Error: ${err.message}`, 'error');
      })
    ]);

  } catch (error) {
    broadcastLog(`❌ Error: ${error.message}`, 'error');
  }
}

/**
 * Open custom URL in visible browser
 */
async function openCustomSessionDemo(customUrl) {
  let browser;
  try {
    broadcastLog(`\n🌐 Browser 3: Opening Custom URL...`, 'success');

    const browser3 = await launchStealthBrowser('chromium', {
      headless: false,
      args: ['--start-maximized', '--new-window']
    });

    broadcastLog(`   ✅ Browser 3 launched`, 'success');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Navigate to custom URL
    const context3 = await browser3.newContext({
      viewport: { width: 1366, height: 768 }
    });

    await applyStealthToContext(context3);
    const page3 = await context3.newPage();

    broadcastLog(`   📂 Loading: ${customUrl}`, 'info');

    try {
      await page3.goto(customUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    } catch (err) {
      broadcastLog(`   ⚠️ Navigation warning: ${err.message}`, 'error');
    }

    broadcastLog(`   ✅ Page loaded!`, 'success');
    broadcastLog(`   👀 Browser 3 will stay open - you can interact with it`, 'info');

    // Keep browser open indefinitely (user will close manually)

  } catch (error) {
    broadcastLog(`   ❌ Error: ${error.message}`, 'error');
    throw error;
  }
}

/**
 * API endpoint to test opening 2 or 3 browsers SIMULTANEOUSLY
 * Key: All browsers launch at EXACT same time (not sequential!)
 */
app.post('/api/test-browsers', async (req, res) => {
  try {
    const { count, customUrl } = req.body;

    // Validate inputs
    if (count !== 2 && count !== 3) {
      return res.status(400).json({ error: 'Count must be 2 or 3' });
    }

    // Check Gmail session
    const gmailSessionStatus = getGmailSessionStatus();
    if (!gmailSessionStatus.exists) {
      return res.status(400).json({ error: 'Gmail session not captured' });
    }

    // Check Linked session
    const linkedSessionId = sessions[1]?.status === 'saved' ? 1 : (sessions[2]?.status === 'saved' ? 2 : null);
    if (!linkedSessionId) {
      return res.status(400).json({ error: 'No Linked session available' });
    }

    // Launch browsers in PARALLEL (not sequential!)
    // This is the KEY - all 3 launch at exact same moment
    if (count === 2) {
      testBrowsersParallel(2, linkedSessionId, '').catch(err => {
        console.error('Test browsers error:', err);
        broadcastLog(`❌ Test Error: ${err.message}`, 'error');
      });
    } else {
      if (!customUrl || customUrl.trim().length === 0) {
        return res.status(400).json({ error: 'Custom URL required for 3 browsers' });
      }
      testBrowsersParallel(3, linkedSessionId, customUrl).catch(err => {
        console.error('Test browsers error:', err);
        broadcastLog(`❌ Test Error: ${err.message}`, 'error');
      });
    }

    res.json({ success: true, message: 'Browsers launching' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Test browsers in PARALLEL - ALL launch at EXACT same microsecond
 */
async function testBrowsersParallel(count, linkedSessionId, customUrl) {
  try {
    broadcastLog(`\n🌐 TEST: LAUNCHING ${count} BROWSERS SIMULTANEOUSLY!`, 'success');
    broadcastLog(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`, 'info');

    if (count === 2) {
      // Launch 2 browsers in parallel (no await, fire at same time)
      await Promise.all([
        (async () => {
          try {
            await openGmailSessionDemo();
          } catch (err) {
            console.error('Gmail error:', err);
            broadcastLog(`❌ Gmail Error: ${err.message}`, 'error');
          }
        })(),
        (async () => {
          try {
            await openLinkedSessionDemo(linkedSessionId);
          } catch (err) {
            console.error('Linked error:', err);
            broadcastLog(`❌ Linked Error: ${err.message}`, 'error');
          }
        })()
      ]);
    } else if (count === 3) {
      // Launch 3 browsers in parallel (all at EXACT same time!)
      await Promise.all([
        (async () => {
          try {
            await openGmailSessionDemo();
          } catch (err) {
            console.error('Gmail error:', err);
            broadcastLog(`❌ Gmail Error: ${err.message}`, 'error');
          }
        })(),
        (async () => {
          try {
            await openLinkedSessionDemo(linkedSessionId);
          } catch (err) {
            console.error('Linked error:', err);
            broadcastLog(`❌ Linked Error: ${err.message}`, 'error');
          }
        })(),
        (async () => {
          try {
            await openCustomSessionDemo(customUrl);
          } catch (err) {
            console.error('Custom error:', err);
            broadcastLog(`❌ Custom Error: ${err.message}`, 'error');
          }
        })()
      ]);
    }

  } catch (error) {
    broadcastLog(`❌ Test Error: ${error.message}`, 'error');
  }
}

/**
 * API endpoint to upload and parse Excel file
 */
app.post('/api/upload-excel', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    try {
      if (err) {
        console.error('Multer error:', err);
        return res.status(400).json({ error: err.message });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      console.log('File received:', req.file.originalname);

      const filePath = req.file.path;
      let workbook;
      let data;

      try {
        workbook = XLSX.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        data = XLSX.utils.sheet_to_json(sheet);
      } catch (parseError) {
        console.error('Excel parsing error:', parseError);
        fs.unlinkSync(filePath);
        return res.status(400).json({ error: 'Failed to parse Excel file' });
      }

      // Validate required columns
      const requiredColumns = ['email', 'new_domain_email'];
      const hasRequiredColumns = requiredColumns.every((col) =>
        data.length > 0 && col in data[0]
      );

      if (!hasRequiredColumns) {
        fs.unlinkSync(filePath);
        const availableColumns = data.length > 0 ? Object.keys(data[0]) : [];
        return res.status(400).json({
          error: `Missing required columns. Expected: ${requiredColumns.join(', ')}. Found: ${availableColumns.join(', ')}`,
        });
      }

      // Store parsed data
      excelData = {
        parsed: true,
        filename: req.file.originalname,
        rows: data,
        headers: requiredColumns,
      };

      // Initialize batch state
      batchState = {
        isProcessing: false,
        currentIndex: 0,
        targetUrl: null,
        results: [],
        stats: {
          total: data.length,
          completed: 0,
          failed: 0,
          inProgress: 0,
        },
      };

      // Clean up uploaded file
      try {
        fs.unlinkSync(filePath);
      } catch (e) {
        console.warn('Could not delete temp file:', e);
      }

      console.log(`✅ Excel file parsed: ${data.length} rows loaded`);
      broadcastLog(`✅ Excel file parsed: ${data.length} rows loaded`, 'success');

      res.json({
        success: true,
        filename: req.file.originalname,
        rowCount: data.length,
        columns: Object.keys(data[0] || {}),
      });
    } catch (error) {
      console.error('Upload endpoint error:', error);
      res.status(500).json({ error: error.message || 'Server error' });
    }
  });
});

/**
 * API endpoint to get parsed Excel data
 */
app.get('/api/excel-data', (req, res) => {
  res.json({
    parsed: excelData.parsed,
    filename: excelData.filename,
    rowCount: excelData.rows.length,
    headers: excelData.headers,
    rows: excelData.rows,
  });
});

/**
 * API endpoint to start batch processing
 */
/**
 * NEW ENDPOINT: Start batch processing with 3 browsers
 * Opens Gmail + Linked + Flipkart in parallel, captures content, then processes batch
 */
app.post('/api/start-batch-with-3-browsers', (req, res) => {
  try {
    if (!excelData.parsed || excelData.rows.length === 0) {
      return res.status(400).json({ error: 'No Excel data loaded' });
    }

    // Check Gmail session
    const gmailSessionStatus = getGmailSessionStatus();
    if (!gmailSessionStatus.exists) {
      return res.status(400).json({ error: 'Gmail session not captured' });
    }

    // Check Linked session
    const linkedSessionId = sessions[1]?.status === 'saved' ? 1 : (sessions[2]?.status === 'saved' ? 2 : null);
    if (!linkedSessionId) {
      return res.status(400).json({ error: 'No Linked session available' });
    }

    // Start the 3-browser batch process
    batchState.isProcessing = true;
    batchState.currentIndex = 0;
    batchState.results = [];
    batchState.stats = {
      total: excelData.rows.length,
      completed: 0,
      failed: 0,
      inProgress: 0,
    };

    // Launch in background - open 3 browsers, capture content, then process batch
    startBatchProcessingWith3Browsers(linkedSessionId).catch((error) => {
      console.error('Batch processing error:', error);
      broadcastLog(`❌ Batch processing error: ${error.message}`, 'error');
      batchState.isProcessing = false;
    });

    res.json({ success: true, message: 'Batch processing started with 3 browsers' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Start batch processing with 3 browsers
 */
async function startBatchProcessingWith3Browsers(linkedSessionId) {
  let browser1, browser2, browser3, context1, context2, context3, page1, page2, page3;

  try {
    broadcastLog(`\n🌐 OPENING 3 BROWSERS FOR BATCH PROCESSING...`, 'success');
    broadcastLog(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`, 'info');

    // Open 3 browsers in PARALLEL
    const browserPromises = [
      (async () => {
        browser1 = await launchStealthBrowser('chromium', { headless: false, args: ['--start-maximized'] });
        const gmailSessionData = JSON.parse(fs.readFileSync(gmailSessionFile, 'utf-8'));
        context1 = await browser1.newContext({ storageState: gmailSessionData.storageState, viewport: { width: 1366, height: 768 } });
        await applyStealthToContext(context1);
        page1 = await context1.newPage();
        broadcastLog(`📧 Browser 1: Loading Gmail...`, 'info');
        await page1.goto('https://mail.google.com', { waitUntil: 'domcontentloaded', timeout: 30000 });
        return { page: page1, url: await page1.url(), title: await page1.title() };
      })(),
      (async () => {
        browser2 = await launchStealthBrowser('chromium', { headless: false, args: ['--start-maximized'] });
        const sessionFile = sessions[linkedSessionId].filePath;
        const sessionData = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));
        context2 = await browser2.newContext({ storageState: sessionData, viewport: { width: 1366, height: 768 } });
        await applyStealthToContext(context2);
        page2 = await context2.newPage();
        broadcastLog(`🔗 Browser 2: Loading Linked Session...`, 'info');
        await page2.goto(sessions[linkedSessionId].url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        return { page: page2, url: await page2.url(), title: await page2.title() };
      })(),
      (async () => {
        browser3 = await launchStealthBrowser('chromium', { headless: false, args: ['--start-maximized'] });
        context3 = await browser3.newContext({ viewport: { width: 1366, height: 768 } });
        await applyStealthToContext(context3);
        page3 = await context3.newPage();
        broadcastLog(`🌐 Browser 3: Loading Flipkart...`, 'info');
        const flipkartUrl = 'https://www.flipkart.com/login?type=email&verificationType=password&sourceContext=default&ret=%2F';
        await page3.goto(flipkartUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
        return { page: page3, url: await page3.url(), title: await page3.title() };
      })()
    ];

    const browserData = await Promise.all(browserPromises);
    broadcastLog(`\n✅ All 3 browsers opened!`, 'success');

    // Wait 5 seconds as requested
    broadcastLog(`⏳ Waiting 5 seconds before filling email...`, 'info');
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Get first email from Excel
    if (!excelData.rows || excelData.rows.length === 0) {
      throw new Error('No email data in Excel');
    }

    const firstEmailRow = excelData.rows[0];
    const firstEmail = firstEmailRow.email || firstEmailRow[Object.keys(firstEmailRow)[0]];

    if (!firstEmail) {
      throw new Error('No email found in first row of Excel');
    }

    broadcastLog(`\n📧 Filling Flipkart email field with: ${firstEmail}`, 'info');

    // Fill email field in browser 3 (Flipkart)
    try {
      // Try to find and fill the email input
      await page3.fill('#2', firstEmail);
      broadcastLog(`✅ Email filled in Flipkart form!`, 'success');

      // Optional: Look for and click the next/submit button
      broadcastLog(`👀 Waiting for user to complete login...`, 'info');
      await new Promise(resolve => setTimeout(resolve, 3000));

    } catch (fillError) {
      broadcastLog(`⚠️ Could not fill email field: ${fillError.message}`, 'warn');
      broadcastLog(`💡 Field selector '#2' may have changed`, 'info');
    }

    broadcastLog(`\n📊 Browsers are open - inspect them manually or continuing with batch...`, 'info');

  } catch (error) {
    console.error('Error in 3-browser batch:', error);
    broadcastLog(`❌ Error: ${error.message}`, 'error');
    throw error;
  } finally {
    // Keep browsers open for user inspection for now
    // Comment out to auto-close, or add a delay
    broadcastLog(`🎬 Browsers will remain open for inspection (auto-close in 60 seconds)`, 'info');
    setTimeout(async () => {
      try {
        if (page1) await context1?.close();
        if (page2) await context2?.close();
        if (page3) await context3?.close();
        if (browser1) await browser1?.close();
        if (browser2) await browser2?.close();
        if (browser3) await browser3?.close();
        broadcastLog(`🧹 All browsers closed`, 'info');
      } catch (e) {
        console.error('Error closing browsers:', e);
      }
    }, 60000); // 60 seconds
  }
}

/**
 * Capture Gmail browser content
 */
async function captureGmailBrowserContent() {
  try {
    const browser1 = await launchStealthBrowser('chromium', {
      headless: false,
      args: ['--start-maximized']
    });

    const sessionData = JSON.parse(fs.readFileSync(gmailSessionFile, 'utf-8'));
    const context1 = await browser1.newContext({
      storageState: sessionData.storageState,
      viewport: { width: 1366, height: 768 }
    });

    await applyStealthToContext(context1);
    const page1 = await context1.newPage();

    broadcastLog(`📧 Browser 1: Loading Gmail...`, 'info');
    await page1.goto('https://mail.google.com', { waitUntil: 'domcontentloaded', timeout: 30000 });

    const gmailContent = {
      url: await page1.url(),
      title: await page1.title(),
      content: await page1.innerText()
    };

    broadcastLog(`✅ Gmail loaded! Title: ${gmailContent.title}`, 'success');
    return gmailContent;

  } catch (error) {
    broadcastLog(`❌ Gmail Browser Error: ${error.message}`, 'error');
    throw error;
  }
}

/**
 * Capture Linked browser content (InstAddr session)
 */
async function captureLinkedBrowserContent(sessionId) {
  try {
    const browser2 = await launchStealthBrowser('chromium', {
      headless: false,
      args: ['--start-maximized']
    });

    const sessionFile = sessions[sessionId].filePath;
    const sessionData = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));

    const context2 = await browser2.newContext({
      storageState: sessionData,
      viewport: { width: 1366, height: 768 }
    });

    await applyStealthToContext(context2);
    const page2 = await context2.newPage();

    broadcastLog(`🔗 Browser 2: Loading Linked Session...`, 'info');
    const targetUrl = sessions[sessionId].url;
    await page2.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

    const linkedContent = {
      url: await page2.url(),
      title: await page2.title(),
      content: await page2.innerText()
    };

    broadcastLog(`✅ Linked Session loaded! Title: ${linkedContent.title}`, 'success');
    return linkedContent;

  } catch (error) {
    broadcastLog(`❌ Linked Browser Error: ${error.message}`, 'error');
    throw error;
  }
}

/**
 * Capture Flipkart browser content
 */
async function captureFlipkartBrowserContent() {
  try {
    const browser3 = await launchStealthBrowser('chromium', {
      headless: false,
      args: ['--start-maximized']
    });

    const context3 = await browser3.newContext({
      viewport: { width: 1366, height: 768 }
    });

    await applyStealthToContext(context3);
    const page3 = await context3.newPage();

    broadcastLog(`🌐 Browser 3: Loading Flipkart...`, 'info');
    const flipkartUrl = 'https://www.flipkart.com/login?type=email&verificationType=password&sourceContext=default&ret=%2F';
    await page3.goto(flipkartUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

    const flipkartContent = {
      url: await page3.url(),
      title: await page3.title(),
      content: await page3.innerText()
    };

    broadcastLog(`✅ Flipkart loaded! Title: ${flipkartContent.title}`, 'success');
    return flipkartContent;

  } catch (error) {
    broadcastLog(`❌ Flipkart Browser Error: ${error.message}`, 'error');
    throw error;
  }
}

app.post('/api/start-batch', (req, res) => {
  try {
    const { sessionIds } = req.body;

    if (!excelData.parsed || excelData.rows.length === 0) {
      return res.status(400).json({ error: 'No Excel data loaded' });
    }

    // Check if sessions are saved
    const session1Ready = sessions[1].status === 'saved';
    const session2Ready = sessions[2].status === 'saved';

    if (!session1Ready && !session2Ready) {
      return res.status(400).json({ error: 'No sessions saved. Please setup sessions first.' });
    }

    if (session1Ready && !session2Ready) {
      broadcastLog('⚠️ Only Session 1 is ready. Session 2 will be skipped.', 'info');
    } else if (!session1Ready && session2Ready) {
      broadcastLog('⚠️ Only Session 2 is ready. Session 1 will be skipped.', 'info');
    }

    batchState.isProcessing = true;
    batchState.currentIndex = 0;
    batchState.results = [];
    batchState.stats = {
      total: excelData.rows.length,
      completed: 0,
      failed: 0,
      inProgress: 0,
      session1: { completed: 0, total: 0 },
      session2: { completed: 0, total: 0 },
    };

    broadcastLog(`🚀 Starting batch processing for ${excelData.rows.length} emails`, 'info');

    // Start processing in background
    processBatchEmails().catch((error) => {
      console.error('Batch processing error:', error);
      broadcastLog(`❌ Batch processing error: ${error.message}`, 'error');
      batchState.isProcessing = false;
    });

    res.json({ success: true, message: 'Batch processing started' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * API endpoint to get batch progress
 */
const outputDir = path.join(__dirname, 'output');

/**
 * Build an Excel workbook: one row per input row with its processing status
 */
function buildResultsWorkbook() {
  const latest = new Map();
  batchState.results.forEach((r) => latest.set(`${r.email}|${r.newEmail}`, r));

  const rows = excelData.rows.map((row, i) => {
    const r = latest.get(`${row.email}|${row.new_domain_email}`);
    const status = r ? r.status : 'not processed';
    return {
      row: i + 1,
      email: row.email,
      new_domain_email: row.new_domain_email,
      status,
      session_used: r ? (r.sessionType || `session ${r.sessionId}`) : '',
      processed_at: r ? r.timestamp : '',
      error: r && r.error ? r.error : '',
      details: status === 'success'
        ? 'Login session verified only. Email-change action is not implemented yet.'
        : '',
    };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Results');
  return wb;
}

function saveResultsToDisk() {
  try {
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(outputDir, `results_${stamp}.xlsx`);
    XLSX.writeFile(buildResultsWorkbook(), file);
    broadcastLog(`📄 Results saved to ${file}`, 'success');
  } catch (error) {
    broadcastLog(`❌ Could not save results file: ${error.message}`, 'error');
  }
}

/**
 * API endpoint to download batch results as Excel
 */
app.get('/api/download-results', (req, res) => {
  if (!excelData.parsed) {
    return res.status(400).json({ error: 'No Excel data loaded' });
  }
  const buffer = XLSX.write(buildResultsWorkbook(), { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="batch_results.xlsx"');
  res.send(buffer);
});

app.get('/api/batch-progress', (req, res) => {
  res.json({
    isProcessing: batchState.isProcessing,
    stats: batchState.stats,
    results: batchState.results.slice(-10), // Last 10 results
    currentIndex: batchState.currentIndex,
  });
});

/**
 * API endpoint to open a session in browser
 */
app.post('/api/session/open', async (req, res) => {
  try {
    const { sessionId, url } = req.body;

    if (!sessionId || !url) {
      return res.status(400).json({ error: 'sessionId and url required' });
    }

    if (![1, 2].includes(sessionId)) {
      return res.status(400).json({ error: 'sessionId must be 1 or 2' });
    }

    // Validate URL
    try {
      new URL(url);
    } catch (e) {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    // Update session URL
    sessions[sessionId].url = url;
    sessions[sessionId].status = 'opening';
    saveSessionsIndex();

    // Launch browser
    launchStealthBrowserForSession(sessionId, url).catch((error) => {
      console.error(`Session ${sessionId} error:`, error);
      sessions[sessionId].status = 'error';
      saveSessionsIndex();
      broadcastLog(`❌ Session ${sessionId} error: ${error.message}`, 'error');
    });

    broadcastLog(`📱 Opening Session ${sessionId} with URL: ${url}`, 'info');
    broadcastSpecial('session-opened', { sessionId, url });

    res.json({ success: true, message: `Session ${sessionId} opening...` });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * API endpoint to save a session
 */
app.post('/api/session/save', async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId || ![1, 2].includes(sessionId)) {
      return res.status(400).json({ error: 'sessionId must be 1 or 2' });
    }

    if (!saveResolver) {
      return res.status(400).json({ error: 'No session browser is open. Click "Open Session" first.' });
    }
    saveResolver();
    saveResolver = null;

    res.json({ success: true, message: `Session ${sessionId} saving...` });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * API endpoint to get all sessions
 */
app.get('/api/sessions/list', (req, res) => {
  const sessionsList = Object.entries(sessions).map(([id, data]) => ({
    id: parseInt(id),
    url: data.url,
    status: data.status,
    savedAt: data.savedAt,
    expiresAt: data.expiresAt,
    filePath: data.filePath,
  }));

  res.json({ sessions: sessionsList });
});

/**
 * API endpoint to delete a session
 */
app.post('/api/session/delete', (req, res) => {
  try {
    const { sessionId } = req.body;

    if (!sessionId || ![1, 2].includes(sessionId)) {
      return res.status(400).json({ error: 'sessionId must be 1 or 2' });
    }

    // Delete session file
    if (sessions[sessionId].filePath && fs.existsSync(sessions[sessionId].filePath)) {
      fs.unlinkSync(sessions[sessionId].filePath);
    }

    // Reset session data
    sessions[sessionId] = { status: 'empty', url: null, savedAt: null, filePath: null, expiresAt: null };
    saveSessionsIndex();

    broadcastLog(`🗑️ Session ${sessionId} deleted`, 'info');

    res.json({ success: true, message: `Session ${sessionId} deleted` });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * API endpoint to launch browser with given URL
 */
app.post('/api/launch-browser', async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({ error: 'URL is required' });
    }

    // Validate URL
    try {
      new URL(url);
    } catch (e) {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    // Reset session state
    sessionState = { saved: false, path: null };

    // Launch browser in background (don't await, let it run independently)
    launchBrowserSession(url).catch((error) => {
      console.error('Browser error:', error);
    });

    res.json({ success: true, message: 'Browser launching...' });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * API endpoint to check if session was saved
 */
app.get('/api/session-status', (req, res) => {
  res.json(sessionState);
});

/**
 * Launch stealth browser for session setup
 */
async function launchStealthBrowserForSession(sessionId, url) {
  const browser = await launchStealthBrowser('chromium', {
    headless: false,
    args: ['--start-maximized'],
  });

  const context = await browser.newContext({ viewport: null });
  await applyStealthToContext(context);

  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  // Wait for user to log in (with timeout of 10 minutes)
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Login timeout (10 minutes)')), 10 * 60 * 1000)
  );

  const savePromise = new Promise((resolve) => {
    saveResolver = resolve;
  });

  try {
    await Promise.race([savePromise, timeoutPromise]);
  } catch (error) {
    await browser.close();
    throw error;
  }

  // Save session
  const sessionPath = path.resolve(sessionsDir, `session_${sessionId}.json`);
  await context.storageState({ path: sessionPath });

  // Update session metadata
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 14); // 2 weeks

  sessions[sessionId] = {
    status: 'saved',
    url: url,
    savedAt: new Date().toISOString(),
    expiresAt: expiresAt.toISOString(),
    filePath: sessionPath,
  };
  saveSessionsIndex();

  await browser.close();

  broadcastLog(`✅ Session ${sessionId} saved successfully!`, 'success');
  broadcastSpecial('session-saved', { sessionId, url, filePath: sessionPath });
}

/**
 * Process all emails in batch using saved sessions or Gmail session
 */
async function processBatchEmails() {
  const totalEmails = excelData.rows.length;

  // Check if Gmail session exists
  const gmailSessionStatus = getGmailSessionStatus();

  // Check for linked session availability
  const hasLinkedSession = (sessions[1]?.status === 'saved') || (sessions[2]?.status === 'saved');

  if (gmailSessionStatus.exists && hasLinkedSession) {
    // ✨ DUAL BROWSER MODE: Gmail + Linked in separate browsers!
    broadcastLog(`\n🎯 DUAL BROWSER MODE ACTIVE!`, 'success');
    broadcastLog(`   Browser 1: 📧 Gmail Session`, 'info');
    broadcastLog(`   Browser 2: 🔗 Linked Session`, 'info');
    broadcastLog(``, 'info');
    broadcastLog(`   Each email pair will process in BOTH browsers simultaneously!`, 'success');

    batchState.stats.total = totalEmails;

    for (let i = 0; i < totalEmails; i++) {
      if (!batchState.isProcessing) {
        broadcastLog('⏹️ Batch processing stopped', 'info');
        break;
      }

      const emailData = excelData.rows[i];
      const email = emailData.email;
      const newEmail = emailData.new_domain_email;

      batchState.currentIndex = i + 1;
      batchState.stats.inProgress = 2; // 2 browsers processing

      broadcastLog(`\n📧 [${i + 1}/${totalEmails}] Processing: ${email} → ${newEmail}`, 'info');
      broadcastLog(`   🌐 Starting 2 browsers...`, 'info');

      let gmailSuccess = false;
      let linkedSuccess = false;
      let gmailError = null;
      let linkedError = null;

      // Process with BOTH browsers in parallel
      try {
        // Browser 1: Gmail
        try {
          await processEmailWithGmailSession(email, newEmail);
          gmailSuccess = true;
          broadcastLog(`   ✅ Browser 1 (Gmail): Success`, 'success');
        } catch (error) {
          gmailError = error.message;
          broadcastLog(`   ❌ Browser 1 (Gmail): ${error.message}`, 'error');
        }

        // Browser 2: Linked Session
        const linkedSessionId = sessions[1]?.status === 'saved' ? 1 : 2;
        try {
          await processEmailWithLinkedSession(linkedSessionId, email, newEmail);
          linkedSuccess = true;
          broadcastLog(`   ✅ Browser 2 (Linked #${linkedSessionId}): Success`, 'success');
        } catch (error) {
          linkedError = error.message;
          broadcastLog(`   ❌ Browser 2 (Linked #${linkedSessionId}): ${error.message}`, 'error');
        }

        // Count as completed if at least one succeeded
        if (gmailSuccess || linkedSuccess) {
          batchState.stats.completed++;
        } else {
          batchState.stats.failed++;
        }

        batchState.stats.inProgress = 0;

        batchState.results.push({
          email,
          newEmail,
          status: (gmailSuccess || linkedSuccess) ? 'success' : 'failed',
          sessionType: 'dual-browser',
          browsers: {
            gmail: { success: gmailSuccess, error: gmailError },
            linked: { success: linkedSuccess, error: linkedError }
          },
          timestamp: new Date().toLocaleTimeString(),
        });

        broadcastLog(`   📊 Result: Gmail=${gmailSuccess ? '✅' : '❌'} | Linked=${linkedSuccess ? '✅' : '❌'}`, 'info');

      } catch (error) {
        batchState.stats.failed++;
        batchState.stats.inProgress = 0;
        broadcastLog(`   ❌ Error: ${error.message}`, 'error');
      }

      // Update progress
      broadcastSpecial('batch-progress', { stats: batchState.stats, results: batchState.results });
    }
  } else if (gmailSessionStatus.exists) {
    // Gmail only mode
    broadcastLog(`\n📧 Using Gmail Session only (no Linked session available)`, 'info');
    broadcastLog(`   To enable dual-browser mode, capture a Linked session in Phase 3A`, 'info');

    batchState.stats.total = totalEmails;

    for (let i = 0; i < totalEmails; i++) {
      if (!batchState.isProcessing) {
        broadcastLog('⏹️ Batch processing stopped', 'info');
        break;
      }

      const emailData = excelData.rows[i];
      const email = emailData.email;
      const newEmail = emailData.new_domain_email;

      batchState.currentIndex = i + 1;
      batchState.stats.inProgress = 1;

      broadcastLog(`\n📧 [${i + 1}/${totalEmails}] Processing: ${email} → ${newEmail}`, 'info');

      try {
        await processEmailWithGmailSession(email, newEmail);

        batchState.stats.completed++;
        batchState.stats.inProgress = 0;

        batchState.results.push({
          email,
          newEmail,
          status: 'success',
          sessionType: 'gmail',
          timestamp: new Date().toLocaleTimeString(),
        });

        broadcastLog(`✅ Completed: ${email}`, 'success');
      } catch (error) {
        batchState.stats.failed++;
        batchState.stats.inProgress = 0;

        batchState.results.push({
          email,
          newEmail,
          status: 'failed',
          sessionType: 'gmail',
          timestamp: new Date().toLocaleTimeString(),
          error: error.message,
        });

        broadcastLog(`❌ Failed: ${email} - ${error.message}`, 'error');
      }

      broadcastSpecial('batch-progress', { stats: batchState.stats, results: batchState.results });
    }
  } else {
    // Fall back to multi-session mode
    broadcastLog(`\n🔄 Using multi-session mode`, 'info');

    // Split emails between sessions (round-robin)
    const emailsForSession1 = [];
    const emailsForSession2 = [];

    excelData.rows.forEach((emailData, index) => {
      if (index % 2 === 0) {
        emailsForSession1.push(emailData);
      } else {
        emailsForSession2.push(emailData);
      }
    });

    batchState.stats.session1.total = emailsForSession1.length;
    batchState.stats.session2.total = emailsForSession2.length;

    broadcastLog(`📊 Session Distribution:`, 'info');
    broadcastLog(`   Session 1: ${emailsForSession1.length} emails`, 'info');
    broadcastLog(`   Session 2: ${emailsForSession2.length} emails`, 'info');

    // Process with Session 1
    if (emailsForSession1.length > 0 && sessions[1].status === 'saved') {
      await processEmailsWithSession(1, emailsForSession1);
    } else if (emailsForSession1.length > 0) {
      broadcastLog(`⚠️ Session 1 not ready, skipping ${emailsForSession1.length} emails`, 'error');
      batchState.stats.failed += emailsForSession1.length;
    }

    // Process with Session 2
    if (emailsForSession2.length > 0 && sessions[2].status === 'saved') {
      await processEmailsWithSession(2, emailsForSession2);
    } else if (emailsForSession2.length > 0) {
      broadcastLog(`⚠️ Session 2 not ready, skipping ${emailsForSession2.length} emails`, 'error');
      batchState.stats.failed += emailsForSession2.length;
    }
  }

  batchState.isProcessing = false;
  broadcastLog(`\n✨ Batch processing complete!`, 'success');
  broadcastLog(`   Completed: ${batchState.stats.completed}/${totalEmails}`, 'success');
  broadcastLog(`   Failed: ${batchState.stats.failed}/${totalEmails}`, 'success');
  saveResultsToDisk();
  broadcastSpecial('batch-complete', { stats: batchState.stats });
}

/**
 * Process emails with a specific saved session
 */
async function processEmailsWithSession(sessionId, emailList) {
  const sessionFile = sessions[sessionId].filePath;

  if (!fs.existsSync(sessionFile)) {
    broadcastLog(`❌ Session ${sessionId} file not found`, 'error');
    batchState.stats.failed += emailList.length;
    return;
  }

  for (const emailData of emailList) {
    if (!batchState.isProcessing) {
      broadcastLog('⏹️ Batch processing stopped', 'info');
      break;
    }

    const email = emailData.email;
    const newEmail = emailData.new_domain_email;

    batchState.currentIndex++;
    batchState.stats.inProgress = 1;

    broadcastLog(`\n📧 [Session ${sessionId}] Processing: ${email} → ${newEmail}`, 'info');

    try {
      // Load and use saved session
      await procesEmailWithSavedSession(sessionId, sessionFile, email, newEmail);

      batchState.stats.completed++;
      batchState.stats[`session${sessionId}`].completed++;
      batchState.stats.inProgress = 0;

      batchState.results.push({
        email,
        newEmail,
        status: 'success',
        sessionId,
        timestamp: new Date().toLocaleTimeString(),
      });

      broadcastLog(`✅ Completed: ${email}`, 'success');
    } catch (error) {
      batchState.stats.failed++;
      batchState.stats.inProgress = 0;

      batchState.results.push({
        email,
        newEmail,
        status: 'failed',
        sessionId,
        timestamp: new Date().toLocaleTimeString(),
        error: error.message,
      });

      broadcastLog(`❌ Failed: ${email} - ${error.message}`, 'error');
    }

    // Update progress
    broadcastSpecial('batch-progress', { stats: batchState.stats, results: batchState.results });
  }
}

/**
 * Process a single email using saved session
 */
async function procesEmailWithSavedSession(sessionId, sessionFile, email, newEmail) {
  const browser = await launchStealthBrowser('chromium', {
    headless: true,
  });

  try {
    // Load saved session
    const storageState = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));
    const context = await browser.newContext({ storageState });

    await applyStealthToContext(context);
    const page = await context.newPage();

    // Navigate to the URL from session
    const sessionUrl = sessions[sessionId].url;
    await page.goto(sessionUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Session is loaded and authenticated
    broadcastLog(`   ✅ Session loaded, authenticated as: ${email}`, 'info');

    await context.close();
  } finally {
    await browser.close();
  }
}

/**
 * Process a single email using captured Gmail session
 */
async function processEmailWithGmailSession(email, newEmail) {
  // ⚠️ DEMO MODE: Use visible browser so you can watch!
  const browser = await launchStealthBrowser('chromium', {
    headless: false,  // ← VISIBLE BROWSER WINDOW
  });

  try {
    broadcastLog(`   🌐 Opening visible browser...`, 'info');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Load captured Gmail session
    broadcastLog(`   📂 Loading saved Gmail session...`, 'info');
    const sessionData = JSON.parse(fs.readFileSync(gmailSessionFile, 'utf-8'));

    const context = await browser.newContext({
      storageState: sessionData.storageState,
      viewport: { width: 1366, height: 768 }
    });

    await applyStealthToContext(context);
    const page = await context.newPage();

    broadcastLog(`   🔑 Session cookies loaded (${sessionData.storageState.cookies.length} cookies)`, 'info');
    await new Promise(resolve => setTimeout(resolve, 1500));

    // Navigate to Gmail (user already logged in!)
    broadcastLog(`   🚀 Navigating to Gmail...`, 'info');
    await page.goto('https://mail.google.com', {
      waitUntil: 'domcontentloaded',
      timeout: 30000
    });

    broadcastLog(`   ⏳ Waiting for Gmail to load...`, 'info');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Verify authenticated
    broadcastLog(`   🔍 Verifying authentication...`, 'info');
    const isAuthenticated = await page.evaluate(() => {
      return document.body.innerText.includes('Gmail') ||
             document.body.innerText.includes('Inbox');
    });

    if (!isAuthenticated) {
      throw new Error('Gmail authentication failed - session may be expired');
    }

    broadcastLog(`   ✅ AUTHENTICATED! Gmail session loaded successfully!`, 'success');
    broadcastLog(`   📧 Processing email pair: ${email} → ${newEmail}`, 'info');

    // Show browser for 3 seconds so you can see what happened
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Get Gmail inbox info (optional demo action)
    const inboxInfo = await page.evaluate(() => {
      const inboxElement = document.querySelector('[data-tooltip="Inbox"]');
      return {
        url: window.location.href,
        title: document.title,
        inboxVisible: !!inboxElement
      };
    });

    broadcastLog(`   📊 Gmail Page Info:`, 'info');
    broadcastLog(`      URL: ${inboxInfo.url}`, 'info');
    broadcastLog(`      Title: ${inboxInfo.title}`, 'info');
    broadcastLog(`   👀 Browser stays VISIBLE for 15 seconds - WATCH YOUR SCREEN!`, 'success');
    broadcastLog(`   💡 You should see: Gmail inbox, emails, your account name`, 'info');

    // Keep the browser open MUCH LONGER so user can see everything!
    await new Promise(resolve => setTimeout(resolve, 15000));

    broadcastLog(`   🎬 Demo complete - closing browser`, 'info');
    await context.close();
  } catch (error) {
    console.error('processEmailWithGmailSession error:', error);
    broadcastLog(`   ❌ Error: ${error.message}`, 'error');
    broadcastLog(`   💡 Check server console for more details`, 'error');
    throw error;
  } finally {
    try {
      broadcastLog(`   🧹 Closing browser...`, 'info');
      await new Promise(resolve => setTimeout(resolve, 500));
      await browser.close();
    } catch (closeError) {
      console.error('Error closing browser:', closeError);
    }
  }
}

/**
 * Process email with Linked Session (multi-session from Phase 3A)
 */
async function processEmailWithLinkedSession(sessionId, email, newEmail) {
  let browser;
  let context;

  try {
    broadcastLog(`\n      🌐 Browser 2 launching...`, 'info');

    browser = await launchStealthBrowser('chromium', {
      headless: false,  // ← VISIBLE BROWSER WINDOW
      args: ['--start-maximized', '--new-window']
    });

    broadcastLog(`      ✅ Browser 2 launched - check your screen!`, 'success');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Load linked session
    broadcastLog(`      📂 Loading Linked Session #${sessionId}...`, 'info');
    const sessionFile = sessions[sessionId].filePath;

    if (!fs.existsSync(sessionFile)) {
      throw new Error(`Session ${sessionId} file not found`);
    }

    const sessionData = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));

    context = await browser.newContext({
      storageState: sessionData,
      viewport: { width: 1366, height: 768 }
    });

    await applyStealthToContext(context);
    const page = await context.newPage();

    broadcastLog(`      🔑 Linked session loaded (Session #${sessionId})`, 'success');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Navigate to target site
    const targetUrl = sessions[sessionId].url;
    broadcastLog(`      🚀 Navigating to: ${targetUrl.substring(0, 50)}...`, 'info');

    try {
      await page.goto(targetUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 30000
      });
    } catch (err) {
      broadcastLog(`      ⚠️ Navigation warning: ${err.message}`, 'error');
    }

    broadcastLog(`      ⏳ Waiting 2 seconds for page to load...`, 'info');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Verify authenticated
    broadcastLog(`      🔍 Verifying authentication...`, 'info');
    const isAuthenticated = await page.evaluate(() => {
      return document.body.innerText.length > 100; // Check if page has content
    });

    if (!isAuthenticated) {
      throw new Error('Linked session authentication failed');
    }

    broadcastLog(`      ✅ AUTHENTICATED! Linked session loaded!`, 'success');
    broadcastLog(`      📧 Processing: ${email} → ${newEmail}`, 'info');

    broadcastLog(`      👀 Browser 2 visible for 10 seconds - WATCH!`, 'success');
    await new Promise(resolve => setTimeout(resolve, 10000));

    broadcastLog(`      🎬 Browser 2 demo complete`, 'success');

  } catch (error) {
    console.error('processEmailWithLinkedSession error:', error);
    broadcastLog(`      ❌ Error: ${error.message}`, 'error');
    throw error;

  } finally {
    try {
      if (context) {
        broadcastLog(`      🧹 Closing Browser 2 context...`, 'info');
        await context.close();
      }
      if (browser) {
        broadcastLog(`      🛑 Closing Browser 2`, 'info');
        await new Promise(resolve => setTimeout(resolve, 500));
        await browser.close();
      }
    } catch (closeError) {
      console.error('Error closing Browser 2:', closeError);
    }
  }
}

/**
 * Launch stealth browser for batch processing (without manual prompt)
 */
async function launchStealthBrowserForBatch(url, email) {
  const browser = await chromium.launch({
    headless: false,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      '--disable-blink-features=AutomationControlled',
      '--disable-features=IsolateOrigins,site-per-process',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-infobars',
      '--window-size=1366,768',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu',
      '--start-maximized',
    ],
  });

  const context = await browser.newContext({ viewport: null });
  await applyClientSideStealthToContext(context);

  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  // Wait for user to log in (with timeout of 5 minutes)
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Login timeout (5 minutes)')), 5 * 60 * 1000)
  );

  const savePromise = new Promise((resolve) => {
    saveResolver = resolve;
  });

  try {
    await Promise.race([savePromise, timeoutPromise]);
  } catch (error) {
    await browser.close();
    throw error;
  }

  // Save session
  const sessionPath = path.resolve(__dirname, `sessions/${email.split('@')[0]}_session.json`);
  const sessionsDir = path.dirname(sessionPath);

  if (!fs.existsSync(sessionsDir)) {
    fs.mkdirSync(sessionsDir, { recursive: true });
  }

  await context.storageState({ path: sessionPath });
  await browser.close();
}

/**
 * Launch stealth browser with URL (legacy single-session mode)
 */
async function launchBrowserSession(url) {
  broadcastLog(`📱 Launching stealth browser with URL: ${url}`, 'info');

  try {
    const browser = await launchStealthBrowser('chromium', {
      headless: false,
      args: ['--start-maximized'],
    });

    const context = await browser.newContext({ viewport: null });

    // Apply stealth overrides
    await applyStealthToContext(context);

    const page = await context.newPage();

    broadcastLog('🌐 Navigating to URL...', 'info');
    await page.goto(url, { waitUntil: 'domcontentloaded' });

    broadcastLog('====================================================', 'success');
    broadcastLog('✅ Browser launched in stealth mode!', 'success');
    broadcastLog('Log in manually in the browser window.', 'info');
    broadcastLog('Once you are fully logged in, click the Save button.', 'info');
    broadcastLog('====================================================', 'success');

    // Notify browser that we're ready for save action
    broadcastSpecial('ready-for-save');

    // Wait for save signal from browser
    await new Promise((resolve) => {
      saveResolver = resolve;
    });

    // Save session
    broadcastLog('💾 Saving session...', 'info');
    const sessionPath = path.resolve(__dirname, 'session.json');
    await context.storageState({ path: sessionPath });

    // Update session state
    sessionState.saved = true;
    sessionState.path = sessionPath;

    broadcastLog(`✅ Session saved to ${sessionPath}`, 'success');
    broadcastSpecial('session-saved', { path: sessionPath });

    await browser.close();
  } catch (error) {
    broadcastLog(`❌ Error: ${error.message}`, 'error');
  }
}

/**
 * WebSocket connection handler
 */
wss.on('connection', (ws) => {
  console.log('🔗 Client connected to WebSocket');
  wsClients.push(ws);

  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data);

      if (message.type === 'save-session') {
        console.log('💾 Save session triggered from browser');
        if (saveResolver) {
          saveResolver();
          saveResolver = null;
        }
      } else if (message.type === 'stop-batch') {
        console.log('⏹️ Stop batch processing triggered');
        batchState.isProcessing = false;
      }
    } catch (error) {
      console.error('Error handling WebSocket message:', error);
    }
  });

  ws.on('close', () => {
    console.log('🔗 Client disconnected from WebSocket');
    wsClients = wsClients.filter((client) => client !== ws);
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`\n🚀 Stealth Session Saver running at http://localhost:${PORT}`);
  console.log('Open your browser and navigate to the URL above.\n');
});
