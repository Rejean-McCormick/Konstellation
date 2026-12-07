// Display-only rules: keep all native relationships and source IDs unchanged.
import { splitLabel } from './layout.js';
export function previewWithoutCenter(items, center) {
  if (!Array.isArray(items)) return [];
  if (center?.focus?.kind !== 'entity' || center.groupId) return items;
  return items.filter(node => !(node.target?.focus?.kind === 'entity' &&
    !node.target.groupId && node.target.focus.id === center.focus.id));
}
// Retain the declared language marker even when SVG text is shortened.
// It is a provenance marker, not a language detector or a translation.
export function splitObservedLabel(label, max=19) {
  const text=String(label||'');
  const m=text.match(/\s+(\[[A-Z]{2,8}(?:-[A-Z0-9]{1,8})*\])$/);
  if(!m) return splitLabel(text,max);
  const lines=splitLabel(text.slice(0,m.index),max);
  const last=lines.length-1, marker=m[1], available=Math.max(1,max-marker.length-1);
  let word=lines[last];
  if(word.length>available) word=word.slice(0,Math.max(0,available-1)).replace(/…$/,'')+'…';
  lines[last]=word+' '+marker;
  return lines;
}
