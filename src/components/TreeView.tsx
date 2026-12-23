import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { useNavigate } from 'react-router-dom';
import type { TreeNode } from '../lib/types';

const NODE_W = 180, NODE_H = 64, NODE_SPACING = 220, LEVEL_HEIGHT = 160;

function linkPath(sx: number, sy: number, tx: number, ty: number): string {
  const my = (sy + ty) / 2;
  return `M${sx},${sy} C${sx},${my} ${tx},${my} ${tx},${ty}`;
}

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

export default function TreeView({ root, selectedId }: { root: TreeNode; selectedId?: string | null }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const { nodes, links } = useMemo(() => {
    function filterTree(node: TreeNode): TreeNode {
      if (collapsed.has(node.id)) return { ...node, children: [] };
      return { ...node, children: node.children.map(filterTree) };
    }
    const filtered = filterTree(root);
    const hierarchy = d3.hierarchy<TreeNode>(filtered, d => d.children);
    const layout = d3.tree<TreeNode>().nodeSize([NODE_SPACING, LEVEL_HEIGHT]);
    layout(hierarchy);
    return {
      nodes: hierarchy.descendants() as any[],
      links: hierarchy.links() as any[],
    };
  }, [root, collapsed]);

  useEffect(() => {
    const svgEl = svgRef.current, gEl = gRef.current, container = containerRef.current;
    if (!svgEl || !gEl || !container) return;
    const svg = d3.select(svgEl);
    const g = d3.select(gEl);
    const zoom = d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.15, 4])
      .on('zoom', (e) => { g.attr('transform', e.transform); });
    svg.call(zoom);
    if (nodes.length > 0) {
      const xs = nodes.map(n => n.x);
      const ys = nodes.map(n => n.y);
      const xMin = Math.min(...xs) - NODE_W / 2;
      const xMax = Math.max(...xs) + NODE_W / 2;
      const yMin = Math.min(...ys) - NODE_H / 2;
      const yMax = Math.max(...ys) + NODE_H / 2;
      const w = xMax - xMin, h = yMax - yMin;
      const rect = container.getBoundingClientRect();
      const scale = Math.min(rect.width / (w + 100), rect.height / (h + 100), 1);
      const tx = rect.width / 2 - (xMin + w / 2) * scale;
      const ty = rect.height / 2 - (yMin + h / 2) * scale;
      svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    }
    return () => { svg.on('.zoom', null); };
  }, [nodes]);

  function toggleCollapse(id: string, e: React.MouseEvent) {
    e.stopPropagation();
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
          {links.map((link, i) => (
            <path key={i} d={linkPath(link.source.x, link.source.y + NODE_H / 2, link.target.x, link.target.y - NODE_H / 2)} className="tree-link" />
          ))}
          {nodes.map((node: any) => {
            const d = node.data as TreeNode;
            const p = d.person, sp = d.spouse;
            const x = node.x, y = node.y;
            const half = NODE_W / 2;
            const pw = sp ? half : NODE_W;
            const pSelected = selectedId === p.id;
            const spSelected = sp && selectedId === sp.id;
            const childCount = findChildrenCount(root, d.id);
            const isCollapsed = collapsed.has(d.id);
            return (
              <g key={d.id} className="tree-node-group" transform={`translate(${x - NODE_W / 2}, ${y - NODE_H / 2})`}>
                <g onClick={() => navigate(`/person/${p.id}`)} className="tree-card-half">
                  <rect width={pw} height={NODE_H} rx={10}
                    className={`tree-card ${p.sex === 'M' ? 'male' : p.sex === 'F' ? 'female' : 'unknown'} ${pSelected ? 'selected' : ''} ${!p.is_living ? 'deceased' : ''}`} />
                  <text x={pw / 2} y={24} textAnchor="middle" className="tree-name">{p.given_name || '—'}</text>
                  <text x={pw / 2} y={42} textAnchor="middle" className="tree-dates">{formatDates(p)}</text>
                </g>
                {sp && (
                  <g transform={`translate(${half}, 0)`} onClick={() => navigate(`/person/${sp.id}`)} className="tree-card-half">
                    <rect width={half} height={NODE_H} rx={10}
                      className={`tree-card ${sp.sex === 'M' ? 'male' : sp.sex === 'F' ? 'female' : 'unknown'} ${spSelected ? 'selected' : ''} ${!sp.is_living ? 'deceased' : ''}`} />
                    <text x={half / 2} y={24} textAnchor="middle" className="tree-name">{sp.given_name || '—'}</text>
                    <text x={half / 2} y={42} textAnchor="middle" className="tree-dates">{formatDates(sp)}</text>
                  </g>
                )}
                {d.otherSpouses && d.otherSpouses.length > 0 && (
                  <g transform={`translate(${NODE_W - 14}, -10)`}>
                    <circle r={11} className="tree-badge" />
                    <text textAnchor="middle" dy={4} className="tree-badge-text">+{d.otherSpouses.length}</text>
                  </g>
                )}
                {childCount > 0 && (
                  <g transform={`translate(${NODE_W / 2}, ${NODE_H + 14})`} className="tree-toggle" onClick={(e) => toggleCollapse(d.id, e)}>
                    <circle r={12} className="tree-toggle-btn" />
                    <text textAnchor="middle" dy={5} className="tree-toggle-text">{isCollapsed ? '+' : '−'}</text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="tree-hint">Scroll to zoom · Drag to pan · Tap card or ± to expand</div>
    </div>
  );
}
