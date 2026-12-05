#!/usr/bin/env node

/**
 * Quick script to create a sample test Excel file
 */

import XLSX from 'xlsx';
import path from 'path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Generate sample data
const data = [
  { email: 'alice.johnson@example.com', new_domain_email: 'alice.johnson@newcorp.com' },
  { email: 'bob.smith@example.com', new_domain_email: 'bob.smith@newcorp.com' },
  { email: 'carol.white@example.com', new_domain_email: 'carol.white@newcorp.com' },
  { email: 'david.brown@example.com', new_domain_email: 'david.brown@newcorp.com' },
  { email: 'emma.davis@example.com', new_domain_email: 'emma.davis@newcorp.com' },
  { email: 'frank.miller@example.com', new_domain_email: 'frank.miller@newcorp.com' },
  { email: 'grace.taylor@example.com', new_domain_email: 'grace.taylor@newcorp.com' },
  { email: 'henry.anderson@example.com', new_domain_email: 'henry.anderson@newcorp.com' },
  { email: 'iris.thomas@example.com', new_domain_email: 'iris.thomas@newcorp.com' },
  { email: 'jack.moore@example.com', new_domain_email: 'jack.moore@newcorp.com' },
];

try {
  // Create worksheet
  const ws = XLSX.utils.json_to_sheet(data);

  // Create workbook
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Emails');

  // Write file
  const filePath = path.join(__dirname, 'test_data.xlsx');
  XLSX.writeFile(wb, filePath);

  console.log('✅ Test Excel file created successfully!');
  console.log(`📁 File: ${filePath}`);
  console.log(`📊 Records: ${data.length}`);
  console.log('\n📋 Columns:');
  console.log('  • email');
  console.log('  • new_domain_email');
  console.log('\n🚀 You can now upload this file in the UI!');
} catch (error) {
  console.error('❌ Error creating test file:', error.message);
  process.exit(1);
}
