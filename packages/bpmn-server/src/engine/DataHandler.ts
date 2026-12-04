const SCOPE_TYPES = new Set(['bpmn:SubProcess', 'bpmn:AdHocSubProcess', 'bpmn:Transaction']);
const scopeIds = new WeakMap<object, string[]>();

class DataHandler
{
    /** A model's sub-processes' ids: names that read the scope chain when the data has none (their data is their parent's). */
    static scopeNames(definition): string[] {
        if (!definition?.nodes || typeof definition.nodes.values !== 'function') return [];
        let ids = scopeIds.get(definition);
        if (!ids) {
            ids = [...definition.nodes.values()].filter((n: any) => SCOPE_TYPES.has(n?.type)).map((n: any) => n.id);
            scopeIds.set(definition, ids);
        }
        return ids;
    }
// Data Handling 
    /*
     * renamed from applyInput to appendData
     */
    static appendData(instanceData,inputData,item, dataPath = null,assignment=null) {
        let asArray = false;

        if (Array.isArray(inputData))
            asArray = true;

        if (dataPath && dataPath.endsWith('[]')) {
            asArray = true;
        }

        let target = DataHandler.getAndCreateData(instanceData,dataPath, asArray);

                if (!target) {
            item.token.error("*** Error *** target is not defined");
            return;
        }

        if (inputData) {
            if (asArray) {
                target.push(inputData);
            }
            else {
                Object.keys(inputData).forEach(key => {
                    const val = inputData[key];
                    if (key.startsWith('vars.')) {
                        delete inputData[key];
                        if (item)
                            item.vars[key.substring(5)] = val;
                    }
                    else
                        target[key] = val;
                });
            }
        }
    }

    static getData(instanceData,dataPath) {
        let target = instanceData;

        if (dataPath) {
            dataPath.split('.').forEach(de => {
                // strip off []
                de=de.replace('[]', '');
                if (de != '')
                    target = target[de];
            });
        }
        return target;
    }
    static getAndCreateData(instanceData,dataPath, asArray = false) {

        let target = instanceData;

        if (dataPath) {
            dataPath.split('.').forEach(de => {
                if (de != '') {
                    de = de.replace('[]', '');
                    if (!target[de]) {
                        if (asArray) 
                                target[de] = [];
                        else 
                                target[de] = {};
                    }
                    target = target[de];

                }
            });
        }
        return target;
    }

    /**
     * The scopes a data path reads through, nearest first: its own, its parent's, up to the process's (the data
     * itself). 'Loop_1.2' reads 'Loop_1.2', 'Loop_1', ''. A scope not made yet is left out.
     */
    static scopesOf(instanceData, dataPath: string | null | undefined): Record<string, any>[] {
        const parts = (dataPath ?? '').split('.').map(p => p.replace('[]', '')).filter(p => p !== '');
        const scopes = [];
        for (let n = parts.length; n >= 0; n--) {
            const scope = DataHandler.getData(instanceData, parts.slice(0, n).join('.'));
            if (scope && typeof scope === 'object') scopes.push(scope);
        }
        return scopes;
    }

    /**
     * The scope chain (docs/design/roadmap-3.8.md, "To fix"): the names a scope reads, its own and, for a name it does
     * not have, its parent's, up to the process's; the nearer wins. A plain object, for expressions and decisions:
     * nothing in it is stored. `scopeNames`: names that are a scope no longer stored (a sub-process's id: since 3.8
     * its data is its parent's), each reading the chain itself, when the data has nothing of that name.
     */
    static visible(instanceData, dataPath: string | null | undefined, scopeNames: Iterable<string> = []): Record<string, any> {
        const scopes = DataHandler.scopesOf(instanceData, dataPath);
        const names: Record<string, any> = {};
        for (let i = scopes.length - 1; i >= 0; i--) Object.assign(names, scopes[i]);
        const chain = { ...names };
        for (const name of scopeNames) if (!(name in names)) names[name] = chain;
        return names;
    }

    /**
     * The same chain for a script's `data`: a name read is its scope's, else its parent's, up to the process's; a name
     * written, deleted or listed is the scope's own. Only `data`: `item.data` is the scope as stored.
     */
    static chained(instanceData, dataPath: string | null | undefined, scopeNames: Iterable<string> = []): any {
        const scopes = DataHandler.scopesOf(instanceData, dataPath);
        const own = scopes[0];
        if (!own || scopes.length < 2 && !Array.from(scopeNames).length) return own;
        const aliases = new Set(scopeNames);
        const proxy = new Proxy(own, {
            get(target, prop, receiver) {
                if (typeof prop === 'symbol' || prop in target) return Reflect.get(target, prop, receiver);
                for (const scope of scopes) if (prop in scope) return scope[prop];
                return aliases.has(prop) ? proxy : undefined;
            },
            has(target, prop) {
                return prop in target || scopes.some(scope => prop in scope) || aliases.has(prop as string);
            },
        });
        return proxy;
    }
}

export { DataHandler }