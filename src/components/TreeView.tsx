import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { useNavigate } from 'react-router-dom';
import type { TreeNode, Person } from '../lib/types';
import { displayName } from '../lib/api';
import { avatarOf } from '../lib/avatar';
import { useAuth } from '../context/AuthContext';

const CARD_W = 120, GAP = 56, NODE_W = CARD_W * 2 + GAP, NODE_H = 108, LEVEL_HEIGHT = 200;
const widthOf = (n: TreeNode) => CARD_W + n.spouses.length * (CARD_W + GAP);
const COLORS = ['#2563eb', '#db2777', '#16a34a', '#d97706'];


function formatDates(p: { birth_date: string | null; death_date: string | null; is_living: boolean }): string {
  const b = p.birth_date?.match(/\d{4}/)?.[0];
  const d = p.death_date?.match(/\d{4}/)?.[0];
  if (!b && !d) return p.is_living ? '' : 'deceased';
  if (b && !d) return `b. ${b}`;
  if (!b && d) return `† ${d}`;
  return `${b} – ${d}`;
}

function findChildrenCount(node: TreeNode, targetId: string): number {
  if (node.id === targetId) return node.children.length;
  for (const c of node.children) {
    const n = findChildrenCount(c, targetId);
    if (n >= 0) return n;
  }
  return -1;
}

function nameLines(name: string, maxChars = 15): string[] {
  if (name.length <= maxChars) return [name];
  const words = name.split(' ');
  if (words.length === 1) return [name.slice(0, maxChars - 1) + '…'];
  let line1 = ''; let i = 0;
  while (i < words.length && (line1 + ' ' + words[i]).trim().length <= maxChars) {
    line1 = (line1 + ' ' + words[i]).trim(); i++;
  }
  const rest = words.slice(i).join(' ');
  const line2 = rest.length > maxChars ? rest.slice(0, maxChars - 1) + '…' : rest;
  return line2 ? [line1 || words[0], line2] : [line1];
}

export default function TreeView({ root, focusId, initialCollapsed, highlight = [] }: { root: TreeNode; focusId?: string | null; initialCollapsed?: string[]; highlight?: string[] }) {
  const { ownPersonId, role } = useAuth();
  const isAdmin = role === 'admin' || role === 'super_admin';
  const down = useRef<[number, number] | null>(null);
  // phones shift a few pixels during a tap, which the zoom handler turns into a drag
  const tap = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => { down.current = [e.clientX, e.clientY]; },
    onPointerUp: (e: React.PointerEvent) => {
      const d = down.current; down.current = null;
      if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 14) setTimeout(fn, 60);
    },
  });
  const [picked, setPicked] = useState<Person | null>(null);
  const lastFocus = useRef('');
  const selectedId = picked?.id ?? focusId;
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const gRef = useRef<SVGGElement>(null);
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(initialCollapsed));

  const { nodes, links } = useMemo(() => {
    function filterTree(node: TreeNode): TreeNode {
      if (collapsed.has(node.id)) return { ...node, children: [] };
      return { ...node, children: node.children.map(filterTree) };
    }
    const filtered = filterTree(root);
    const hierarchy = d3.hierarchy<TreeNode>(filtered, d => d.children);
    const layout = d3.tree<TreeNode>().nodeSize([1, LEVEL_HEIGHT])
      .separation((a, b) => (widthOf(a.data) + widthOf(b.data)) / 2 + (a.parent === b.parent ? 40 : 80));
    layout(hierarchy);
    return {
      nodes: (hierarchy.descendants() as any[]).filter(n => !n.data.id.startsWith('__')),
      links: (hierarchy.links() as any[]).filter(l => !l.source.data.id.startsWith('__')),
    };
  }, [root, collapsed]);

  useEffect(() => {
    const svgEl = svgRef.current, gEl = gRef.current, container = containerRef.current;
    if (!svgEl || !gEl || !container) return;
    const svg = d3.select(svgEl);
    const g = d3.select(gEl);
    const zoom = d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.15, 4])
      .on('zoom', (e) => { g.attr('transform', e.transform); });
    zoomRef.current = zoom;
    svg.call(zoom);
    const key = `${root.id}|${focusId}`;
    if (lastFocus.current !== key) {
      const n = nodes.find(n => n.data.person.id === focusId || n.data.spouses.some((s: Person) => s.id === focusId)) ?? nodes[0];
      const rect = container.getBoundingClientRect();
      const at = n.data.spouses.findIndex((s: Person) => s.id === focusId) + 1; // 0 = the person's own card
      const offset = -widthOf(n.data) / 2 + at * (CARD_W + GAP) + CARD_W / 2;
      const scale = Math.max(0.35, Math.min(1.1, rect.width / (Math.max(NODE_W, widthOf(n.data)) + 30)));
      // keep the generations above visible when the chosen person still fits below them
      const top = (NODE_H / 2 + 16) * scale;
      const ty = top + (n.y + NODE_H) * scale < rect.height ? top : rect.height / 3 - n.y * scale;
      svg.call(zoom.transform, d3.zoomIdentity.translate(rect.width / 2 - (n.x + offset) * scale, ty).scale(scale));
      lastFocus.current = key;
    }
    return () => { svg.on('.zoom', null); };
  }, [nodes, root.id, focusId]);

  function fit() {
    const svgEl = svgRef.current, zoom = zoomRef.current;
    const g = svgEl?.querySelector('g');
    if (!svgEl || !zoom || !g) return;
    const box = g.getBBox(), rect = svgEl.getBoundingClientRect();
    const scale = Math.max(0.15, Math.min(1.2, (rect.width - 20) / box.width, (rect.height - 80) / box.height));
    d3.select(svgEl).transition().duration(300).call(zoom.transform, d3.zoomIdentity
      .translate(rect.width / 2 - (box.x + box.width / 2) * scale, rect.height / 2 - (box.y + box.height / 2) * scale).scale(scale));
  }

  function zoomBy(factor: number) {
    const svgEl = svgRef.current, zoom = zoomRef.current;
    if (svgEl && zoom) d3.select(svgEl).transition().duration(300).call(zoom.scaleBy, factor);
  }

  function toggleCollapse(id: string) {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return (
    <div ref={containerRef} className="tree-container">
      <svg ref={svgRef} width="100%" height="100%" style={{ touchAction: 'none' }}>
        <defs>
          <linearGradient id="gradMale" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#eff6ff"/><stop offset="100%" stopColor="#dbeafe"/>
          </linearGradient>
          <linearGradient id="gradFemale" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fdf2f8"/><stop offset="100%" stopColor="#fce7f3"/>
          </linearGradient>
          <linearGradient id="gradNeutral" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f8fafc"/><stop offset="100%" stopColor="#e2e8f0"/>
          </linearGradient>
          <linearGradient id="gradSelected" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fef3c7"/><stop offset="100%" stopColor="#fde68a"/>
          </linearGradient>
        </defs>
        <g ref={gRef}>
          {links.map((link, i) => {
            const d = link.source.data as TreeNode;
            const many = d.spouses.length > 1;
            const k = d.spouses.findIndex(s => s.id === link.target.data.otherId); // -1 = unknown
            const card = many ? -widthOf(d) / 2 + (k + 1) * (CARD_W + GAP) + CARD_W / 2 : 0;
            const x1 = link.source.x + card;
            const y1 = link.source.y + (many || !d.spouses.length ? NODE_H / 2 : 0);
            const bar = link.source.y + NODE_H / 2 + 34 + 12 * Math.min(Math.max(k, 0), 4);
            // end on the son's or daughter's own card, not between them and their spouse
            const x2 = link.target.x - widthOf(link.target.data) / 2 + CARD_W / 2;
            return <path key={i} d={`M${x1},${y1}V${bar}H${x2}V${link.target.y - NODE_H / 2}`} className="tree-link"
              style={{ fill: 'none', ...(many && k >= 0 ? { stroke: COLORS[k % COLORS.length] } : {}) }} />;
          })}
          {nodes.map((node: any) => {
            const d = node.data as TreeNode;
            const p = d.person, width = widthOf(d);
            const x = node.x, y = node.y;
            const childCount = findChildrenCount(root, d.id);
            const isCollapsed = collapsed.has(d.id);
            const card = (m: Person, left: number, label?: string) => (
              <g transform={`translate(${left}, 0)`} className="tree-card-half"
                {...tap(() => isAdmin || m.id === ownPersonId ? setPicked(m) : navigate(`/person/${m.id}`))}>
                <rect width={CARD_W} height={NODE_H} rx={12}
                  className={`tree-card ${m.sex === 'M' ? 'male' : m.sex === 'F' ? 'female' : 'unknown'} ${selectedId === m.id ? 'selected' : ''} ${highlight.includes(m.id) ? 'found' : ''} ${!m.is_living ? 'deceased' : ''}`} />
                <image href={avatarOf(m)} x={CARD_W / 2 - 28} y={8} width={56} height={56} preserveAspectRatio="xMidYMid slice" style={{ clipPath: 'circle(50%)' }} />
                {nameLines(displayName(m)).map((l, i) => (
                  <text key={i} x={CARD_W / 2} y={78 + i * 12} textAnchor="middle" className="tree-name">{l}</text>
                ))}
                <text x={CARD_W / 2} y={103} textAnchor="middle" className="tree-dates">{formatDates(m)}</text>
                {label && <text x={CARD_W / 2} y={-6} textAnchor="middle" className="tree-dates">{label}</text>}
              </g>
            );
            return (
              <g key={d.id} className="tree-node-group" transform={`translate(${x - width / 2}, ${y - NODE_H / 2})`}>
                {d.spouses.length > 0 && <line x1={CARD_W} x2={width - CARD_W} y1={NODE_H / 2} y2={NODE_H / 2} className="tree-link" />}
                {card(p, 0)}
                {d.spouses.map((sp, i) => (
                  <g key={sp.id}>{card(sp, (i + 1) * (CARD_W + GAP),
                    d.notes?.[sp.id] ?? (d.spouses.length > 1 ? `${['1st', '2nd', '3rd'][i] ?? `${i + 1}th`} ${sp.sex === 'F' ? 'wife' : sp.sex === 'M' ? 'husband' : 'spouse'}` : undefined))}</g>
                ))}
                {childCount > 0 && (
                  <g transform={`translate(${width / 2}, ${NODE_H + 14})`} className="tree-toggle" {...tap(() => toggleCollapse(d.id))}>
                    <circle r={12} className="tree-toggle-btn" />
                    <text textAnchor="middle" dy={5} className="tree-toggle-text">{isCollapsed ? '+' : '−'}</text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      {picked && (
        <div className="tree-actions">
          <strong>{picked.given_name}</strong>
          <button className="btn sm" onClick={() => navigate(`/person/${picked.id}`)}>View</button>
          <button className="btn sm secondary" onClick={() => navigate(`/family/${picked.id}`)}>➕ Add person under {picked.given_name}</button>
          {picked.id === ownPersonId && <button className="btn sm success" onClick={() => navigate('/link-parents')}>👨‍👩‍👧 My family</button>}
          <button className="btn sm secondary" onClick={() => setPicked(null)}>✕</button>
        </div>
      )}
      <div className="tree-controls">
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.3)}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.3)}>−</button>
        <button type="button" aria-label="Fit to screen" onClick={fit}>⤢</button>
      </div>
      <div className="tree-hint">Pinch / scroll to zoom · Drag to pan · Tap a card · ± expands a branch</div>
    </div>
  );
}
