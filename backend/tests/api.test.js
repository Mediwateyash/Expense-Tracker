import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as XLSX from 'xlsx';

import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Transaction } from '../src/models/Transaction.js';
import { getOrCreateSettings } from '../src/models/Settings.js';
import { formatDateDDMMYY, resolveDateRange } from '../src/utils/dateRange.js';
import { inspectExcelDate } from '../src/services/excelService.js';
import { normalizeMongoUri } from '../src/config/db.js';
import { askGeminiWithContext } from '../src/services/chatService.js';

let mongod;
let app;
let yashToken;
let vaibhavToken;
let yashUser;
let vaibhavUser;

const SAMPLE_WORKBOOK_PATH =
  'C:\\Users\\User\\.gemini\\antigravity\\brain\\76609355-9a82-468d-ba19-2af5f499c036\\scratch\\workbook.xlsx';

before(async () => {
  process.env.JWT_SECRET = 'test-jwt-secret-for-unit-tests';
  process.env.NODE_ENV = 'test';
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await getOrCreateSettings();

  yashUser = await User.create({
    name: 'Yash',
    username: 'yash',
    email: 'yash@test.local',
    password: 'YashTestPassword123',
    role: 'admin',
  });

  vaibhavUser = await User.create({
    name: 'Vaibhav',
    username: 'vaibhav',
    email: 'vaibhav@test.local',
    password: 'VaibhavTestPassword123',
    role: 'admin',
  });

  app = createApp();
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Porter & Delivery Earning Tracker - Full Integration Suite', () => {
  it('1. Rejects unauthenticated access and authenticates both Yash and Vaibhav', async () => {
    const unauth = await request(app).get('/api/transactions');
    assert.equal(unauth.status, 401);

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'yash', password: 'wrong' });
    assert.equal(badLogin.status, 401);

    const resYash = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'yash', password: 'YashTestPassword123' });
    assert.equal(resYash.status, 200);
    assert.equal(resYash.body.data.user.name, 'Yash');
    assert.equal(resYash.body.data.user.password, undefined);
    yashToken = resYash.body.data.token;

    const resVaibhav = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'vaibhav@test.local', password: 'VaibhavTestPassword123' });
    assert.equal(resVaibhav.status, 200);
    assert.equal(resVaibhav.body.data.user.name, 'Vaibhav');
    vaibhavToken = resVaibhav.body.data.token;
  });

  it('2. Supports CRUD across both Yash and Vaibhav with audit fields and dashboard recalculation', async () => {
    // Yash adds an Income transaction
    const addIncome = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({
        date: '2026-12-06T10:30',
        type: 'Income',
        appName: 'Porter',
        paymentMode: 'Cash Yash',
        amount: 150.75,
        notes: 'Morning trip',
      });
    assert.equal(addIncome.status, 201);
    assert.equal(addIncome.body.data.createdBy.name, 'Yash');
    assert.equal(addIncome.body.data.formattedDate, '06/12/26');
    const txId = addIncome.body.data._id;

    // Vaibhav sees Yash's transaction and adds a negative-balance Expense on Cash Vaibhav
    const addExpense = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${vaibhavToken}`)
      .send({
        date: '2026-12-06T11:00',
        type: 'Expense',
        appName: '',
        category: 'Petrol',
        paymentMode: 'Cash Vaibhav',
        amount: 200.25,
        notes: 'Fuel refill',
      });
    assert.equal(addExpense.status, 201);
    const expId = addExpense.body.data._id;

    // Vaibhav edits Yash's transaction
    const editRes = await request(app)
      .put(`/api/transactions/${txId}`)
      .set('Authorization', `Bearer ${vaibhavToken}`)
      .send({ amount: 250.75, notes: 'Morning trip corrected' });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.amount, 250.75);
    assert.equal(editRes.body.data.createdBy.name, 'Yash');
    assert.equal(editRes.body.data.updatedBy.name, 'Vaibhav');

    // Check dashboard summary & negative balance
    const summaryRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.body.data.totalIncome, 250.75);
    assert.equal(summaryRes.body.data.totalExpenses, 200.25);
    assert.equal(summaryRes.body.data.netProfit, 50.5);

    const walletRes = await request(app)
      .get('/api/dashboard/wallet-balances')
      .set('Authorization', `Bearer ${yashToken}`);
    const cashVaibhav = walletRes.body.data.find((w) => w.paymentMode === 'Cash Vaibhav');
    assert.equal(cashVaibhav.netBalance, -200.25);

    // Delete both test transactions
    const del1 = await request(app)
      .delete(`/api/transactions/${txId}`)
      .set('Authorization', `Bearer ${vaibhavToken}`);
    assert.equal(del1.status, 200);
    const del2 = await request(app)
      .delete(`/api/transactions/${expId}`)
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(del2.status, 200);

    // Verify soft-deleted records keep audit trail and are excluded from dashboard
    const deletedDoc = await Transaction.findById(txId);
    assert.ok(deletedDoc.deletedAt);
    assert.equal(String(deletedDoc.deletedBy), String(vaibhavUser._id));

    const emptySummary = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(emptySummary.body.data.totalIncome, 0);
    assert.equal(emptySummary.body.data.totalExpenses, 0);
  });

  it('3. Rejects invalid amounts and missing required fields', async () => {
    const zeroAmt = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({
        date: '2026-12-06T12:00',
        type: 'Income',
        appName: 'Porter',
        paymentMode: 'Cash Yash',
        amount: 0,
      });
    assert.equal(zeroAmt.status, 400);

    const negAmt = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({
        date: '2026-12-06T12:00',
        type: 'Expense',
        paymentMode: 'Cash Yash',
        amount: -50,
      });
    assert.equal(negAmt.status, 400);
  });

  it('4. Previews the real workbook, flags ambiguous dates & invalid rows, imports all 26 records, and matches exact Excel totals', async () => {
    assert.ok(fs.existsSync(SAMPLE_WORKBOOK_PATH), 'Downloaded workbook.xlsx must exist for test');

    const previewRes = await request(app)
      .post('/api/excel/preview')
      .set('Authorization', `Bearer ${yashToken}`)
      .attach('file', SAMPLE_WORKBOOK_PATH);

    assert.equal(previewRes.status, 200);
    const preview = previewRes.body.data;
    assert.equal(preview.headerRowNumber, 19);
    assert.equal(preview.summary.totalRows, 26);

    // Rows with 01/12/26, 03/12/26, 05/12/26, 12/11/26 must be flagged ambiguous (not guessed!)
    assert.ok(preview.summary.ambiguousCount >= 12);
    // Rows 44 ("petrol") and 45 ("rapido joining fees") must be flagged invalid
    assert.equal(preview.summary.invalidCount, 2);

    // Confirm ambiguous dates as DD/MM/YY and assign 29/11/26 to rows 44 & 45
    const confirmedRows = preview.rows.map((r) => {
      if (r.status === 'ambiguous') {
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

    const importRes = await request(app)
      .post('/api/excel/import')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({ rows: confirmedRows, skipDuplicates: true });

    assert.equal(importRes.status, 200);
    assert.equal(importRes.body.data.importedCount, 26);

    // Re-running preview on same file should detect duplicates
    const dupPreview = await request(app)
      .post('/api/excel/preview')
      .set('Authorization', `Bearer ${vaibhavToken}`)
      .attach('file', SAMPLE_WORKBOOK_PATH);
    assert.ok(dupPreview.body.data.summary.duplicateCount > 0);

    // Verify exact workbook totals!
    const [sumRes, appRes, walletRes] = await Promise.all([
      request(app).get('/api/dashboard/summary').set('Authorization', `Bearer ${vaibhavToken}`),
      request(app).get('/api/dashboard/app-performance').set('Authorization', `Bearer ${vaibhavToken}`),
      request(app).get('/api/dashboard/wallet-balances').set('Authorization', `Bearer ${vaibhavToken}`),
    ]);

    assert.equal(sumRes.body.data.totalIncome, 2174.5);
    assert.equal(sumRes.body.data.totalExpenses, 424);
    assert.equal(sumRes.body.data.netProfit, 1750.5);

    const porter = appRes.body.data.find((a) => a.appName === 'Porter');
    const rapido = appRes.body.data.find((a) => a.appName === 'Rapido');
    const shadowfax = appRes.body.data.find((a) => a.appName === 'Shadowfax');

    assert.deepEqual(
      { totalIncome: porter.totalIncome, tripCount: porter.tripCount, avgPerTrip: porter.avgPerTrip },
      { totalIncome: 478.5, tripCount: 7, avgPerTrip: 68.36 }
    );
    assert.deepEqual(
      { totalIncome: rapido.totalIncome, tripCount: rapido.tripCount, avgPerTrip: rapido.avgPerTrip },
      { totalIncome: 462, tripCount: 6, avgPerTrip: 77 }
    );
    assert.deepEqual(
      { totalIncome: shadowfax.totalIncome, tripCount: shadowfax.tripCount, avgPerTrip: shadowfax.avgPerTrip },
      { totalIncome: 1234, tripCount: 10, avgPerTrip: 123.4 }
    );

    const cashYash = walletRes.body.data.find((w) => w.paymentMode === 'Cash Yash');
    const upiYash = walletRes.body.data.find((w) => w.paymentMode === 'UPI Yash');
    const cashVaibhav = walletRes.body.data.find((w) => w.paymentMode === 'Cash Vaibhav');

    assert.deepEqual(
      { income: cashYash.income, expenses: cashYash.expenses, netBalance: cashYash.netBalance },
      { income: 940.5, expenses: 200, netBalance: 740.5 }
    );
    assert.deepEqual(
      { income: upiYash.income, expenses: upiYash.expenses, netBalance: upiYash.netBalance },
      { income: 1234, expenses: 224, netBalance: 1010 }
    );
    assert.deepEqual(
      { income: cashVaibhav.income, expenses: cashVaibhav.expenses, netBalance: cashVaibhav.netBalance },
      { income: 0, expenses: 0, netBalance: 0 }
    );
  });

  it('5. Supports combined filtering, sorting, pagination, and date-range queries in Asia/Kolkata', async () => {
    // Filter by Rapido + Income + sort amount desc
    const res1 = await request(app)
      .get('/api/transactions')
      .query({ appName: 'Rapido', type: 'Income', sortBy: 'amount', sortOrder: 'desc', page: 1, limit: 3 })
      .set('Authorization', `Bearer ${yashToken}`);

    assert.equal(res1.status, 200);
    assert.equal(res1.body.meta.total, 6);
    assert.equal(res1.body.meta.filteredIncome, 462);
    assert.equal(res1.body.meta.filteredExpenses, 0);
    assert.equal(res1.body.data.length, 3);
    assert.equal(res1.body.data[0].amount, 100);
    assert.equal(res1.body.data[1].amount, 91);

    // Custom date range: 01/12/26 to 05/12/26
    const resDec = await request(app)
      .get('/api/dashboard/summary')
      .query({ range: 'custom', startDate: '2026-12-01', endDate: '2026-12-05' })
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(resDec.status, 200);
    assert.equal(resDec.body.data.incomeCount, 11);
    assert.equal(resDec.body.data.expenseCount, 0);

    // IST boundary unit check
    const refNow = new Date('2026-12-06T19:00:00Z'); // 2026-12-07 00:30 IST
    const todayRange = resolveDateRange('today', null, null, refNow);
    assert.equal(formatDateDDMMYY(todayRange.start), '07/12/26');
  });

  it('6. Exports formatted Excel reports and preserves historical records on Settings update', async () => {
    const exportRes = await request(app)
      .get('/api/excel/export')
      .query({ scope: 'full-report' })
      .set('Authorization', `Bearer ${yashToken}`)
      .responseType('blob');

    assert.equal(exportRes.status, 200);
    const wb = XLSX.read(exportRes.body, { type: 'buffer' });
    assert.ok(wb.SheetNames.includes('Dashboard Summary'));
    assert.ok(wb.SheetNames.includes('App Performance'));
    assert.ok(wb.SheetNames.includes('Wallet & Partner Balances'));
    assert.ok(wb.SheetNames.includes('Transactions'));

    // Update Settings: add a new delivery app & deactivate Shadowfax
    const settingsRes = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${vaibhavToken}`)
      .send({
        deliveryApps: [
          { name: 'Porter', isActive: true },
          { name: 'Rapido', isActive: true },
          { name: 'Shadowfax', isActive: false },
          { name: 'Zepto', isActive: true },
        ],
      });
    assert.equal(settingsRes.status, 200);

    // Historical Shadowfax records must remain untouched and included in App Performance
    const appRes = await request(app)
      .get('/api/dashboard/app-performance')
      .set('Authorization', `Bearer ${yashToken}`);
    const shadowfax = appRes.body.data.find((a) => a.appName === 'Shadowfax');
    assert.equal(shadowfax.totalIncome, 1234);
    assert.equal(shadowfax.tripCount, 10);
  });

  it('7. Tracks Money Status (Bank, Fam, Cash, Spend, Pending, Received) and Shadowfax App Wallet weekly payout', async () => {
    const t1 = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({
        date: '2026-12-06T14:00',
        type: 'Income',
        appName: 'Shadowfax',
        paymentMode: 'Shadowfax App Wallet',
        moneyStatus: 'Pending',
        amount: 350,
        notes: 'Order 1',
      });
    assert.equal(t1.status, 201);

    const t2 = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${vaibhavToken}`)
      .send({
        date: '2026-12-06T15:00',
        type: 'Income',
        appName: 'Shadowfax',
        paymentMode: 'Shadowfax App Wallet',
        moneyStatus: 'Pending',
        amount: 150,
        notes: 'Order 2',
      });
    assert.equal(t2.status, 201);

    const spendTx = await request(app)
      .post('/api/transactions')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({
        date: '2026-12-06T16:00',
        type: 'Expense',
        category: 'Petrol',
        paymentMode: 'Cash Yash',
        moneyStatus: 'Spend',
        amount: 100,
      });
    assert.equal(spendTx.status, 201);

    // Check Pending vs Received vs Total before payout
    const sumBefore = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${yashToken}`);
    assert.deepEqual(sumBefore.body.data.shadowfaxWallet, {
      pending: 500,
      received: 0,
      total: 500,
      pendingCount: 2,
      receivedCount: 0,
    });

    // Mark Order 1 as Received (weekly payout settled)
    const markRes = await request(app)
      .put(`/api/transactions/${t1.body.data._id}`)
      .set('Authorization', `Bearer ${yashToken}`)
      .send({ moneyStatus: 'Received' });
    assert.equal(markRes.status, 200);
    assert.equal(markRes.body.data.moneyStatus, 'Received');

    const sumAfter = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${vaibhavToken}`);
    assert.deepEqual(sumAfter.body.data.shadowfaxWallet, {
      pending: 150,
      received: 350,
      total: 500,
      pendingCount: 1,
      receivedCount: 1,
    });

    // Filter by moneyStatus=Spend
    const spendList = await request(app)
      .get('/api/transactions')
      .query({ moneyStatus: 'Spend' })
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(spendList.body.meta.total, 1);
    assert.equal(spendList.body.data[0].moneyStatus, 'Spend');

    // Filter by Amount column (minAmount / maxAmount) and Remarks column (notes)
    const amtFiltered = await request(app)
      .get('/api/transactions')
      .query({ minAmount: 140, maxAmount: 160, notes: 'Order 2' })
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(amtFiltered.body.meta.total, 1);
    assert.equal(amtFiltered.body.data[0].amount, 150);

    // Verify numeric Excel serial date parsing works (regression check for XLSX.SSF)
    const serialCheck = inspectExcelDate(46362.5);
    assert.equal(serialCheck.status, 'valid');
    assert.ok(serialCheck.formatted.length > 0);

    // Verify MONGODB_URI normalization handles quotes/spaces/key prefix
    assert.equal(
      normalizeMongoUri('  "mongodb+srv://user:pass@cluster.mongodb.net/db"  '),
      'mongodb+srv://user:pass@cluster.mongodb.net/db'
    );
    assert.equal(
      normalizeMongoUri('MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/db'),
      'mongodb+srv://user:pass@cluster.mongodb.net/db'
    );
  });

  it('8. Allows updating username & password in Account Settings and logging in with username', async () => {
    // Reject duplicate username
    const dupRes = await request(app)
      .put('/api/auth/account')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({ username: 'vaibhav' });
    assert.equal(dupRes.status, 409);

    // Update username and password for Yash
    const updateRes = await request(app)
      .put('/api/auth/account')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({
        username: 'yash_driver',
        currentPassword: 'YashTestPassword123',
        newPassword: 'YashNewPassword456',
      });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.user.username, 'yash_driver');

    // Login using the new username & new password
    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'yash_driver', password: 'YashNewPassword456' });
    assert.equal(newLogin.status, 200);
    assert.equal(newLogin.body.data.user.username, 'yash_driver');
  });

  it('9. AI Chatbot returns helpful error when GEMINI_API_KEY is missing and queries live DB snapshot when configured', async () => {
    delete process.env.GEMINI_API_KEY;
    const missingKeyRes = await request(app)
      .post('/api/chat')
      .set('Authorization', `Bearer ${vaibhavToken}`)
      .send({ message: 'What is my net profit?' });
    assert.equal(missingKeyRes.status, 503);
    assert.match(missingKeyRes.body.message, /GEMINI_API_KEY/i);

    process.env.GEMINI_API_KEY = 'fake-test-key';
    let capturedBody = null;
    const mockFetch = async (_url, opts) => {
      capturedBody = JSON.parse(opts.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: 'Your total income is ₹2,674.50 and net profit is ₹2,150.50.' }],
              },
            },
          ],
        }),
      };
    };

    const result = await askGeminiWithContext({
      message: 'What is my net profit?',
      userName: 'Vaibhav',
      fetchImpl: mockFetch,
    });
    delete process.env.GEMINI_API_KEY;

    assert.match(result.reply, /2,674\.50/);
    const sysText = capturedBody.systemInstruction.parts[0].text;
    assert.ok(sysText.includes('Shadowfax App Wallet'));
    assert.ok(sysText.includes('"pending":150'));
    assert.ok(sysText.includes('"received":350'));
  });

  it('10. Records and returns Recent Activity & Last Updates for Yash and Vaibhav with field diffs', async () => {
    const actAll = await request(app)
      .get('/api/settings/activity')
      .set('Authorization', `Bearer ${yashToken}`);

    assert.equal(actAll.status, 200);
    assert.ok(actAll.body.data.activities.length > 0);
    assert.equal(actAll.body.data.lastUpdatesByUser.length, 2);

    const editLog = actAll.body.data.activities.find((a) => a.action === 'UPDATE_TRANSACTION');
    assert.ok(editLog);
    assert.ok(editLog.formattedDateTime.length > 0);
    assert.ok(Array.isArray(editLog.changes) && editLog.changes.length > 0);

    const actVaibhav = await request(app)
      .get('/api/settings/activity')
      .query({ actor: 'Vaibhav' })
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(actVaibhav.status, 200);
    assert.ok(actVaibhav.body.data.activities.every((a) => a.actorName === 'Vaibhav'));
  });

  it('11. Logs work hours, calculates totalHours & rsPerMin on dashboard, and supports edit/delete', async () => {
    const addWork = await request(app)
      .post('/api/work-logs')
      .set('Authorization', `Bearer ${vaibhavToken}`)
      .send({
        date: '2026-12-06',
        hours: 5,
        appName: 'Shadowfax',
        notes: 'Day shift',
      });
    assert.equal(addWork.status, 201);
    assert.equal(addWork.body.data.minutes, 300);
    const workId = addWork.body.data._id;

    // Dashboard summary should now include totalHours=5, totalMinutes=300, and rsPerMin = 2674.50 / 300 = 8.92
    const sumRes = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(sumRes.body.data.workSummary.totalHours, 5);
    assert.equal(sumRes.body.data.workSummary.totalMinutes, 300);
    assert.equal(sumRes.body.data.workSummary.rsPerMin, 8.92);

    // Edit to 10 hours (600 mins) -> rsPerMin = 2674.50 / 600 = 4.46
    const editWork = await request(app)
      .put(`/api/work-logs/${workId}`)
      .set('Authorization', `Bearer ${yashToken}`)
      .send({ hours: 10 });
    assert.equal(editWork.status, 200);
    assert.equal(editWork.body.data.minutes, 600);

    const sumAfterEdit = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(sumAfterEdit.body.data.workSummary.totalHours, 10);
    assert.equal(sumAfterEdit.body.data.workSummary.rsPerMin, 4.46);

    // Delete work log
    const delWork = await request(app)
      .delete(`/api/work-logs/${workId}`)
      .set('Authorization', `Bearer ${vaibhavToken}`);
    assert.equal(delWork.status, 200);

    const sumAfterDel = await request(app)
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${yashToken}`);
    assert.equal(sumAfterDel.body.data.workSummary.totalHours, 0);
    assert.equal(sumAfterDel.body.data.workSummary.rsPerMin, 0);
  });

  it('12. Returns Day-Wise and Weekday (Mon-Sun) analytics with daily averages and best day', async () => {
    const workEntry = await request(app)
      .post('/api/work-logs')
      .set('Authorization', `Bearer ${yashToken}`)
      .send({
        date: '2026-12-05',
        hours: 4,
        notes: 'Saturday shift',
      });
    assert.equal(workEntry.status, 201);
    assert.equal(workEntry.body.data.dayName, 'Saturday');

    const dayRes = await request(app)
      .get('/api/dashboard/day-analytics')
      .set('Authorization', `Bearer ${yashToken}`);

    assert.equal(dayRes.status, 200);
    const { overview, dailyLogs, weekdaySummary } = dayRes.body.data;
    assert.ok(overview.activeDays > 0);
    assert.ok(overview.avgIncomePerDay > 0);
    assert.equal(overview.avgHoursPerDay, 4);
    assert.ok(overview.bestDay);
    assert.equal(weekdaySummary.length, 7);

    const dec5 = dailyLogs.find((d) => d.formattedDate === '05/12/26');
    assert.ok(dec5);
    assert.equal(dec5.dayName, 'Saturday');
    assert.equal(dec5.hours, 4);
    assert.ok(dec5.rsPerMin > 0);
  });
});
