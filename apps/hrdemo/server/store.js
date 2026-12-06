// HR's data in the database, beside the cases that refer to it: employees, projects, assignments, reviews, the projects'
// breakdowns (server/data.js, server/projectWork.js). Loaded when the server starts (the seeds, the first time), saved after
// each change the HR API makes (a person on a page, or a workflow through the HR connector). It was in memory, reset at each
// start, while the cases that named it were kept. The database: MONGO_DB_URL's (collection hr_data, a document per table);
// with none (MongoDB not used), in memory as before.
import { MongoClient } from 'mongodb';
import { departments, employees, clients, projects, assignments, reviews } from './data.js';
import { parts, teams, responsibilities } from './projectWork.js';

const TABLES = { departments, employees, clients, projects, assignments, reviews, parts, teams, responsibilities };
let collection = null, timer = null, saving = Promise.resolve();

/** Loads HR's tables from the database (the seeds in the code, written there, the first time). Answers where they are. */
export async function loadHrData(url = process.env.MONGO_DB_URL) {
    if (!/^mongodb(\+srv)?:\/\//.test(String(url ?? ''))) return 'memory';
    const client = new MongoClient(url);
    await client.connect();
    collection = client.db().collection('hr_data');
    for (const [name, rows] of Object.entries(TABLES)) {
        const doc = await collection.findOne({ _id: name });
        if (doc && Array.isArray(doc.rows)) rows.splice(0, rows.length, ...doc.rows);
        else await collection.replaceOne({ _id: name }, { rows }, { upsert: true });
    }
    return 'database';
}

/** Saves the tables soon (changes close together, once). */
export function saveHrDataSoon() {
    if (!collection) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
        saving = saving.then(() => Promise.all(Object.entries(TABLES).map(([name, rows]) =>
            collection.replaceOne({ _id: name }, { rows }, { upsert: true })))).catch(error => console.error('HR data not saved:', error.message));
    }, 200);
}

/** Every change the HR API makes that succeeds (POST, PUT, PATCH, DELETE under /api/hr) is saved. Mount before its routes. */
export function persistHrChanges(app) {
    app.use('/api/hr', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS')
            res.on('finish', () => { if (res.statusCode < 400) saveHrDataSoon(); });
        next();
    });
}
