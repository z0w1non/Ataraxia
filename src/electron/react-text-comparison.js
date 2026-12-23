import { createElement } from 'react';

export function TextComparisonColumn({ rows, side }) {
  return createElement('ol', { className: 'text-comparison-list' }, rows.map((row, index) => {
    const prefix = row.kind === 'removed' && side === 'original' ? '− '
      : row.kind === 'added' && side === 'proposed' ? '+ ' : '';
    return createElement('li', { key: index, 'data-kind': row.kind },
      prefix + (side === 'original' ? row.original : row.proposed));
  }));
}
