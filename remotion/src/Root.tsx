import React from 'react';
import { Composition } from 'remotion';
import { ConceptShort, ConceptShortProps } from './ConceptShort';

const DEFAULT_PROPS: ConceptShortProps = {
  trackBadge: 'CONCEPT REEL • CIVIL',
  trackKey: 'civil',
  topic: 'Bending Stress & Stress-Strain Curve',
  durations: [5, 5],
  slides: [
    {
      stage: '01 • FORMULA',
      headline: 'The Flexure Formula',
      subhead: 'Pure Bending Equation',
      cards: [
        { icon: '📐', title: 'Master Equation', body: '$$\\frac{M}{I} = \\frac{\\sigma}{y} = \\frac{E}{R}$$' },
      ],
      caption: 'Always measure y from Neutral Axis!',
    },
    {
      stage: '02 • CURVE',
      headline: 'Mild Steel Stress-Strain',
      subhead: 'Yield & Ultimate Points',
      cards: [
        { icon: '📊', title: 'Key Points', body: '$\\sigma_y = 250\\text{ MPa}$, $\\sigma_u = 410\\text{ MPa}$' },
      ],
      visual: {
        type: 'chart',
        title: 'Stress vs Strain (MPa)',
        labels: ['0', 'εy', 'εsh', 'εu'],
        data: [0, 250, 255, 410],
      },
      caption: 'Animated chart drawing frame-by-frame!',
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ConceptShort"
      component={ConceptShort as unknown as React.FC<Record<string, unknown>>}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={DEFAULT_PROPS as unknown as Record<string, unknown>}
      calculateMetadata={({ props }) => {
        const durs = (props as unknown as ConceptShortProps).durations || [10];
        const totalSec = durs.reduce((a, b) => a + b, 0);
        return {
          durationInFrames: Math.max(30, Math.round(totalSec * 30)),
        };
      }}
    />
  );
};
