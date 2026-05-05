// ============================================================
//  Chat Interface Component
// ============================================================

import { useState, useRef, useEffect } from 'react';
import { ChatMessage } from '../types';

interface ChatPanelProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  isLoading: boolean;
  hoverAtom: any | null;
}

export default function ChatPanel({ messages, onSendMessage, isLoading, hoverAtom }: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [historyIndex, setHistoryIndex] = useState(-1);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const userMessages = useRef<string[]>([]);

  // Auto-scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = () => {
    const text = input.trim();
    if (!text) return;
    userMessages.current.push(text);
    onSendMessage(text);
    setInput('');
    setHistoryIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const hist = userMessages.current;
      if (hist.length > 0) {
        const newIdx = Math.min(historyIndex + 1, hist.length - 1);
        setHistoryIndex(newIdx);
        setInput(hist[hist.length - 1 - newIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex > 0) {
        const newIdx = historyIndex - 1;
        setHistoryIndex(newIdx);
        setInput(userMessages.current[userMessages.current.length - 1 - newIdx]);
      } else {
        setHistoryIndex(-1);
        setInput('');
      }
    }
  };

  const roleStyles: Record<string, React.CSSProperties> = {
    user: { color: '#4ECDC4', fontWeight: 500 },
    assistant: { color: '#F7DC6F' },
    system: { color: '#95E1D3', fontStyle: 'italic', fontSize: 12 },
    error: { color: '#FF6B6B' },
  };

  const roleIcons: Record<string, string> = {
    user: '👤',
    assistant: '🧬',
    system: 'ℹ️',
    error: '❌',
  };

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%',
      background: '#12122a', borderRadius: 12, overflow: 'hidden',
    }}>

      {/* Header */}
      <div style={{
        padding: '12px 16px', borderBottom: '1px solid #2a2a4e',
        background: '#1a1a3e', display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <span style={{ fontSize: 20 }}>💬</span>
        <span style={{ color: '#fff', fontWeight: 600, fontSize: 14 }}>MolChat</span>
        <span style={{ color: '#666', fontSize: 11, marginLeft: 'auto' }}>
          Type "help" for commands
        </span>
      </div>

      {/* Hover info bar */}
      {hoverAtom && (
        <div style={{
          padding: '4px 12px', background: '#1a1a4e', borderBottom: '1px solid #2a2a5e',
          color: '#aaa', fontSize: 11, fontFamily: 'JetBrains Mono, monospace',
        }}>
          🎯 {hoverAtom.resn} {hoverAtom.resi} · Chain {hoverAtom.chain} · {hoverAtom.elem} · B={hoverAtom.b?.toFixed(1)}
        </div>
      )}

      {/* Messages */}
      <div style={{
        flex: 1, overflowY: 'auto', padding: '12px 16px',
        display: 'flex', flexDirection: 'column', gap: 8,
      }}>
        {messages.map(msg => (
          <div key={msg.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 14, flexShrink: 0, marginTop: 2 }}>
              {roleIcons[msg.role]}
            </span>
            <div style={{ flex: 1 }}>
              <div style={{
                ...roleStyles[msg.role],
                fontSize: 13, lineHeight: 1.5,
                whiteSpace: 'pre-wrap', wordBreak: 'break-word',
              }}>
                {msg.text}
              </div>
              {msg.pymolCmd && (
                <div style={{
                  color: '#555', fontSize: 11, marginTop: 2,
                  fontFamily: 'JetBrains Mono, monospace',
                  background: '#0a0a1a', padding: '2px 8px', borderRadius: 4,
                  display: 'inline-block',
                }}>
                  → {msg.pymolCmd}
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div style={{ color: '#666', fontSize: 12, padding: '4px 0' }}>
            ⏳ Loading...
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Input */}
      <div style={{
        padding: '12px 16px', borderTop: '1px solid #2a2a4e',
        display: 'flex', gap: 8,
      }}>
        <input
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a command... (e.g. color helices red)"
          style={{
            flex: 1, padding: '10px 14px',
            background: '#0a0a1e', border: '1px solid #2a2a5e',
            borderRadius: 8, color: '#fff', fontSize: 13,
            fontFamily: 'Inter, sans-serif',
            outline: 'none',
            transition: 'border-color 0.2s',
          }}
          onFocus={e => e.target.style.borderColor = '#4f46e5'}
          onBlur={e => e.target.style.borderColor = '#2a2a5e'}
        />
        <button
          onClick={handleSubmit}
          style={{
            padding: '10px 16px', background: '#4f46e5',
            border: 'none', borderRadius: 8, color: '#fff',
            fontSize: 14, cursor: 'pointer',
            transition: 'background 0.2s',
          }}
          onMouseEnter={e => (e.target as HTMLElement).style.background = '#6366f1'}
          onMouseLeave={e => (e.target as HTMLElement).style.background = '#4f46e5'}
        >
          ▶
        </button>
      </div>
    </div>
  );
}