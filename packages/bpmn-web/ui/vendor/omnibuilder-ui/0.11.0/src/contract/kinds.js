// The contribution kinds (docs/architecture.md, 4) and the rights a contribution may ask for, lowest first.
export const KINDS = Object.freeze(['headerAction', 'menu', 'tab', 'panel', 'bottomItem', 'page', 'viewer', 'pageTool', 'details',
  'settingsTab', 'home', 'pagePanel', 'control', 'form', 'template', 'command', 'provide']);
export const PRIVILEGES = Object.freeze(['viewer', 'reviewer', 'editor', 'admin']);
/** The rank of a privilege (-1 for none). */
export const rank = (p) => PRIVILEGES.indexOf(p);
