#!/usr/bin/env node

/**
 * Diagnostic tool to check system setup and identify issues
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

console.log('\n🔍 Stealth Session Processor - Diagnostic Tool\n');
console.log('=' .repeat(60));

async function checkNodeVersion() {
  console.log('\n📌 Node.js Version:');
  const { stdout } = await execAsync('node --version');
  const version = stdout.trim();
  const majorVersion = parseInt(version.split('.')[0].substring(1));

  if (majorVersion >= 16) {
    console.log(`  ✅ ${version} (Compatible)`);
    return true;
  } else {
    console.log(`  ❌ ${version} (Need 16+)`);
    return false;
  }
}

function checkFiles() {
  console.log('\n📁 Required Files:');

  const requiredFiles = [
    'index.html',
    'server.js',
    'package.json',
    'package-lock.json',
  ];

  let allPresent = true;
  requiredFiles.forEach(file => {
    const exists = fs.existsSync(path.join(__dirname, file));
    console.log(`  ${exists ? '✅' : '❌'} ${file}`);
    if (!exists) allPresent = false;
  });

  return allPresent;
}

function checkDependencies() {
  console.log('\n📦 Dependencies:');

  const packagePath = path.join(__dirname, 'package.json');
  if (!fs.existsSync(packagePath)) {
    console.log('  ❌ package.json not found');
    return false;
  }

  try {
    const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf-8'));
    const requiredDeps = ['express', 'ws', 'multer', 'xlsx', 'playwright', 'playwright-extra'];

    let allPresent = true;
    requiredDeps.forEach(dep => {
      const exists = pkg.dependencies && pkg.dependencies[dep];
      console.log(`  ${exists ? '✅' : '❌'} ${dep}`);
      if (!exists) allPresent = false;
    });

    return allPresent;
  } catch (error) {
    console.log(`  ❌ Error reading package.json: ${error.message}`);
    return false;
  }
}

function checkNodeModules() {
  console.log('\n🔗 node_modules:');

  const nodeModulesPath = path.join(__dirname, 'node_modules');
  const exists = fs.existsSync(nodeModulesPath);

  if (exists) {
    const moduleCount = fs.readdirSync(nodeModulesPath).length;
    console.log(`  ✅ Installed (${moduleCount} modules)`);
    return true;
  } else {
    console.log(`  ❌ Not installed`);
    console.log(`     Run: npm install`);
    return false;
  }
}

function checkDirectories() {
  console.log('\n📂 Directories:');

  const dirs = [
    { name: 'uploads', desc: 'Temp file uploads', create: true },
    { name: 'sessions', desc: 'Saved sessions', create: true },
  ];

  let allGood = true;
  dirs.forEach(dir => {
    const dirPath = path.join(__dirname, dir.name);
    const exists = fs.existsSync(dirPath);

    if (exists) {
      console.log(`  ✅ ${dir.name}/ (${dir.desc})`);
    } else {
      console.log(`  ⚠️  ${dir.name}/ missing (${dir.desc})`);
      if (dir.create) {
        try {
          fs.mkdirSync(dirPath, { recursive: true });
          console.log(`     Created directory`);
        } catch (e) {
          console.log(`     Failed to create: ${e.message}`);
          allGood = false;
        }
      }
    }
  });

  return allGood;
}

function checkFilePermissions() {
  console.log('\n🔐 File Permissions:');

  const files = [
    'index.html',
    'server.js',
    'package.json',
  ];

  let allReadable = true;
  files.forEach(file => {
    const filePath = path.join(__dirname, file);
    try {
      fs.accessSync(filePath, fs.constants.R_OK);
      console.log(`  ✅ ${file} (readable)`);
    } catch (error) {
      console.log(`  ❌ ${file} (not readable)`);
      allReadable = false;
    }
  });

  return allReadable;
}

function checkFileInput() {
  console.log('\n📝 File Input Configuration:');

  const htmlPath = path.join(__dirname, 'index.html');
  try {
    const html = fs.readFileSync(htmlPath, 'utf-8');

    const hasAccept = html.includes('accept=');
    const hasMimeTypes = html.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const hasValidation = html.includes('isExcel');

    console.log(`  ${hasAccept ? '✅' : '❌'} File accept attribute present`);
    console.log(`  ${hasMimeTypes ? '✅' : '❌'} MIME types defined`);
    console.log(`  ${hasValidation ? '✅' : '❌'} File validation logic present`);

    return hasAccept && hasMimeTypes && hasValidation;
  } catch (error) {
    console.log(`  ❌ Error checking HTML: ${error.message}`);
    return false;
  }
}

async function runDiagnostics() {
  let allGood = true;

  try {
    allGood = await checkNodeVersion() && allGood;
  } catch (error) {
    console.log(`  ❌ Error: ${error.message}`);
    allGood = false;
  }

  allGood = checkFiles() && allGood;
  allGood = checkDependencies() && allGood;
  allGood = checkNodeModules() && allGood;
  allGood = checkDirectories() && allGood;
  allGood = checkFilePermissions() && allGood;
  allGood = checkFileInput() && allGood;

  console.log('\n' + '='.repeat(60));

  if (allGood) {
    console.log('\n✅ All checks passed! You\'re ready to run:\n');
    console.log('  npm start\n');
  } else {
    console.log('\n⚠️  Some checks failed. Steps to fix:\n');
    console.log('  1. npm install          (install dependencies)');
    console.log('  2. mkdir -p uploads     (create uploads dir)');
    console.log('  3. mkdir -p sessions    (create sessions dir)');
    console.log('  4. npm start            (start server)\n');
  }

  console.log('='.repeat(60) + '\n');
}

runDiagnostics().catch(error => {
  console.error('❌ Diagnostic error:', error);
  process.exit(1);
});
