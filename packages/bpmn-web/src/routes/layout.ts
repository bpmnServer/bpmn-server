import { layoutProcess } from 'bpmn-auto-layout';
import { BpmnModdle } from 'bpmn-moddle';

const NAMESPACES = {
    bpmndi: 'http://www.omg.org/spec/BPMN/20100524/DI',
    dc: 'http://www.omg.org/spec/DD/20100524/DC',
    di: 'http://www.omg.org/spec/DD/20100524/DI',
};

/**
 * A model without diagram information (BPMN DI), with a diagram added to be drawn: its shapes and its flows' edges.
 * The model itself is kept as it was written: only the diagram is added (and the namespaces it needs).
 *
 * bpmn-auto-layout draws a flow from its ends' <incoming> and <outgoing>, which BPMN does not require: a model written
 * by hand, or by an AI, often has only the flows (sourceRef, targetRef). They are filled in on a copy, for the layout
 * alone; else every shape is drawn, and no flow between them.
 */
export async function layoutModel(source: string): Promise<string> {
    const moddle = new BpmnModdle();
    const { rootElement } = await moddle.fromXML(source);
    const containers = [...(rootElement.rootElements ?? []).filter(e => e.$type === 'bpmn:Process')];
    // a sub-process holds flows of its own (a transaction and an ad-hoc sub-process are sub-processes)
    const SUB = new Set(['bpmn:SubProcess', 'bpmn:Transaction', 'bpmn:AdHocSubProcess']);
    for (let i = 0; i < containers.length; i++)
        containers.push(...(containers[i].flowElements ?? []).filter(e => SUB.has(e.$type)));
    for (const container of containers)
        for (const flow of (container.flowElements ?? []).filter(e => e.$type === 'bpmn:SequenceFlow')) {
            if (flow.sourceRef && !(flow.sourceRef.outgoing ??= []).includes(flow)) flow.sourceRef.outgoing.push(flow);
            if (flow.targetRef && !(flow.targetRef.incoming ??= []).includes(flow)) flow.targetRef.incoming.push(flow);
        }
    let { xml } = await moddle.toXML(rootElement);
    // its sub-processes drawn open, their steps inside them: bpmn-auto-layout lays out a sub-process's own steps inside it
    // only when the diagram it is given says it is expanded; else they were drawn over the process's, at the same places
    const subs = containers.filter(c => SUB.has(c.$type));
    const processId = containers[0]?.id;
    if (subs.length && processId && !/<([\w-]+:)?BPMNDiagram[\s>]/.test(xml)) {
        const end = xml.lastIndexOf('</');
        const stub = `<bpmndi:BPMNDiagram xmlns:bpmndi="${NAMESPACES.bpmndi}" xmlns:dc="${NAMESPACES.dc}" id="Layout_hint"><bpmndi:BPMNPlane id="Layout_hint_plane" bpmnElement="${processId}">`
            + subs.map(s => `<bpmndi:BPMNShape id="${s.id}_hint" bpmnElement="${s.id}" isExpanded="true"><dc:Bounds x="0" y="0" width="100" height="80" /></bpmndi:BPMNShape>`).join('')
            + '</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>';
        xml = xml.slice(0, end) + stub + xml.slice(end);
    }
    const laidOut = await layoutProcess(xml);

    // the diagram alone, added to the model as written; a process in lanes, drawn in them, in its pool
    let diagram = /<bpmndi:BPMNDiagram[\s>][\s\S]*<\/bpmndi:BPMNDiagram>/.exec(laidOut)?.[0];
    const root = /<([\w-]+:)?definitions\b[^>]*>/.exec(source);
    let end = source.lastIndexOf('</' + (root?.[1] ?? '') + 'definitions>');
    if (!diagram || !root || end < 0) return source;
    const lanes = await inLanes(source, rootElement, laidOut);
    if (lanes) {
        diagram = lanes.diagram;
        if (lanes.collaboration) {
            // the pool lanes are drawn in: a collaboration, before the process, as a modeler writes it
            const at = new RegExp(`<${root[1] ?? ''}process\\b`).exec(source);
            if (at) source = source.slice(0, at.index) + lanes.collaboration + '\n  ' + source.slice(at.index);
            end = source.lastIndexOf('</' + (root[1] ?? '') + 'definitions>');
        }
    }
    const missing = Object.entries(NAMESPACES).filter(([prefix]) => !new RegExp(`\\sxmlns:${prefix}=`).test(root[0]))
        .map(([prefix, uri]) => ` xmlns:${prefix}="${uri}"`).join('');
    const opening = root[0].replace(/\s*(\/?)>$/, `${missing}$1>`);
    return source.slice(0, root.index) + opening + source.slice(root.index + root[0].length, end) + '  ' + diagram + '\n' + source.slice(end);
}

const LANE_PAD = 30, LANE_BELOW = 50, POOL_BAND = 30, LANE_MIN = 120, POOL_X = 50, POOL_Y = 50;
const attr = (value: string) => String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const bounds = (b: { x: number, y: number, width: number, height: number }) =>
    `<dc:Bounds x="${Math.round(b.x)}" y="${Math.round(b.y)}" width="${Math.round(b.width)}" height="${Math.round(b.height)}" />`;

/**
 * A process in lanes, drawn in them (bpmn-auto-layout draws no lanes): each lane a band of its own, its elements in it as
 * laid out, left to right as before; the pool around them, which a modeler needs to draw lanes. A flow between lanes is
 * drawn again, at right angles. Only for a model with one process in lanes; else null, and the diagram stays as laid out.
 * `collaboration`: the pool to add to the model, when it has none for the process.
 */
async function inLanes(source: string, rootElement, laidOut: string): Promise<{ diagram: string, collaboration?: string } | null> {
    const processes = (rootElement.rootElements ?? []).filter(e => e.$type === 'bpmn:Process');
    if (processes.length !== 1) return null;
    const process = processes[0];
    const laneList = (process.laneSets ?? []).flatMap(set => set.lanes ?? []);
    if (!laneList.length) return null;

    // the laid-out diagram's shapes and edges, by element id
    const { rootElement: drawn } = await new BpmnModdle().fromXML(laidOut);
    const plane = drawn.diagrams?.[0]?.plane;
    if (!plane) return null;
    const shapes = new Map<string, any>(), edges = new Map<string, any>();
    for (const el of plane.planeElement ?? []) {
        const id = el.bpmnElement?.id;
        if (!id) continue;
        if (el.$type === 'bpmndi:BPMNShape') shapes.set(id, el);
        else if (el.$type === 'bpmndi:BPMNEdge') edges.set(id, el);
    }

    // each element's lane (a lane's own lanes count as it); a sub-process's elements and boundary events go with their host
    const laneOf = new Map<string, number>();
    const mark = (lane, index: number) => {
        for (const node of lane.flowNodeRef ?? []) laneOf.set(node.id, index);
        for (const child of lane.childLaneSet?.lanes ?? []) mark(child, index);
    };
    laneList.forEach(mark);
    const hostOf = new Map<string, string>();
    const walk = container => {
        for (const el of container.flowElements ?? []) {
            if (el.$type === 'bpmn:BoundaryEvent' && el.attachedToRef) hostOf.set(el.id, el.attachedToRef.id);
            if (el.$type === 'bpmn:SubProcess') {
                for (const inner of el.flowElements ?? []) hostOf.set(inner.id, el.id);
                walk(el);
            }
        }
    };
    walk(process);
    const lane = (id: string, seen = 0): number => laneOf.has(id) ? laneOf.get(id) : hostOf.has(id) && seen < 20 ? lane(hostOf.get(id), seen + 1) : 0;

    // each lane's band: as tall as its elements need, one under the other
    const top = (laneList.map(() => Infinity)), bottom = laneList.map(() => -Infinity);
    for (const [id, shape] of shapes) {
        const i = lane(id), b = shape.bounds;
        top[i] = Math.min(top[i], b.y); bottom[i] = Math.max(bottom[i], b.y + b.height + (shape.label?.bounds?.height ?? 0));
    }
    const xs = [...shapes.values()].map(s => s.bounds.x), rights = [...shapes.values()].map(s => s.bounds.x + s.bounds.width);
    const shiftX = Math.max(0, POOL_X + POOL_BAND + LANE_PAD + 20 - Math.min(...xs));
    const bandY: number[] = [], bandH: number[] = [];
    let y = POOL_Y;
    laneList.forEach((_, i) => {
        bandY[i] = y;
        // room below for the flows that loop back under the elements
        bandH[i] = Number.isFinite(top[i]) ? Math.max(LANE_MIN, bottom[i] - top[i] + LANE_PAD + LANE_BELOW) : LANE_MIN;
        y += bandH[i];
    });
    const width = Math.max(...rights) + shiftX + LANE_PAD - POOL_X;
    const dy = (id: string) => { const i = lane(id); return Number.isFinite(top[i]) ? bandY[i] + LANE_PAD - top[i] : 0; };

    const moved = (b, id: string) => ({ x: b.x + shiftX, y: b.y + dy(id), width: b.width, height: b.height });
    const out: string[] = [];
    // the pool: the process's, or one made for it
    const collaborationOf = (rootElement.rootElements ?? []).find(e => e.$type === 'bpmn:Collaboration' && (e.participants ?? []).some(p => p.processRef?.id === process.id));
    const participant = collaborationOf?.participants.find(p => p.processRef?.id === process.id);
    const collaborationId = collaborationOf?.id ?? `Collaboration_${process.id}`, participantId = participant?.id ?? `Participant_${process.id}`;
    const prefix = /<([\w-]+:)?definitions\b/.exec(source)?.[1] ?? '';
    out.push(`<bpmndi:BPMNShape id="${attr(participantId)}_di" bpmnElement="${attr(participantId)}" isHorizontal="true">${bounds({ x: POOL_X, y: POOL_Y, width, height: y - POOL_Y })}</bpmndi:BPMNShape>`);
    laneList.forEach((l, i) => out.push(`<bpmndi:BPMNShape id="${attr(l.id)}_di" bpmnElement="${attr(l.id)}" isHorizontal="true">${bounds({ x: POOL_X + POOL_BAND, y: bandY[i], width: width - POOL_BAND, height: bandH[i] })}</bpmndi:BPMNShape>`));
    for (const [id, shape] of shapes) {
        const label = shape.label?.bounds ? `<bpmndi:BPMNLabel>${bounds(moved(shape.label.bounds, id))}</bpmndi:BPMNLabel>` : '';
        const expanded = shape.isExpanded !== undefined ? ` isExpanded="${shape.isExpanded}"` : '';
        out.push(`<bpmndi:BPMNShape id="${attr(shape.id ?? id + '_di')}" bpmnElement="${attr(id)}"${expanded}>${bounds(moved(shape.bounds, id))}${label}</bpmndi:BPMNShape>`);
    }
    const flows = new Map<string, any>();
    const collect = container => { for (const el of container.flowElements ?? []) { if (el.$type === 'bpmn:SequenceFlow') flows.set(el.id, el); if (el.$type === 'bpmn:SubProcess') collect(el); } };
    collect(process);
    // the sides of each source its flows leave from (those laid out in one lane first), and how many have left it
    const usedSides = new Map<string, Set<string>>(), leaving = new Map<string, number>();
    const placed = new Map<string, any>([...shapes].map(([id, shape]) => [id, moved(shape.bounds, id)]));
    const sideOf = (p, b) => p.x <= b.x + 1 ? 'left' : p.x >= b.x + b.width - 1 ? 'right' : p.y <= b.y + 1 ? 'top' : 'bottom';
    /** How many elements a route passes through, but its own ends. */
    const crossings = (route, from: string, to: string) => {
        let count = 0;
        for (const [id, r] of placed) {
            if (id === from || id === to || hostOf.get(id) === from || hostOf.get(id) === to) continue;
            for (let i = 1; i < route.length; i++) {
                const [p, q] = [route[i - 1], route[i]];
                const x1 = Math.min(p.x, q.x), x2 = Math.max(p.x, q.x), y1 = Math.min(p.y, q.y), y2 = Math.max(p.y, q.y);
                if (x2 >= r.x - 5 && x1 <= r.x + r.width + 5 && y2 >= r.y - 5 && y1 <= r.y + r.height + 5) { count++; break; }
            }
        }
        return count;
    };
    for (const [id, edge] of edges) {
        const flow = flows.get(id), from = flow?.sourceRef?.id, to = flow?.targetRef?.id;
        if (from && to && dy(from) === dy(to) && placed.has(from) && edge.waypoint?.[0]) {
            const p = { x: edge.waypoint[0].x + shiftX, y: edge.waypoint[0].y + dy(from) };
            (usedSides.get(from) ?? usedSides.set(from, new Set()).get(from)).add(sideOf(p, placed.get(from)));
        }
    }
    for (const [id, edge] of edges) {
        const flow = flows.get(id);
        const from = flow?.sourceRef?.id, to = flow?.targetRef?.id;
        let points = (edge.waypoint ?? []).map(p => ({ x: p.x + shiftX, y: p.y + (from ? dy(from) : 0) }));
        let label = edge.label?.bounds ? { ...edge.label.bounds, x: edge.label.bounds.x + shiftX, y: edge.label.bounds.y + (from ? dy(from) : 0) } : null;
        if (from && to && dy(from) !== dy(to) && shapes.has(from) && shapes.has(to)) {
            label = null;   // drawn again below, or set with its route
            // between lanes: from the source's side to the target's, at right angles
            const a = moved(shapes.get(from).bounds, from), b = moved(shapes.get(to).bounds, to);
            const ay = a.y + a.height / 2, by = b.y + b.height / 2;
            if (b.x >= a.x + a.width) {
                // forwards: the first route that crosses no other element and leaves from a side of the source no
                // other flow of it uses: out of its top or bottom then across (an L); else out of its right side, then
                // up or down at a turn a little further along each time, and across (a Z)
                const down = b.y > a.y, ax = a.x + a.width / 2;
                const candidates: { x: number, y: number }[][] = [[{ x: ax, y: down ? a.y + a.height : a.y }, { x: ax, y: by }, { x: b.x, y: by }]];
                for (let turn = a.x + a.width + 20; turn <= b.x - 10; turn += 15)
                    candidates.push([{ x: a.x + a.width, y: ay }, { x: turn, y: ay }, { x: turn, y: by }, { x: b.x, y: by }]);
                const cost = route => crossings(route, from, to) * 10 + (usedSides.get(from)?.has(sideOf(route[0], a)) ? 5 : 0);
                points = candidates.reduce((best, route) => cost(route) < cost(best) ? route : best, candidates[0]);
                const k = leaving.get(from) ?? 0;
                leaving.set(from, k + 1);
                const first = points[0], second = points[1];
                if (flow?.name) label = first.x === second.x
                    ? { x: first.x + 6, y: down ? first.y + (first.y === a.y + a.height && shapes.get(from).label?.bounds ? 32 : 4) : first.y - 18, width: 50, height: 14 }
                    // out of the right side: beside its turn, where it goes up or down, clear of a flow leaving the same way
                    : { x: second.x + 4, y: down ? first.y + 4 + 14 * k : first.y - 18 - 14 * k, width: 50, height: 14 };
                (usedSides.get(from) ?? usedSides.set(from, new Set()).get(from)).add(sideOf(points[0], a));
            }
            else {
                // backwards, or one above the other: out of the bottom or top, into the target's
                const down = b.y > a.y;
                const ax = a.x + a.width / 2, bx = b.x + b.width / 2;
                points = [{ x: ax, y: down ? a.y + a.height : a.y }, { x: ax, y: down ? b.y - 20 : b.y + b.height + 20 },
                    { x: bx, y: down ? b.y - 20 : b.y + b.height + 20 }, { x: bx, y: down ? b.y : b.y + b.height }];
                if (ax === bx) points = [points[0], points[3]];
            }
        }
        const way = points.map(p => `<di:waypoint x="${Math.round(p.x)}" y="${Math.round(p.y)}" />`).join('');
        // a named flow's label: where it was laid out; drawn again, beside its first stretch
        if (!label && flow?.name && points.length > 1) {
            const [a, b] = points, across = a.y === b.y;
            label = across ? { x: a.x + 8, y: a.y - 20, width: 50, height: 14 } : { x: a.x + 6, y: a.y + (b.y > a.y ? 4 : -18), width: 50, height: 14 };
        }
        const named = label ? `<bpmndi:BPMNLabel>${bounds(label)}</bpmndi:BPMNLabel>` : '';
        out.push(`<bpmndi:BPMNEdge id="${attr(edge.id ?? id + '_di')}" bpmnElement="${attr(id)}">${way}${named}</bpmndi:BPMNEdge>`);
    }
    const diagram = `<bpmndi:BPMNDiagram id="BPMNDiagram_1">\n    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="${attr(collaborationId)}">\n      ${out.join('\n      ')}\n    </bpmndi:BPMNPlane>\n  </bpmndi:BPMNDiagram>`;
    const collaboration = collaborationOf ? undefined
        : `<${prefix}collaboration id="${attr(collaborationId)}"><${prefix}participant id="${attr(participantId)}"${process.name ? ` name="${attr(process.name)}"` : ''} processRef="${attr(process.id)}" /></${prefix}collaboration>`;
    return { diagram, collaboration };
}
