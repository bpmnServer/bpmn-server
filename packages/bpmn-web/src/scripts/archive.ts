import { exec } from 'child_process';

import { SystemUser, USER_ROLE } from "bpmn-server";
import { webConfiguration } from '../start.js';
const configuration = webConfiguration();
import { BPMNServer,BPMNAPI, Logger, Definition ,SecureUser } from "bpmn-server";
const logger = new Logger({ toConsole: false});
const server = new BPMNServer(configuration, logger, { cron: false });
const api = new BPMNAPI(server);
let user = new SecureUser({userName:'user1',userGroups:[USER_ROLE.ADMIN]});

/*
 * node dist/scripts/archive <daysToArchive> <daysToCleanArchive>
 *   moves the instances that ended more than daysToArchive days ago to the archive collection, then erases from the
 *   archive those that ended more than daysToCleanArchive days ago.
 */
const days = parseInt(process.argv[2]);
const cleanDays = parseInt(process.argv[3]);
if (!(days >= 0) || !(cleanDays >= 0)) {
    console.log("Requires 2 parameters: 1) daysToArchive 2) daysToCleanArchive, e.g. node dist/scripts/archive 30 120");
    process.exit(1);
}
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

async function run() {
    const archiveBefore = daysAgo(days);
    const cleanBefore = daysAgo(cleanDays);
    const ds: any = server.dataStore;
    console.log('archiving the instances that ended before', archiveBefore);
    await ds.archive({ endedAt: { $lte: archiveBefore } });
    console.log('erasing from the archive the instances that ended before', cleanBefore);
    const removed = await ds.db.remove(ds.dbConfiguration.db, ds.dbConfiguration.Archive_collection, { endedAt: { $lte: cleanBefore } });
    console.log('erased', removed?.deletedCount ?? 0);
}
run().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
