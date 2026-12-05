// The Collaboration component: sharing, bookmarks, following, comments and attachments, outside the engine.
// It never reads or changes a task or an instance: it keeps relationships against an entity reference { type, id },
// so the same code serves tasks and instances now, activities and targets later. Who may act on the entity is not
// its business: sharing lets a person see and discuss, never complete (the page asks the task's own rules for that).
//
// In OWF it would be a store with an API; here it is the JSON's `collaboration`, kept in memory.

export const sameEntity = (a, b) => a.type === b.type && a.id === b.id;

export class Collaboration {
  /** store: { relations, comments, attachments }; directory: { people: [{ id, name, groups }], groups: [name] } */
  constructor(store, directory, clock = () => new Date().toISOString()) {
    this.store = store;
    this.directory = directory;
    this.clock = clock;
  }

  // ---- who: a person's id, "group:<name>", or "team:<id>" (the directory's teams) ----

  nameOf(who) {
    if (who?.startsWith('group:')) return who.slice(6);
    if (who?.startsWith('team:')) return (this.directory.teams ?? []).find(t => t.id === who.slice(5))?.name ?? who.slice(5);
    return this.directory.people.find(p => p.id === who)?.name ?? who;
  }
  /** Whether this person is `who`, or in the group `who` names. */
  covers(who, person) {
    if (who?.startsWith('group:')) return (person.groups ?? person.userGroups ?? []).includes(who.slice(6));
    if (who?.startsWith('team:')) return (person.teams ?? []).includes(who.slice(5));
    return who === (person.id ?? person.userName);
  }

  // ---- relationships: share, follow, bookmark; each independent of the others and of assignment ----

  relations(entity, kind) { return this.store.relations.filter(r => r.kind === kind && sameEntity(r.entity, entity)); }
  has(entity, kind, who) { return this.relations(entity, kind).some(r => r.who === who); }

  /** Bookmark or follow: on if it was off, off if it was on. Answers whether it is now on. */
  toggle(entity, kind, who) {
    if (this.has(entity, kind, who)) {
      this.store.relations = this.store.relations.filter(r => !(r.kind === kind && r.who === who && sameEntity(r.entity, entity)));
      return false;
    }
    this.store.relations.push({ entity, kind, who, at: this.clock() });
    return true;
  }

  /** Share with a person or a group: `view`, or `discuss` (view, comment and attach). Never to perform the work. */
  share(entity, who, level, by) {
    const existing = this.relations(entity, 'share').find(r => r.who === who);
    if (existing) Object.assign(existing, { level, by, at: this.clock() });
    else this.store.relations.push({ entity, kind: 'share', who, level, by, at: this.clock() });
  }
  unshare(entity, who) {
    this.store.relations = this.store.relations.filter(r => !(r.kind === 'share' && r.who === who && sameEntity(r.entity, entity)));
  }
  /** The person's share of the entity, or of any of `alsoVia` (a task's instance): the widest level, and who shared it. */
  shareFor(person, entity, alsoVia = []) {
    const all = [entity, ...alsoVia].flatMap(e => this.relations(e, 'share')).filter(r => this.covers(r.who, person));
    return all.find(r => r.level === 'discuss') ?? all[0] ?? null;
  }

  // ---- queries: the entities a person has a relationship with (Shared with me, Bookmarked, Following, Mentions) ----

  entities(person, kind) {
    return this.store.relations.filter(r => r.kind === kind && this.covers(r.who, person)).map(r => r.entity);
  }
  mentioning(person) {
    return this.store.comments.filter(c => c.mentions.includes(person.id ?? person.userName)).map(c => c.entity);
  }

  // ---- discussion: comments, with mentions ----

  comments(entity) { return this.store.comments.filter(c => sameEntity(c.entity, entity)); }
  /** A comment; each @id of a person in the directory is a mention. Answers the people mentioned. */
  comment(entity, by, text) {
    const mentions = [...text.matchAll(/@([\w.-]+)/g)].map(m => m[1]).filter(id => this.directory.people.some(p => p.id === id));
    this.store.comments.push({ entity, by, at: this.clock(), text, mentions: [...new Set(mentions)] });
    return mentions;
  }

  // ---- attachments: files and links ----

  attachments(entity) { return this.store.attachments.filter(a => sameEntity(a.entity, entity)); }
  attach(entity, by, item) { this.store.attachments.push({ entity, by, at: this.clock(), ...item }); }

  // ---- links ----

  /** A direct link to the entity on this page. */
  linkTo(entity, base) { return `${base}#${entity.type}=${encodeURIComponent(entity.id)}`; }
}
