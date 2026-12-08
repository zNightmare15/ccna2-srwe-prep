import { Terminal, ZoomIn } from 'lucide-react';
import type { ContentBlock } from '../types/quiz';

interface ContentBlocksViewProps {
  blocks: ContentBlock[];
  onOpenImage: (src: string, alt: string) => void;
}

export function ContentBlocksView({ blocks, onOpenImage }: ContentBlocksViewProps) {
  if (!blocks || blocks.length === 0) return null;

  return (
    <div className="content-blocks">
      {blocks.map((block, idx) => {
        if (block.type === 'text') {
          return (
            <p key={idx} className="content-paragraph">
              {block.text}
            </p>
          );
        }

        if (block.type === 'code') {
          return (
            <div key={idx} className="ios-cli-card">
              <div className="ios-cli-header">
                <Terminal size={14} />
                <span>Cisco IOS CLI / Exhibit Output</span>
              </div>
              <pre className="ios-cli-pre">
                <code>{block.code}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'image') {
          return (
            <figure key={idx} className="exhibit-figure">
              <button
                type="button"
                className="exhibit-trigger"
                onClick={() => onOpenImage(block.src, block.alt)}
                aria-label={`Enlarge exhibit: ${block.alt || 'Network Topology'}`}
              >
                <img
                  src={block.src}
                  alt={block.alt || 'Cisco Network Topology Exhibit'}
                  loading="lazy"
                  decoding="async"
                  className="exhibit-img"
                />
                <span className="exhibit-zoom-hint">
                  <ZoomIn size={14} />
                  <span>Tap to zoom</span>
                </span>
              </button>
            </figure>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={idx} className="table-scroll-wrap">
              <table className="exhibit-table">
                {block.headers.length > 0 && (
                  <thead>
                    <tr>
                      {block.headers.map((h, hIdx) => (
                        <th key={hIdx} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
}
