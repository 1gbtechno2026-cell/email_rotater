import { chromium } from 'playwright-extra';
import stealth from 'puppeteer-extra-plugin-stealth';
import readline from 'node:readline';
import path from 'node:path';

// 1. Apply the stealth plugin to the browser
chromium.use(stealth());

const url = process.argv[2];

if (!url) {
  console.error('Usage: node save-session.mjs <url>');
  process.exit(1);
}

/**
 * Injects client-side anti-detection overrides to conceal automation signals
 */
async function applyClientSideStealthToContext(context) {
  await context.addInitScript(() => {
    // Mask navigator.webdriver
    try {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
        configurable: true,
      });
      delete Object.getPrototypeOf(navigator).webdriver;
    } catch (e) {}

    // Mock chrome runtime
    window.chrome = window.chrome || {
      runtime: {
        OnInstalledReason: {
          CHROME_UPDATE: 'chrome_update',
          INSTALL: 'install',
          SHARED_MODULE_UPDATE: 'shared_module_update',
          UPDATE: 'update',
        },
        connect: function () {},
        sendMessage: function () {},
      },
      app: {
        isInstalled: false,
      },
      csi: function () {},
      loadTimes: function () {},
    };

    // Mock permissions query API
    try {
      const originalQuery = window.navigator.permissions && window.navigator.permissions.query;
      if (originalQuery) {
        window.navigator.permissions.query = (parameters) =>
          parameters && parameters.name === 'notifications'
            ? Promise.resolve({ state: Notification.permission, onchange: null })
            : originalQuery(parameters);
      }
    } catch (e) {}

    // Ensure realistic navigator.languages
    try {
      Object.defineProperty(navigator, 'languages', {
        get: () => ['en-US', 'en'],
        configurable: true,
      });
    } catch (e) {}
  });
}

(async () => {
  console.log('Launching browser...');

  // 2. Launch Chromium with comprehensive anti-bot evasion arguments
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
      '--start-maximized'
    ]
  });

  // 3. Create context and page
  const context = await browser.newContext({ viewport: null });

  // Apply client-side stealth overrides
  await applyClientSideStealthToContext(context);

  const page = await context.newPage();

  console.log(`Navigating to ${url}...`);
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  console.log('====================================================');
  console.log('Log in manually in the browser window.');
  console.log('Once you are fully logged in, come back here and press [ENTER].');
  console.log('====================================================');

  // 4. Wait for you to press Enter in the terminal
  await new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question('', () => {
      rl.close();
      resolve();
    });
  });

  // 5. Save the cookies and close
  console.log('Saving session...');
  const sessionPath = path.resolve('session.json');
  await context.storageState({ path: sessionPath });
  await browser.close();

  console.log(`✅ Success! Session saved to ${sessionPath}`);
})();