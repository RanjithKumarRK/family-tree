import { useRef, useState } from 'react';

const SIZE = 280;

// choose a picture, drag and zoom it inside the square, and get the cropped file back
export default function PhotoCrop({ onChange }: { onChange: (f: File | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const view = useRef({ zoom: 1, x: 0, y: 0 });
  const last = useRef<[number, number] | null>(null);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);

  function draw() {
    const img = image.current, c = canvas.current;
    if (!img || !c) return;
    const v = view.current;
    const s = Math.max(SIZE / img.width, SIZE / img.height) * v.zoom;
    const w = img.width * s, h = img.height * s;
    v.x = Math.min(0, Math.max(SIZE - w, v.x));
    v.y = Math.min(0, Math.max(SIZE - h, v.y));
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, SIZE, SIZE);
    g.drawImage(img, v.x, v.y, w, h);
  }
  const emit = () => canvas.current?.toBlob(b => b && onChange(new File([b], 'photo.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9);

  function pick(file?: File) {
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      image.current = img;
      const s = Math.max(SIZE / img.width, SIZE / img.height);
      view.current = { zoom: 1, x: (SIZE - img.width * s) / 2, y: (SIZE - img.height * s) / 2 };
      setZoom(1); setReady(true); draw(); emit();
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  }

  function rezoom(z: number) {
    const v = view.current, k = z / v.zoom;
    v.x = SIZE / 2 - (SIZE / 2 - v.x) * k;
    v.y = SIZE / 2 - (SIZE / 2 - v.y) * k;
    v.zoom = z; setZoom(z); draw(); emit();
  }

  return (
    <div>
      <input type="file" accept="image/*" onChange={e => pick(e.target.files?.[0])} />
      <div style={{ display: ready ? 'block' : 'none' }}>
        <canvas ref={canvas} width={SIZE} height={SIZE}
          style={{ width: SIZE, maxWidth: '100%', borderRadius: 12, touchAction: 'none', display: 'block' }}
          onPointerDown={e => { last.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={e => {
            if (!last.current) return;
            const ratio = SIZE / e.currentTarget.clientWidth;
            view.current.x += (e.clientX - last.current[0]) * ratio;
            view.current.y += (e.clientY - last.current[1]) * ratio;
            last.current = [e.clientX, e.clientY]; draw();
          }}
          onPointerUp={() => { last.current = null; emit(); }} />
        <label>Zoom (drag the picture to position it)</label>
        <input type="range" min={1} max={4} step={0.05} value={zoom} onChange={e => rezoom(+e.target.value)} />
      </div>
    </div>
  );
}
