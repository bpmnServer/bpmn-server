// The case timeline for any page (bundled as /modeler/timeline.js and timeline.css): window.OWF.drawTimeline(holder, data),
// data as routes/caseTimeline.ts makes it. The instance page, the 3.9 shell's pages and the Tasklist draw the same one:
// Fit, zoom in and out, drag across to zoom, across or down the page.
import { drawTimeline } from './timeline.js';

window.OWF = Object.assign(window.OWF ?? {}, { drawTimeline });
