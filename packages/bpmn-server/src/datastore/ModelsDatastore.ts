import { createRequire } from 'module';
const require = createRequire(import.meta.url);

import { Definition } from '../elements/Definition.js';
import type { IBPMNServer } from '../interfaces/server.js';
import { ModelsDatastoreDB, draftModel } from "./ModelsDatastoreDB.js";
import { ModelHistory, type IModelVersion } from "./ModelHistory.js";

import type { IModelsDatastore } from '../interfaces/datastore.js';


/** A model's files in the models folder: the model, its diagram, and its tests (the Test tab's, the engine's, and the JSON before them). */
const MODEL_FILES = ['bpmn', 'svg', 'feature', 'engine.feature', 'tests.json'];

/** A .feature with the model called by its new name: its Feature line, and each `process:` naming it. */
function renamedInFeature(text: string, name: string, newName: string): string {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ref = /\s/.test(newName) ? `"${newName}"` : newName;
    return text
        .replace(new RegExp(`^(\\s*Feature:\\s*)${escaped}\\s*$`, 'm'), `$1${newName}`)
        .replace(new RegExp(`process:(?:"${escaped}"|${escaped}(?=\\s|$))`, 'gm'), `process:${ref}`);
}

class ModelsDatastore extends ModelsDatastoreDB implements IModelsDatastore {

    constructor(server: IBPMNServer) {
        super(server);
        
    }
    get definitionsPath() { return this.server.configuration.definitionsPath; }


    async import(data,owner=null) {
        return await super.import(data);

    }

    async getList(query=null): Promise<string[]> {

        let files = [];
        const fs = require('fs');
        fs.readdirSync(this.definitionsPath).forEach(file => {
            const path = require('path')
            if (path.extname(file) == '.bpmn') {
                let name = path.basename(file);
                name = name.substring(0, name.length - 5);;
                files.push({name,saved:null});
            }
        });
  
        return files;
    }
       /* moved to superclass
    async loadFromInstance(instance,owner=null): Promise<Definition> {
        if (instance.source) {
            return this.loadDefinition(instance.name, instance.source);
        }
        else {
            return this.load(instance.name,owner);
        }
    }
    async load(name,owner=null) : Promise<Definition> {

        const source = await this.getSource(name);
        return this.loadDefinition(name, source);
    }
 
    private async loadDefinition(name, source): Promise<Definition> {
        
        const definition = new Definition(name, source, this.server);
        await definition.load();
        return definition;
    }
    */
    private getPath(name, type,owner=null) {

        return this.definitionsPath + name + '.' + type;
    }

    /** A model file's text; null only when it does not exist (an unreadable file throws). */
    private async getFile(name, type,owner=null) {
        const fs = require('fs');
        try {
            return await fs.promises.readFile(this.getPath(name,type), 'utf8');
        }
        catch (error) {
            if (error.code === 'ENOENT') return null;
            throw error;
        }

    }
    /** Writes a model file whole or not at all: to a temporary file beside it, then renamed over it. */
    private async saveFile(name, type , data,owner=null) {
        let fullpath = this.getPath(name, type);
        const fs = require('fs');
        const temporary = fullpath + '.' + process.pid + '.tmp';
        await fs.promises.writeFile(temporary, data);
        await fs.promises.rename(temporary, fullpath);

    }
    async getSource(name,owner=null): Promise<string> {
        // a model given for this run (a test of a model not saved), before the saved one
        const draft = draftModel(name);
        if (draft !== undefined) return draft;
        const source = await this.getFile(name, 'bpmn');
        if (source == null) throw new Error(`No process definition named ${name} in ${this.definitionsPath}`);
        return source;

    }
    /** The model's diagram, or null when it has none (the SVG is optional). */
    async getSVG(name,owner=null): Promise<string> {
        // a model given for this run has no picture of its own: not the saved one's
        if (draftModel(name) !== undefined) return null;
        return this.getFile(name, 'svg');
    }

    /** Every save of a model, kept beside it (`.history/<name>/`), in the models folder. */
    get modelHistory() { return new ModelHistory(this.definitionsPath); }

    /** The model's file and its time before a save: kept first when the model has no history yet. */
    protected async before(file: string): Promise<{ source: string; savedAt: Date } | undefined> {
        const fs = require('fs');
        try {
            return { source: await fs.promises.readFile(file, 'utf8'), savedAt: (await fs.promises.stat(file)).mtime };
        }
        catch (error) {
            if (error.code === 'ENOENT') return undefined;
            throw error;
        }
    }

    /** Is a version kept for each save (`modelHistory`, default true)? */
    get keepsHistory() { return this.server.configuration.modelHistory !== false; }

    /** Keeps a save in the model's history; a history that can not be written does not fail the save. */
    protected async keepVersion(history: ModelHistory, name, bpmn, savedBy, before) {
        if (!this.keepsHistory)
            return;
        try {
            await history.keep(name, bpmn, savedBy, before);
        }
        catch (error) {
            this.logger.error(`the history of '${name}' was not kept: ${error.message}`);
        }
    }

    // ---- model access: the models' files, no database (docs/design/engine-isolation.md). The engine keeps its index of
    // ---- them (the database's records: start events, timers, messages): indexModel, unindexModel, renameIndex.

    /** The model's files written, after it is checked (it must load): no database. `savedBy` kept with the version. */
    async saveFiles(name, bpmn, svg?, savedBy?: string): Promise<boolean> {
        await new Definition(name, bpmn, this.server).load();
        const before = await this.before(this.getPath(name, 'bpmn'));
        await this.saveFile(name, 'bpmn', bpmn);
        if (svg)
            await this.saveFile(name, 'svg', svg);
        await this.keepVersion(this.modelHistory, name, bpmn, savedBy, before);
        return true;
    }

    /** The model's files gone, its tests and history too: no database. */
    async deleteFiles(name): Promise<void> {
        const fs = require('fs');
        for (const extension of MODEL_FILES) {
            try { await fs.promises.unlink(this.definitionsPath + name + '.' + extension); }
            catch (error) { if (error.code !== 'ENOENT') throw error; }
        }
        await this.modelHistory.purge(name);
    }

    /** The model's files renamed, its tests calling it by its new name, its history moved: no database. */
    async renameFiles(name, newName): Promise<boolean> {
        const fs = require('fs');
        for (const extension of MODEL_FILES) {
            const from = this.definitionsPath + name + '.' + extension, to = this.definitionsPath + newName + '.' + extension;
            try { await fs.promises.rename(from, to); }
            catch (error) { if (error.code !== 'ENOENT') throw error; continue; }
            if (extension.endsWith('feature'))
                await fs.promises.writeFile(to, renamedInFeature(await fs.promises.readFile(to, 'utf8'), name, newName));
        }
        await this.modelHistory.rename(name, newName);
        return true;
    }

    /** The engine's index of a model, from its file as it is now. */
    async indexModel(name): Promise<void> {
        await this.rebuildModel(name);
    }
    /** A model gone from the engine's index. */
    async unindexModel(name): Promise<void> {
        await super.deleteModel(name);
    }
    /** A model renamed in the engine's index. */
    async renameIndex(name, newName): Promise<void> {
        await super.renameModel(name, newName);
    }

    /** Saves the model; `savedBy` (a user name) is kept with the version in its history. */
    async save(name, bpmn, svg?,owner=null, savedBy?: string): Promise<boolean> {

        const before = await this.before(this.getPath(name, 'bpmn'));
        // The database's record first: it parses the model, so a model that does not load leaves the files as they were.
        await super.save(name, bpmn, svg);
        await this.saveFile(name, 'bpmn', bpmn);
        if (svg)
            await this.saveFile(name, 'svg', svg);
        await this.keepVersion(this.modelHistory, name, bpmn, savedBy, before);

        return true;

    }

    /** The model's saved versions, newest first. */
    async history(name: string): Promise<IModelVersion[]> {
        return this.modelHistory.list(name);
    }
    /** A saved version of the model, or null. */
    async historySource(name: string, version: number): Promise<string | null> {
        return this.modelHistory.source(name, version);
    }
    /** Removes one saved version of the model; false when there is none. */
    async deleteVersion(name: string, version: number): Promise<boolean> {
        return this.modelHistory.remove(name, version);
    }
    /** Removes the model's history; returns how many versions it had. */
    async purgeHistory(name: string): Promise<number> {
        return this.modelHistory.purge(name);
    }

    async deleteModel(name: any,owner=null): Promise<void> {
        const fs = require('fs');
        await super.deleteModel(name);
        for (const extension of MODEL_FILES) {
            try { await fs.promises.unlink(this.definitionsPath + name + '.' + extension); }
            catch (error) { if (error.code !== 'ENOENT') throw error; }
        }
        await this.modelHistory.purge(name);
    }
    /** The model's files go with it, its tests too; in its tests, the model is then called by its new name. */
    async renameModel(name: any, newName: any,owner=null): Promise<boolean> {
        const fs = require('fs');
        await super.renameModel(name, newName);
        for (const extension of MODEL_FILES) {
            const from = this.definitionsPath + name + '.' + extension, to = this.definitionsPath + newName + '.' + extension;
            try { await fs.promises.rename(from, to); }
            catch (error) { if (error.code !== 'ENOENT') throw error; continue; }
            if (extension.endsWith('feature'))
                await fs.promises.writeFile(to, renamedInFeature(await fs.promises.readFile(to, 'utf8'), name, newName));
        }
        await this.modelHistory.rename(name, newName);
        return true;
    }
    /**
     * 
     * reconstruct the models database from files
     * 
     * use when modifying the files manually or importing new environment
     * 
     * */
    async rebuild(model=null) {

        try {
        if (model)
            return this.rebuildModel(model);
        let filesList = await this.getList();
        const models = new Map();

        filesList.forEach(f => {
            const path=this.definitionsPath + f['name'] + '.bpmn';
            const fs = require('fs');
            var stats = fs.statSync(path);
            var mtime = stats.mtime;
            models.set(f['name'], mtime);
        });
        const dbList = await super.get();
        for (const model of dbList) {
            const name = model['name'];
            const saved = new Date(model['saved']);
            const entry = models.get(name);
            if (entry) {
                if (saved.getTime() > entry.getTime()) {
                    models.delete(name);
                }
            }
            else {
                await super.deleteModel(name);
            }
        }
        let i;

        for (const entry of models.entries()) {
            const name = entry[0];
            await this.rebuildModel(name);
        }
        }
        catch(exc)
        {
            this.logger.log('rebuild error');
            throw exc;
        }
    }
    protected async rebuildModel(name) {
        this.logger.log("rebuilding " + name);
        let source = await this.getSource(name);
        const svg = await this.getSVG(name);
        await super.save(name, source, svg);

    }

}

export {ModelsDatastore  }