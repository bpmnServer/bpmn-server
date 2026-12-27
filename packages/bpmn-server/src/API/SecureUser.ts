import { QueryTranslator } from "../datastore/QueryTranslator.js";
import type { ISecureUser, IUserInfo } from '../interfaces/User.js';
import type { IQueryFilter } from '../engine/AddOns.js';

enum USER_ROLE {
    SYSTEM = 'SYSTEM',  // SYSTEM ADMIN
    ADMIN = 'ADMIN',    // TENANT ADMIN
    DESIGNER = 'DESIGNER'
}
/** 
 *  
 *  Security Rules:
 *  Security Rules are by-passed if
 *      a.  User is and Admin or System
 *      b.  .env REQUIRE_AUTHENTICATION === 'false' || process.env.ENFORCE_SECURITY
 *  
 *  User can View/Assign Item if (qualifyItems):
 *  1.  Item has no restrictions (no assignee, no candidateUsers, no candidateGroups)
 *  2.  User is its assignee
 *  3.  User is named in its candidateUsers
 *  4.  User has a group in its candidateGroups
 *
 *  User can Complete Item (canInvoke, called by api.engine.invoke): its assignee, or an administrator; an item
 *  with no assignee, anyone who can view it. Otherwise NotAssigneeError (NOT_ASSIGNEE). Security policies (bpmn-web's
 *  Policies add-on) decide further, on the API's pre-action event.
 *
 *  Scenarios:
 *  1.  User is Assignee
 *      Can Invoke/Complete Task
 *      Can Assign to another User
 *  2.  User is not Assignee but Can View (see rules above)
 *      Can Assign Task to either another user or self (Take Task)
 *      Then User can Invoke Task
 *  We may need to utilize Optimistic Lock pattern here, keep track of version # of the Instance and on update
 *  Warn the User that instance information has changed since last seen
 *  
 * */
/** Whether the environment turns the security rules off (REQUIRE_AUTHENTICATION=false or ENFORCE_SECURITY=false), read when a user is made. */
function securityDisabledByEnvironment(): boolean {
    return typeof process !== 'undefined' && (process.env.REQUIRE_AUTHENTICATION === 'false' || process.env.ENFORCE_SECURITY === 'false');
}

class SecureUser implements ISecureUser {
    userName;
    userGroups;
    tenantId?;
    modelsOwner?;
    /** Whether the security rules are off for this user: decided when it is made, never changed after, never shared with another user. */
    readonly #bypass: boolean;
    private static warned = false;

    /**
     * @param options.enforceSecurity  true or false decides it for this user; absent, the environment does
     *                                 (as before, but for this user only: the upstream set it once for the
     *                                 whole process, and never back)
     */
    constructor(params: IUserInfo, options: { enforceSecurity?: boolean } = {}) {
        Object.assign(this, params);
        this.#bypass = options.enforceSecurity === undefined ? securityDisabledByEnvironment() : !options.enforceSecurity;
        if (this.#bypass && !SecureUser.warned) {
            SecureUser.warned = true;
            console.log('****Security is disabled as requested in .env****');
        }
    }
    /** Whether this user's security rules are off. */
    get securityBypassed(): boolean { return this.#bypass; }
    static SystemUser() {
        return new SecureUser({ userName: 'system', userGroups: [USER_ROLE.SYSTEM], tenantId: null, modelsOwner: null });
    }
    /**
     * The permissions the application's contract gives each of its roles (app-contract.json, rolePermissionsOf): set
     * once when the server starts, so a role an application said may administer or design is one here too. It only
     * ever grants: the groups below are matched as they always were, so no user loses what they had.
     */
    static granted: Map<string, readonly string[]> = new Map();
    /**
     * Whether this user holds `permission`, and whether anything said so at all. A role the contract mentions decides
     * for itself — ticked, it holds the permission; mentioned without it, it does not, even where the role's name is
     * one this server would otherwise match on. A role the contract does not mention leaves the default alone.
     */
    #decided(permission: string): boolean | undefined {
        let said: boolean | undefined;
        for (const group of this.userGroups ?? []) {
            const given = SecureUser.granted.get(group);
            if (!given) continue;                        // nothing said about this group
            if (given.includes(permission)) return true; // one group holding it is enough
            said = false;                                // mentioned, and not given it
        }
        return said;
    }
    isAdmin(): boolean {
        if (this.#bypass)
            return true;
        const decided = this.#decided('administrator');
        if (decided !== undefined) return decided;
        return (this.userGroups.includes(USER_ROLE.ADMIN) || this.userGroups.includes(USER_ROLE.SYSTEM));
    }
    /** Whether this user may design models: the DESIGNER group, an administrator, or a role the contract allows it. */
    isDesigner(): boolean {
        if (this.#bypass) return true;
        if (this.isAdmin()) return true;
        const decided = this.#decided('designer');
        if (decided !== undefined) return decided;
        return this.userGroups.includes(USER_ROLE.DESIGNER);
    }
    isSystem(): boolean {
        if (this.#bypass)
            return true;
        return (this.userGroups.includes(USER_ROLE.SYSTEM));
    }
    inGroup(userGroup) :boolean {
        if (this.#bypass)
            return true;
        return (this.userGroups.includes(userGroup))
    }
    /**
     * The query narrowed to what this user may see: their tenant's, and, unless an administrator, what the add-ons'
     * filters let them (`filters`: the server's, registrationsOf(server).queryFilters; the Assignment add-on's, the
     * tasks offered to them). Without `filters` (a caller from before add-ons), the tasks offered to them, as before.
     */
    qualifyInstances(query, filters?: IQueryFilter[]) {
        if (this.#bypass)
            return query;
        if (this.tenantId)
            query['tenantId'] = this.tenantId;
        if (!this.isAdmin() && filters)
            return filters.reduce((q, f) => f.filter('instances', this, q) ?? q, query);
        if (!this.isAdmin()) {

            const grpQuery = [];
/* old
            grpQuery.push({ 'items.assignee': null, 'items.candidateUsers': null, 'items.candidateGroups': null });

            grpQuery.push({ 'items.assignee': this.userName });
            grpQuery.push({ 'items.candidateUsers': this.userName, 'items.assignee': null });

            this.userGroups.forEach(grp => {
                grpQuery.push({ 'items.candidateGroups': grp, 'items.assignee': null });
                });

            query['$or'] = grpQuery;
*/
            grpQuery.push({ 'items.assignee': null, 'items.candidateUsers': null, 'items.candidateGroups': null });

            grpQuery.push({ 'items.assignee': this.userName });
            grpQuery.push({ 'items.candidateUsers': this.userName});

            this.userGroups.forEach(grp => {
                grpQuery.push({ 'items.candidateGroups': grp});
            });

            query['$or'] = grpQuery;
        }

        return query;
    }
    /**
     * alters the query adding conditions based on security rules
     * @param query
     * @returns query
     */
    qualifyItems(query, filters?: IQueryFilter[]) {
        if (this.#bypass)
            return query;
        if (filters && !this.isAdmin()) {
            if (this.tenantId) query['tenantId'] = this.tenantId;
            return filters.reduce((q, f) => f.filter('items', this, q) ?? q, query);
        }
        return this.qualifyInstances(query);

    }
    /**
     * alters the query adding conditions based on security rules
     * @param query
     * @returns query
     */

    qualifyStartEvents(query, filters?: IQueryFilter[]) {
        if (!this.isAdmin() && filters)
            return filters.reduce((q, f) => f.filter('startEvents', this, q) ?? q, query);
        if (!this.isAdmin()) {
            const grpQuery = [];
            grpQuery.push({ "events.candidateUsers": null, "events.candidateGroups": null ,"events.lane": null });

            grpQuery.push({ 'events.candidateUsers': this.userName });

            this.userGroups.forEach(grp => {
                grpQuery.push({ 'events.candidateGroups': grp });
                grpQuery.push({ 'events.lane': grp });
            });
            query['$or'] = grpQuery;
        }

        return query;

    }
    /**
     * alters the query adding conditions based on security rules
     * @param query
     * @returns query
     */
    qualifyDeleteInstances(query, filters?: IQueryFilter[]) {
        if (this.isAdmin())
            return this.qualifyInstances(query, filters);
        else
            return false;
    }
    /**
     * alters the query adding conditions based on security rules
     * @param query
     * @returns query
     */
    qualifyModels(query) {
        if (this.#bypass)
            return query;
        if (this.modelsOwner)
            query['owner'] = this.modelsOwner;

        return query;
    }
    /**
     */
    canModifyModel(name) {
        if (this.isAdmin())
            return true;
        else
            return false;
    }
    /**
     */
    canDeleteModel(name) {
        if (this.isAdmin())
            return true;
        else
            return false;
    }
    /**
     * alters the query adding conditions based on security rules
     * @param query
     * @returns query
     */
    async qualifyViewItems(query) {

    }
    /**
     * Whether this user may complete the item (BPMNAPI.invoke asks it of each waiting item): an administrator may; an item
     * given to someone (its assignee) only they may; one given to no one, anyone who may see it (the query is narrowed
     * to those first: its candidates). Security not enforced: anyone (isAdmin).
     */
    canInvoke(item) : boolean {
        if (this.isAdmin())
            return true;
        if (item?.assignee === undefined || item?.assignee === null || item?.assignee === '')
            return true;
        return item.assignee == this.userName;
    }
    canAssign(item) : boolean {

        if (this.isAdmin())
            return true;
        else if (item.assignee == this.userName)
            return true;
        else
            {
            let query={};
            const grpQuery = [];

            grpQuery.push({ 'items.assignee': null, 'items.candidateUsers': null, 'items.candidateGroups': null });

            grpQuery.push({ 'items.candidateUsers': this.userName});

            this.userGroups.forEach(grp => {
                grpQuery.push({ 'items.candidateGroups': grp});
            });

            query['$or'] = grpQuery;


            let trans=new QueryTranslator('items');
            let dbQry=trans.translateCriteria(query);
            return trans.filterItem(item,dbQry);
            }
    }
    async canStart(name, startNodeId, user) { }
}
const SystemUser = new SecureUser({ userName: 'system', userGroups: [USER_ROLE.SYSTEM], tenantId: null, modelsOwner: null });

export {SecureUser,USER_ROLE , IUserInfo, SystemUser }

/** A task given to someone else is completed only by them, or an administrator (SecureUser.canInvoke). */
export class NotAssigneeError extends Error {
    readonly code = 'NOT_ASSIGNEE';
    readonly status = 403;
    constructor(readonly itemId: string, readonly assignee: string) {
        super(`The task ${itemId} is assigned to ${assignee}: only they, or an administrator, may complete it`);
        this.name = 'NotAssigneeError';
    }
}
