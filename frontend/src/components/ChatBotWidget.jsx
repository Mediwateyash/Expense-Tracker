import { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, Trash2, Sparkles, AlertCircle } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CourierInlineLoader } from './WakeupLoader';

const QUICK_PROMPTS = [
  'What is my total income, expenses, and net profit?',
  'How much is pending in Shadowfax App Wallet?',
  'Compare Porter, Rapido, and Shadowfax earnings',
  'What are Yash and Vaibhav wallet balances?',
];

function renderInlineFormatting(text) {
  // Parse **bold**, *italic*, and `code` safely into React elements
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <span key={`i-${keyIdx++}`} className="text-slate-600 italic">
          {token.slice(1, -1)}
        </span>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={`c-${keyIdx++}`} className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function FormattedMessage({ text }) {
  const lines = String(text || '').split(/\r?\n/);

  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1" />;
        }

        // Heading lines like ### Title
        const headingMatch = /^#{1,3}\s+(.*)$/.exec(line);
        if (headingMatch) {
          return (
            <div key={idx} className="font-semibold text-slate-900 pt-0.5">
              {renderInlineFormatting(headingMatch[1])}
            </div>
          );
        }

        // Bullet items: *, -, or •
        const bulletMatch = /^(?:[*\-•])\s+(.*)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-navy-600 shrink-0" />
              <span className="flex-1">{renderInlineFormatting(bulletMatch[1])}</span>
            </div>
          );
        }

        // Numbered list items: 1. ...
        const numMatch = /^(\d+)\.\s+(.*)$/.exec(line);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-0.5">
              <span className="font-semibold text-navy-700 shrink-0">{numMatch[1]}.</span>
              <span className="flex-1">{renderInlineFormatting(numMatch[2])}</span>
            </div>
          );
        }

        return <div key={idx}>{renderInlineFormatting(line)}</div>;
      })}
    </div>
  );
}

export default function ChatBotWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, sending]);

  const sendMessage = async (textOverride = null) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    setError('');
    const nextHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    const userMsg = { id: `u-${Date.now()}`, role: 'user', text };

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput('');
    setSending(true);

    try {
      const res = await api.post('/chat', {
        message: text,
        history: nextHistory,
      });
      const reply = res.data.data?.reply || 'No response received.';
      setMessages((prev) => [
        ...prev,
        { id: `m-${Date.now()}`, role: 'model', text: reply },
      ]);
    } catch (err) {
      const errMsg = getErrorMessage(err, 'Unable to reach AI assistant.');
      setError(errMsg);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <>
      {/* Floating Toggle Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open AI Data Assistant"
          className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-navy-800 px-4 py-3 text-sm font-medium text-white shadow-lg hover:bg-navy-900 transition-colors"
        >
          <Bot className="w-4 h-4" />
          <span>Ask AI</span>
        </button>
      )}

      {/* Chat Drawer / Card */}
      {open && (
        <div className="fixed bottom-16 lg:bottom-6 right-3 left-3 sm:left-auto sm:right-6 sm:w-[400px] h-[520px] max-h-[78vh] z-50 flex flex-col rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between bg-navy-800 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold leading-tight">
                  Tracker AI Assistant
                </div>
                <div className="text-[11px] text-slate-200">
                  Ask anything about your earnings, wallets & trips
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError('');
                  }}
                  title="Clear conversation"
                  className="p-1.5 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Assistant"
                className="p-1.5 rounded-lg text-slate-200 hover:bg-white/10 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="rounded-lg bg-white border border-slate-200 p-3 text-xs text-slate-600 leading-relaxed">
                  Hi <strong>{user?.name}</strong>! I can answer questions about your live
                  dashboard, Porter/Rapido/Shadowfax earnings, Yash & Vaibhav wallet balances,
                  pending payouts, expenses, and recent transactions.
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400 px-0.5">
                    <Sparkles className="w-3 h-3" />
                    Quick Questions
                  </div>
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="w-full text-left rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 hover:border-navy-600 hover:bg-slate-50 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-navy-800 text-white whitespace-pre-wrap'
                      : 'bg-white border border-slate-200 text-slate-800 shadow-xs'
                  }`}
                >
                  {m.role === 'user' ? m.text : <FormattedMessage text={m.text} />}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-1.5 shadow-xs">
                  <CourierInlineLoader label="Checking live trips & balances..." compact />
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-200 bg-white p-2.5 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about income, wallets, trips..."
              disabled={sending}
              className="flex-1 min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-navy-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg bg-navy-800 text-white hover:bg-navy-900 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
