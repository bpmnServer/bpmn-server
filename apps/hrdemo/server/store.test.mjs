// HR's data in the database (server/store.js): the seeds written the first time, then read back at each start; a change the
// HR API makes, saved. Needs a MongoDB (HR_STORE_TEST_URL, default mongodb://localhost:27017/hrdemo-store-test): without
// one, skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { MongoClient } from 'mongodb';
import { loadHrData, persistHrChanges } from './store.js';
import { projects } from './data.js';

const URL = process.env.HR_STORE_TEST_URL ?? 'mongodb://localhost:27017/hrdemo-store-test';
let client = null;
try { client = await new MongoClient(URL, { serverSelectionTimeoutMS: 1500 }).connect(); } catch { client = null; }

test('the tables: seeded the first time, read back at the next start, a change saved', { skip: !client && 'no MongoDB' }, async () => {
  await client.db().collection('hr_data').deleteMany({});
  assert.equal(await loadHrData(URL), 'database');
  const seeded = await client.db().collection('hr_data').findOne({ _id: 'projects' });
  assert.equal(seeded.rows.length, projects.length, 'the seeds written');

  // a change through the HR API, saved
  const app = express();
  persistHrChanges(app);
  app.post('/api/hr/projects', (req, res) => { projects.push({ projectId: 'PRJ-T', name: 'Kept' }); res.status(201).json({}); });
  const server = app.listen(0);
  await fetch(`http://127.0.0.1:${server.address().port}/api/hr/projects`, { method: 'POST' });
  await new Promise(r => setTimeout(r, 600));
  server.close();
  const saved = await client.db().collection('hr_data').findOne({ _id: 'projects' });
  assert.ok(saved.rows.some(p => p.projectId === 'PRJ-T'), 'saved');

  // the next start reads it back (what is in memory replaced by the database's)
  projects.splice(projects.findIndex(p => p.projectId === 'PRJ-T'), 1);
  await loadHrData(URL);
  assert.ok(projects.some(p => p.projectId === 'PRJ-T'), 'read back');
  projects.splice(projects.findIndex(p => p.projectId === 'PRJ-T'), 1);
  await client.db().dropDatabase();
});

test.after(async () => { await client?.close(); setTimeout(() => process.exit(0), 100).unref(); });
