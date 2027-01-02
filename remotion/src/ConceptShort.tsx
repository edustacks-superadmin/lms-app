import React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  AbsoluteFill,
  Audio,
  Series,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

export interface CardItem {
  icon?: string;
  title: string;
  body: string;
}

export interface SketchShape {
  kind: 'line' | 'arrow' | 'rect' | 'circle' | 'text';
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  d?: number;
  color?: string;
  label?: string;
  text?: string;
}

export interface VisualSpec {
  type: 'chart' | 'sketch';
  chartType?: 'line' | 'bar';
  title?: string;
  labels?: string[];
  data?: number[];
  yLabel?: string;
  shapes?: SketchShape[];
}

export interface SlideItem {
  stage: string;
  headline: string;
  subhead: string;
  cards?: CardItem[];
  visual?: VisualSpec;
  caption?: string;
}

export interface ConceptShortProps {
  trackBadge: string;
  trackKey: string;
  topic: string;
  durations: number[];
  slides: SlideItem[];
  audioFile?: string;
}

const THEMES: Record<string, { bgTop: string; accent1: string; accent2: string }> = {
  civil: { bgTop: '#1e3a8a', accent1: '#f59e0b', accent2: '#38bdf8' },
  gate: { bgTop: '#4c1d95', accent1: '#06b6d4', accent2: '#a855f7' },
  ssc_je: { bgTop: '#115e59', accent1: '#f59e0b', accent2: '#2dd4bf' },
  tnpsc_gs: { bgTop: '#065f46', accent1: '#facc15', accent2: '#34d399' },
};

const MathText: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g);
  return (
    <span>
      {parts.map((part, idx) => {
        if (part.startsWith('$$') && part.endsWith('$$')) {
          const html = katex.renderToString(part.slice(2, -2), { displayMode: true, throwOnError: false });
          return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
        }
        if (part.startsWith('$') && part.endsWith('$')) {
          const html = katex.renderToString(part.slice(1, -1), { displayMode: false, throwOnError: false });
          return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};

const AnimatedChart: React.FC<{ visual: VisualSpec }> = ({ visual }) => {
  const frame = useCurrentFrame();
  const values = visual.data && visual.data.length > 0 ? visual.data : [0, 100];
  const labels = visual.labels || values.map((_, i) => String(i + 1));
  const minVal = Math.min(0, ...values);
  const maxVal = Math.max(1, ...values);
  const W = 720;
  const H = 220;
  const padX = 56;
  const padY = 30;

  const pts = values.map((v, i) => {
    const x = padX + (i / Math.max(1, values.length - 1)) * (W - padX * 2);
    const y = H - padY - ((v - minVal) / (maxVal - minVal)) * (H - padY * 2);
    return { x, y, v, label: labels[i] ?? '' };
  });

  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const drawProgress = interpolate(frame, [8, 44], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const totalLen = 1400;

  return (
    <div style={{ marginTop: 14, background: 'rgba(7,11,20,0.9)', border: '2px solid rgba(56,189,248,0.45)', borderRadius: 22, padding: '14px 18px' }}>
      {visual.title && (
        <div style={{ fontSize: 21, fontWeight: 800, color: '#38bdf8', textAlign: 'center', marginBottom: 6 }}>
          {visual.title}
        </div>
      )}
      <svg width={W} height={H + 28} viewBox={`0 0 ${W} ${H + 28}`}>
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="rgba(255,255,255,0.25)" strokeWidth={2} />
        <line x1={padX} y1={padY} x2={padX} y2={H - padY} stroke="rgba(255,255,255,0.25)" strokeWidth={2} />
        <path
          d={pathD}
          fill="none"
          stroke="#facc15"
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={totalLen}
          strokeDashoffset={totalLen * (1 - drawProgress)}
        />
        {pts.map((p, i) => {
          const threshold = i / Math.max(1, pts.length - 1);
          const vis = interpolate(drawProgress, [Math.max(0, threshold - 0.1), threshold + 0.05], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          return (
            <g key={i} opacity={vis}>
              <circle cx={p.x} cy={p.y} r={7} fill="#38bdf8" stroke="#ffffff" strokeWidth={2} />
              <text x={p.x} y={H + 6} fill="#cbd5e1" fontSize={16} fontWeight="bold" textAnchor="middle">
                {p.label}
              </text>
              <text x={p.x} y={p.y - 14} fill="#fde047" fontSize={16} fontWeight="bold" textAnchor="middle">
                {p.v}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

const AnimatedSketch: React.FC<{ visual: VisualSpec }> = ({ visual }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shapes = visual.shapes || [];

  return (
    <div style={{ marginTop: 14, background: 'rgba(7,11,20,0.9)', border: '2px solid rgba(56,189,248,0.45)', borderRadius: 22, padding: '14px 18px' }}>
      {visual.title && (
        <div style={{ fontSize: 21, fontWeight: 800, color: '#38bdf8', textAlign: 'center', marginBottom: 6 }}>
          {visual.title}
        </div>
      )}
      <svg width={720} height={240} viewBox="0 0 760 250">
        {shapes.map((sh, i) => {
          const delay = 6 + i * 5;
          const prog = spring({ frame: frame - delay, fps, config: { damping: 14, stiffness: 120 } });
          const col = sh.color || '#facc15';
          if (sh.kind === 'line') {
            const x1 = sh.x1 || 0;
            const y1 = sh.y1 || 0;
            const x2 = x1 + ((sh.x2 || 100) - x1) * prog;
            const y2 = y1 + ((sh.y2 || 100) - y1) * prog;
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={5} strokeLinecap="round" />;
          }
          if (sh.kind === 'arrow') {
            const x1 = sh.x1 || 0;
            const y1 = sh.y1 || 0;
            const x2 = sh.x2 || 0;
            const y2 = sh.y2 || 0;
            const dropY = interpolate(prog, [0, 1], [-24, 0]);
            const ang = Math.atan2(y2 - y1, x2 - x1);
            return (
              <g key={i} opacity={prog} transform={`translate(0, ${dropY})`}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={5} strokeLinecap="round" />
                <line x1={x2} y1={y2} x2={x2 - 16 * Math.cos(ang - 0.45)} y2={y2 - 16 * Math.sin(ang - 0.45)} stroke={col} strokeWidth={5} strokeLinecap="round" />
                <line x1={x2} y1={y2} x2={x2 - 16 * Math.cos(ang + 0.45)} y2={y2 - 16 * Math.sin(ang + 0.45)} stroke={col} strokeWidth={5} strokeLinecap="round" />
                {sh.label && (
                  <text x={x2 + 14} y={(y1 + y2) / 2} fill={col} fontSize={24} fontWeight="bold">
                    {sh.label}
                  </text>
                )}
              </g>
            );
          }
          if (sh.kind === 'rect') {
            return <rect key={i} x={sh.x || 20} y={sh.y || 20} width={(sh.w || 100) * prog} height={sh.h || 60} fill="none" stroke={col} strokeWidth={4} rx={8} />;
          }
          if (sh.kind === 'circle') {
            return <circle key={i} cx={sh.x || 100} cy={sh.y || 100} r={((sh.d || 60) / 2) * prog} fill="none" stroke={col} strokeWidth={4} />;
          }
          if (sh.kind === 'text' && sh.text) {
            return (
              <text key={i} x={sh.x || 20} y={sh.y || 30} fill={col} fontSize={22} fontWeight="bold" opacity={prog}>
                {sh.text}
              </text>
            );
          }
          return null;
        })}
      </svg>
    </div>
  );
};

const AnimatedSlide: React.FC<{
  slide: SlideItem;
  idx: number;
  totalSlides: number;
  trackBadge: string;
  trackKey: string;
  topic: string;
}> = ({ slide, idx, totalSlides, trackBadge, trackKey, topic }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = THEMES[trackKey] || THEMES.civil;

  const heroProg = spring({ frame, fps, config: { damping: 16, stiffness: 110 } });
  const heroY = interpolate(heroProg, [0, 1], [32, 0]);
  const topicShort = topic.length > 54 ? topic.slice(0, 54) + '...' : topic;

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 80% 14%, ${theme.bgTop} 0%, #0f172a 48%, #070b14 100%)`,
        color: '#f8fafc',
        fontFamily: "'Noto Sans Tamil', 'Segoe UI', sans-serif",
        padding: '135px 195px 275px 56px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
          <div style={{ background: 'rgba(15,23,42,0.92)', border: `2px solid ${theme.accent2}`, borderRadius: 999, padding: '10px 22px', fontSize: 22, fontWeight: 900 }}>
            🎙️ {trackBadge}
          </div>
          <div style={{ background: 'rgba(250,204,21,0.16)', border: '2px solid #facc15', borderRadius: 999, padding: '10px 20px', fontSize: 22, fontWeight: 900, color: '#fde047' }}>
            {slide.stage}
          </div>
        </div>

        <div style={{ marginTop: 18, background: 'rgba(30,41,59,0.75)', borderLeft: `5px solid ${theme.accent1}`, borderRadius: 14, padding: '12px 18px', fontSize: 24, fontWeight: 800, color: '#e2e8f0' }}>
          📌 {topicShort}
        </div>

        <div style={{ marginTop: 22, opacity: heroProg, transform: `translateY(${heroY}px)` }}>
          <div style={{ fontSize: 48, fontWeight: 900, lineHeight: 1.15, color: '#ffffff' }}>{slide.headline}</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: theme.accent2, marginTop: 8 }}>{slide.subhead}</div>
        </div>

        <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 18 }}>
          {(slide.cards || []).slice(0, 2).map((c, ci) => {
            const cardProg = spring({ frame: frame - (8 + ci * 10), fps, config: { damping: 15, stiffness: 115 } });
            const cardX = interpolate(cardProg, [0, 1], [40, 0]);
            return (
              <div
                key={ci}
                style={{
                  opacity: cardProg,
                  transform: `translateX(${cardX}px)`,
                  background: 'rgba(15,23,42,0.88)',
                  border: '2px solid rgba(148,163,184,0.28)',
                  borderLeft: `7px solid ${ci === 1 ? theme.accent2 : theme.accent1}`,
                  borderRadius: 26,
                  padding: '28px 30px',
                  boxShadow: '0 18px 44px rgba(0,0,0,0.45)',
                }}
              >
                <div style={{ fontSize: 32, fontWeight: 900, color: '#fde047', marginBottom: 10 }}>
                  {c.icon || '💡'} {c.title}
                </div>
                <div style={{ fontSize: 31, fontWeight: 600, lineHeight: 1.42, color: '#f1f5f9' }}>
                  <MathText text={c.body} />
                </div>
              </div>
            );
          })}
        </div>

        {slide.visual?.type === 'chart' && <AnimatedChart visual={slide.visual} />}
        {slide.visual?.type === 'sketch' && <AnimatedSketch visual={slide.visual} />}
      </div>

      <div>
        {slide.caption && (
          <div style={{ background: 'rgba(4,8,20,0.92)', border: '2px solid rgba(250,204,21,0.8)', borderRadius: 22, padding: '18px 22px', textAlign: 'center', fontSize: 27, fontWeight: 800, color: '#facc15' }}>
            {slide.caption}
          </div>
        )}
        <div style={{ marginTop: 14, background: 'rgba(255,255,255,0.96)', color: '#0f172a', borderRadius: 18, padding: '14px 20px', display: 'flex', justifyContent: 'space-between', fontSize: 21, fontWeight: 900 }}>
          <span>📱 Mahesh I.E.S. Academy App</span>
          <span style={{ color: '#1d4ed8' }}>4,400+ PYQs &amp; E-Notes</span>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
          {Array.from({ length: totalSlides }).map((_, i) => (
            <div key={i} style={{ width: 30, height: 8, borderRadius: 999, background: i === idx ? '#facc15' : 'rgba(255,255,255,0.22)' }} />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const ConceptShort: React.FC<ConceptShortProps> = ({
  trackBadge,
  trackKey,
  topic,
  durations,
  slides,
  audioFile,
}) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      {audioFile ? <Audio src={staticFile(audioFile)} /> : null}
      <Series>
        {slides.map((slide, idx) => {
          const durSec = durations[idx] ?? 5;
          const frames = Math.max(15, Math.round(durSec * fps));
          return (
            <Series.Sequence key={idx} durationInFrames={frames}>
              <AnimatedSlide
                slide={slide}
                idx={idx}
                totalSlides={slides.length}
                trackBadge={trackBadge}
                trackKey={trackKey}
                topic={topic}
              />
            </Series.Sequence>
          );
        })}
      </Series>
    </AbsoluteFill>
  );
};
