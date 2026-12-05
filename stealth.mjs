import { chromium, firefox } from 'playwright-extra';
import stealthPlugin from 'puppeteer-extra-plugin-stealth';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Register stealth plugin for chromium
const stealth = stealthPlugin();
chromium.use(stealth);

/**
 * Returns executable path for custom browsers (Brave, Chrome) across macOS, Windows, Linux
 */
export function getBrowserExecutablePath(engine) {
  if (process.env.BRAVE_PATH && fs.existsSync(process.env.BRAVE_PATH)) {
    return process.env.BRAVE_PATH;
  }
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const platform = os.platform();

  if (engine === 'brave') {
    if (platform === 'darwin') {
      const macBrave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
      if (fs.existsSync(macBrave)) return macBrave;
    } else if (platform === 'win32') {
      const candidates = [
        path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
        'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
        'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      ];
      for (const p of candidates) {
        if (p && fs.existsSync(p)) return p;
      }
    } else if (platform === 'linux') {
      const linuxBrave = '/usr/bin/brave-browser';
      if (fs.existsSync(linuxBrave)) return linuxBrave;
    }
  }

  if (engine === 'chrome') {
    if (platform === 'darwin') {
      const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
      if (fs.existsSync(macChrome)) return macChrome;
    } else if (platform === 'win32') {
      const candidates = [
        path.join(process.env.PROGRAMFILES || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(process.env['PROGRAMFILES(X86)'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      ];
      for (const p of candidates) {
        if (p && fs.existsSync(p)) return p;
      }
    } else if (platform === 'linux') {
      const linuxChrome = '/usr/bin/google-chrome';
      if (fs.existsSync(linuxChrome)) return linuxChrome;
    }
  }

  return null;
}

/**
 * Launches browser with stealth configurations & anti-bot evasion arguments
 */
export async function launchStealthBrowser(engine = 'chromium', options = {}) {
  const isHeadless = options.headless !== undefined ? options.headless : false;

  if (engine === 'firefox') {
    return firefox.launch({
      headless: isHeadless,
      ...options,
    });
  }

  // Anti-detection launch arguments for Chromium / Brave / Chrome
  const defaultArgs = [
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
  ];

  const launchOptions = {
    headless: isHeadless,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [...defaultArgs, ...(options.args || [])],
    ...options,
  };

  const executablePath = getBrowserExecutablePath(engine);
  if (executablePath) {
    launchOptions.executablePath = executablePath;
  }

  return chromium.launch(launchOptions);
}

/**
 * Injects client-side anti-detection overrides to conceal automation signals in page frames
 */
export async function applyStealthToContext(context) {
  await context.addInitScript(() => {
    // 1. Mask navigator.webdriver
    try {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
        configurable: true,
      });
      delete Object.getPrototypeOf(navigator).webdriver;
    } catch (e) {}

    // 2. Mock chrome runtime & properties
    window.chrome = window.chrome || {
      runtime: {
        OnInstalledReason: {
          CHROME_UPDATE: 'chrome_update',
          INSTALL: 'install',
          SHARED_MODULE_UPDATE: 'shared_module_update',
          UPDATE: 'update',
        },
        OnRestartRequiredReason: {
          APP_UPDATE: 'app_update',
          OS_UPDATE: 'os_update',
          PERIODIC: 'periodic',
        },
        PlatformArch: {
          ARM: 'arm',
          ARM64: 'arm64',
          MIPS: 'mips',
          MIPS64: 'mips64',
          X86_32: 'x86-32',
          X86_64: 'x86-64',
        },
        PlatformNaclArch: {
          ARM: 'arm',
          MIPS: 'mips',
          MIPS64: 'mips64',
          X86_32: 'x86-32',
          X86_64: 'x86-64',
        },
        PlatformOs: {
          ANDROID: 'android',
          CROS: 'cros',
          LINUX: 'linux',
          MAC: 'mac',
          OPENBSD: 'openbsd',
          WIN: 'win',
        },
        RequestUpdateCheckStatus: {
          NO_UPDATE: 'no_update',
          THROTTLED: 'throttled',
          UPDATE_AVAILABLE: 'update_available',
        },
        connect: function () {},
        sendMessage: function () {},
      },
      app: {
        isInstalled: false,
        InstallState: {
          DISABLED: 'disabled',
          INSTALLED: 'installed',
          NOT_INSTALLED: 'not_installed',
        },
        RunningState: {
          CAN_NOT_RUN: 'cannot_run',
          READY_TO_RUN: 'ready_to_run',
          RUNNING: 'running',
        },
      },
      csi: function () {},
      loadTimes: function () {},
    };

    // 3. Mock navigator.plugins & navigator.mimeTypes
    try {
      const makePlugin = (name, filename, description) => ({
        name,
        filename,
        description,
        length: 1,
        0: { type: 'application/x-google-chrome-pdf', suffixes: 'pdf', description: '' },
      });
      const pluginList = [
        makePlugin('PDF Viewer', 'pdfviewer.plugin', 'Portable Document Format'),
        makePlugin('Chrome PDF Viewer', 'mhjfbheakdefabbgepocflhhbmodallg', ''),
        makePlugin('Chromium PDF Viewer', 'internal-pdf-viewer', ''),
      ];
      Object.defineProperty(navigator, 'plugins', {
        get: () => pluginList,
        configurable: true,
      });
    } catch (e) {}

    // 4. Mock permissions query API
    try {
      const originalQuery = window.navigator.permissions && window.navigator.permissions.query;
      if (originalQuery) {
        window.navigator.permissions.query = (parameters) =>
          parameters && parameters.name === 'notifications'
            ? Promise.resolve({ state: Notification.permission, onchange: null })
            : originalQuery(parameters);
      }
    } catch (e) {}

    // 5. Ensure navigator.languages is realistic
    try {
      Object.defineProperty(navigator, 'languages', {
        get: () => ['en-US', 'en'],
        configurable: true,
      });
    } catch (e) {}
  });
}

export default {
  getBrowserExecutablePath,
  launchStealthBrowser,
  applyStealthToContext,
};
