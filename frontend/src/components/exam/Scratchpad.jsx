import React, { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, Trash2 } from 'lucide-react';
import { attemptsApi } from '../../api/attemptsApi';
import { storage } from '../../utils/storage';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';

export function Scratchpad({ open, onClose, attemptId, initialContent = '' }) {
  const [tab, setTab] = useState('text'); // text | sketch
  const [text, setText] = useState(() =>
    storage.getRaw(`es_scratch_${attemptId}`, initialContent) || initialContent
  );
  const [syncing, setSyncing] = useState(false);

  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const [tool, setTool] = useState('pen'); // pen | eraser

  const debounceRef = useRef(null);

  useEffect(() => {
    if (initialContent && !storage.getRaw(`es_scratch_${attemptId}`, null)) {
      setText(initialContent);
    }
  }, [initialContent, attemptId]);

  const handleTextChange = (val) => {
    setText(val);
    storage.setRaw(`es_scratch_${attemptId}`, val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSyncing(true);
      try {
        await attemptsApi.saveScratchpad(attemptId, { content: val });
      } catch {
        // Keep localStorage copy
      } finally {
        setSyncing(false);
      }
    }, 2000);
  };

  useEffect(() => {
    if (tab !== 'sketch' || !open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const savedImg = storage.getRaw(`es_sketch_${attemptId}`, null);
    if (savedImg) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0);
      img.src = savedImg;
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }, [tab, open, attemptId]);

  const startDraw = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    drawingRef.current = true;
  };

  const draw = (e) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = tool === 'eraser' ? 16 : 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : '#131b2e';
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      storage.setRaw(`es_sketch_${attemptId}`, canvas.toDataURL());
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    storage.remove(`es_sketch_${attemptId}`);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Scratchpad"
      subtitle="Rough work. Not graded."
      width="w-[460px]"
    >
      <div className="flex flex-col gap-4 h-full">
        <div className="flex gap-2 p-1 bg-surface-container-low rounded-lg border border-border-subtle">
          <button
            type="button"
            onClick={() => setTab('text')}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              tab === 'text'
                ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Text notes
          </button>
          <button
            type="button"
            onClick={() => setTab('sketch')}
            className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              tab === 'sketch'
                ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Freehand sketch
          </button>
        </div>

        {tab === 'text' ? (
          <div className="flex-1 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span>Synced to server for this attempt.</span>
              <span>{syncing ? 'Saving...' : 'Saved'}</span>
            </div>
            <textarea
              value={text}
              onChange={(e) => handleTextChange(e.target.value)}
              maxLength={20000}
              placeholder="Write calculations, outlines, or rough notes..."
              className="flex-1 min-h-[380px] w-full rounded-lg bg-surface-container-lowest border border-border-subtle p-3.5 font-mono text-xs text-on-surface leading-relaxed focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none"
            />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={tool === 'pen' ? 'primary' : 'secondary'}
                  onClick={() => setTool('pen')}
                >
                  <PenTool className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Pen
                </Button>
                <Button
                  size="sm"
                  variant={tool === 'eraser' ? 'primary' : 'secondary'}
                  onClick={() => setTool('eraser')}
                >
                  <Eraser className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Eraser
                </Button>
              </div>
              <Button size="sm" variant="ghost" onClick={clearCanvas}>
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                Clear
              </Button>
            </div>
            <canvas
              ref={canvasRef}
              width={408}
              height={360}
              onMouseDown={startDraw}
              onMouseMove={draw}
              onMouseUp={endDraw}
              onMouseLeave={endDraw}
              className="border border-border-subtle rounded-lg bg-white cursor-crosshair"
            />
            <p className="text-xs text-on-surface-variant">
              Freehand sketches are stored on this device only.
            </p>
          </div>
        )}
      </div>
    </Drawer>
  );
}
