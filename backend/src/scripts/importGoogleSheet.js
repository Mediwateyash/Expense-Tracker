import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { getOrCreateSettings } from '../models/Settings.js';
import { previewExcelImport, commitExcelImport } from '../services/excelService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_XLSX_PATH = path.resolve(__dirname, '../../data/earning-tracker.xlsx');

async function run() {
  const xlsxPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_XLSX_PATH;
  if (!fs.existsSync(xlsxPath)) {
    throw new Error(`Workbook not found at ${xlsxPath}`);
  }

  await connectDB();
  await getOrCreateSettings();

  const yash = await User.findOne({ username: 'yash' });
  if (!yash) {
    throw new Error('User "yash" not found. Run "npm run seed" first.');
  }

  const buffer = fs.readFileSync(xlsxPath);
  const preview = await previewExcelImport(buffer);

  const rowsToCommit = preview.rows.map((r) => {
    if (r.status === 'ambiguous') {
      // Workbook dates are Nov-Dec 2026 in DD/MM/YY format
      return {
        rowNumber: r.rowNumber,
        dateIso: r.dateInfo.dmyOption.iso,
        hasTime: r.dateInfo.hasTime,
        type: r.normalized.type,
        appName: r.normalized.appName,
        category: r.normalized.category,
        paymentMode: r.normalized.paymentMode,
        amount: r.normalized.amount,
        notes: r.normalized.notes,
      };
    }

    if (r.status === 'invalid') {
      // Rows 44 & 45 had expense labels in the Date column; assign 29/11/26 (last recorded date in sheet)
      return {
        rowNumber: r.rowNumber,
        date: '2026-11-29',
        hasTime: false,
        type: r.normalized.type,
        appName: r.normalized.appName,
        category: r.normalized.category,
        paymentMode: r.normalized.paymentMode,
        amount: r.normalized.amount,
        notes: r.normalized.notes,
      };
    }

    return {
      rowNumber: r.rowNumber,
      dateIso: r.normalized.dateIso,
      hasTime: r.normalized.hasTime,
      type: r.normalized.type,
      appName: r.normalized.appName,
      category: r.normalized.category,
      paymentMode: r.normalized.paymentMode,
      amount: r.normalized.amount,
      notes: r.normalized.notes,
    };
  });

  const result = await commitExcelImport(rowsToCommit, yash._id, { skipDuplicates: true });
  console.log(
    `Workbook import complete: ${result.importedCount} imported, ${result.skippedDuplicatesCount} duplicates skipped, ${result.failedCount} failed.`
  );

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
