import { useEffect, useRef, useState } from 'react';
import { AsphaltEngine } from './game/engine';

interface UiSyncState {
  mode: string;
  inMp: boolean;
  leftHand: boolean;
  padVis: boolean;
  tiltOn: boolean;
}

export default function App() {
  const appRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<AsphaltEngine | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [ui, setUi] = useState<UiSyncState>({
    mode: 'title',
    inMp: false,
    leftHand: false,
    padVis: false,
    tiltOn: false,
  });

  useEffect(() => {
    const appEl = appRef.current;
    const canvas = canvasRef.current;
    if (!appEl || !canvas) return;

    const engine = new AsphaltEngine({
      canvas,
      appEl,
      onUiSync: (next) => {
        setUi((prev) =>
          prev.mode === next.mode &&
          prev.inMp === next.inMp &&
          prev.leftHand === next.leftHand &&
          prev.padVis === next.padVis &&
          prev.tiltOn === next.tiltOn
            ? prev
            : next,
        );
      },
    });
    engineRef.current = engine;

    let cancelled = false;
    engine
      .mount()
      .then(() => {
        if (!cancelled) {
          setLoaded(true);
          canvas.focus();
        }
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
      engine.unmount();
      engineRef.current = null;
    };
  }, []);

  return (
    <>
      {!loaded && <div id="ld">LOADING...</div>}
      <div id="app" className="off" ref={appRef}>
        <div className="pg" id="pL" aria-label="Steering controls">
          <b data-k="l" className="ar" aria-label="Steer left" />
          <b data-k="r" className="ar rt" aria-label="Steer right" />
        </div>
        <canvas
          id="c"
          ref={canvasRef}
          width={240}
          height={320}
          tabIndex={0}
          data-testid="game-canvas"
          aria-label="Street Blaze racing canvas"
        />
        <div className="pg" id="pR" aria-label="Pedal and nitro controls">
          <b data-k="b" aria-label="Brake" />
          <b data-k="n" aria-label="Nitro boost" />
        </div>
      </div>

      {loaded && ui.mode !== 'race' && (
        <a
          className="dl-html-btn"
          href="/api/download-html"
          download="Street_Blaze_HTML5.html"
          data-testid="download-html-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            canvasRef.current?.focus();
          }}
        >
          DOWNLOAD .HTML
        </a>
      )}
    </>
  );
}
