import type { CardView, Rank, Suit } from '@cameo/shared';

const SUIT_SYMBOL: Record<Suit, string> = {
  S: '\u2660', // ♠
  H: '\u2665', // ♥
  D: '\u2666', // ♦
  C: '\u2663', // ♣
  NONE: '\u2605', // ★
};

// Filled chess glyphs stand in for the court figures (knave/queen/king).
const COURT_GLYPH: Record<'J' | 'Q' | 'K', string> = {
  J: '\u265E', // ♞ knight -> knave/jack
  Q: '\u265B', // ♛ queen
  K: '\u265A', // ♚ king
};

function isRed(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

export function rankLabel(rank: Rank): string {
  return rank === 'JOKER' ? 'JKR' : rank;
}

type Pt = { x: number; y: number };

// Classic French-deck pip layouts. x in {28,50,72}%, y as a fraction (0..1).
const PIP_LAYOUTS: Record<string, Pt[]> = {
  '2': [{ x: 50, y: 0.14 }, { x: 50, y: 0.86 }],
  '3': [{ x: 50, y: 0.14 }, { x: 50, y: 0.5 }, { x: 50, y: 0.86 }],
  '4': [
    { x: 28, y: 0.14 }, { x: 72, y: 0.14 },
    { x: 28, y: 0.86 }, { x: 72, y: 0.86 },
  ],
  '5': [
    { x: 28, y: 0.14 }, { x: 72, y: 0.14 },
    { x: 50, y: 0.5 },
    { x: 28, y: 0.86 }, { x: 72, y: 0.86 },
  ],
  '6': [
    { x: 28, y: 0.14 }, { x: 72, y: 0.14 },
    { x: 28, y: 0.5 }, { x: 72, y: 0.5 },
    { x: 28, y: 0.86 }, { x: 72, y: 0.86 },
  ],
  '7': [
    { x: 28, y: 0.14 }, { x: 72, y: 0.14 },
    { x: 50, y: 0.32 },
    { x: 28, y: 0.5 }, { x: 72, y: 0.5 },
    { x: 28, y: 0.86 }, { x: 72, y: 0.86 },
  ],
  '8': [
    { x: 28, y: 0.14 }, { x: 72, y: 0.14 },
    { x: 50, y: 0.32 },
    { x: 28, y: 0.5 }, { x: 72, y: 0.5 },
    { x: 50, y: 0.68 },
    { x: 28, y: 0.86 }, { x: 72, y: 0.86 },
  ],
  '9': [
    { x: 28, y: 0.13 }, { x: 72, y: 0.13 },
    { x: 28, y: 0.37 }, { x: 72, y: 0.37 },
    { x: 50, y: 0.5 },
    { x: 28, y: 0.63 }, { x: 72, y: 0.63 },
    { x: 28, y: 0.87 }, { x: 72, y: 0.87 },
  ],
  '10': [
    { x: 28, y: 0.13 }, { x: 72, y: 0.13 },
    { x: 50, y: 0.28 },
    { x: 28, y: 0.37 }, { x: 72, y: 0.37 },
    { x: 28, y: 0.63 }, { x: 72, y: 0.63 },
    { x: 50, y: 0.72 },
    { x: 28, y: 0.87 }, { x: 72, y: 0.87 },
  ],
};

interface SizeSpec {
  card: string;
  index: string; // corner rank text
  indexSuit: string; // corner suit text
  pip: string; // number pip glyph
  pipArea: string; // absolute inset for the pip field
  ace: string; // central ace pip
  face: string; // court glyph
  faceFrame: string;
}

const SIZES: Record<'sm' | 'md' | 'lg', SizeSpec> = {
  sm: {
    card: 'h-16 w-12',
    index: 'text-[9px] leading-none',
    indexSuit: 'text-[8px] leading-none',
    pip: 'text-[10px] leading-none',
    pipArea: 'left-1 right-1 top-4 bottom-4',
    ace: 'text-xl',
    face: 'text-2xl',
    faceFrame: 'inset-3',
  },
  md: {
    card: 'h-24 w-16',
    index: 'text-xs leading-none',
    indexSuit: 'text-[11px] leading-none',
    pip: 'text-base leading-none',
    pipArea: 'left-1.5 right-1.5 top-5 bottom-5',
    ace: 'text-4xl',
    face: 'text-4xl',
    faceFrame: 'inset-4',
  },
  lg: {
    card: 'h-32 w-24',
    index: 'text-lg leading-none',
    indexSuit: 'text-base leading-none',
    pip: 'text-2xl leading-none',
    pipArea: 'left-2 right-2 top-7 bottom-7',
    ace: 'text-6xl',
    face: 'text-6xl',
    faceFrame: 'inset-5',
  },
};

interface CardProps {
  card?: CardView | null;
  faceDown?: boolean;
  size?: 'sm' | 'md' | 'lg';
  selected?: boolean;
  disabled?: boolean;
  highlight?: boolean;
  onClick?: () => void;
  label?: string;
}

function CornerIndex({
  rank,
  suit,
  spec,
  bottom,
}: {
  rank: Rank;
  suit: Suit;
  spec: SizeSpec;
  bottom?: boolean;
}) {
  return (
    <div
      className={`absolute flex flex-col items-center font-bold ${
        bottom ? 'bottom-0.5 right-0.5 rotate-180' : 'top-0.5 left-0.5'
      }`}
    >
      <span className={spec.index}>{rankLabel(rank)}</span>
      {rank !== 'JOKER' && <span className={spec.indexSuit}>{SUIT_SYMBOL[suit]}</span>}
    </div>
  );
}

export function Card({
  card,
  faceDown,
  size = 'md',
  selected,
  disabled,
  highlight,
  onClick,
  label,
}: CardProps) {
  const spec = SIZES[size];
  const clickable = !!onClick && !disabled;
  const base = `relative overflow-hidden rounded-lg border shadow-card select-none ${spec.card}`;
  const interactive = clickable
    ? 'cursor-pointer transition hover:-translate-y-1'
    : 'cursor-default';
  const ring = selected ? 'ring-4 ring-yellow-400' : highlight ? 'ring-4 ring-sky-400' : '';

  if (faceDown || !card) {
    return (
      <button
        type="button"
        disabled={!clickable}
        onClick={onClick}
        className={`${base} ${interactive} ${ring} border-white/20`}
      >
        {/* Classic patterned back */}
        <div className="absolute inset-0 bg-gradient-to-br from-rose-800 to-rose-950" />
        <div className="absolute inset-1 rounded-md border border-white/25 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.12)_0,rgba(255,255,255,0.12)_2px,transparent_2px,transparent_6px),repeating-linear-gradient(-45deg,rgba(255,255,255,0.12)_0,rgba(255,255,255,0.12)_2px,transparent_2px,transparent_6px)]" />
        <div className="absolute inset-0 grid place-items-center">
          <span className="text-white/80" style={{ fontSize: size === 'sm' ? 12 : 18 }}>
            {'\u2660\u2663'}
          </span>
        </div>
        {label && (
          <span className="absolute bottom-0.5 w-full text-center text-[10px] font-semibold text-white drop-shadow">
            {label}
          </span>
        )}
      </button>
    );
  }

  const isJoker = card.rank === 'JOKER';
  const red = isRed(card.suit);
  const colorClass = isJoker ? 'text-fuchsia-700' : red ? 'text-rose-600' : 'text-slate-900';

  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={onClick}
      className={`${base} ${interactive} ${ring} animate-flipIn border-slate-300 bg-white ${colorClass}`}
    >
      {isJoker ? (
        <JokerFace spec={spec} />
      ) : (
        <>
          <CornerIndex rank={card.rank} suit={card.suit} spec={spec} />
          <CornerIndex rank={card.rank} suit={card.suit} spec={spec} bottom />
          {card.rank === 'A' ? (
            <div className="absolute inset-0 grid place-items-center">
              <span className={spec.ace}>{SUIT_SYMBOL[card.suit]}</span>
            </div>
          ) : (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') ? (
            <CourtFace rank={card.rank} suit={card.suit} spec={spec} />
          ) : (
            <div className={`absolute ${spec.pipArea}`}>
              {(PIP_LAYOUTS[card.rank] ?? []).map((p, i) => (
                <span
                  key={i}
                  className={`absolute ${spec.pip}`}
                  style={{
                    left: `${p.x}%`,
                    top: `${p.y * 100}%`,
                    transform: `translate(-50%, -50%) ${p.y > 0.5 ? 'rotate(180deg)' : ''}`,
                  }}
                >
                  {SUIT_SYMBOL[card.suit]}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </button>
  );
}

function CourtFace({ rank, suit, spec }: { rank: 'J' | 'Q' | 'K'; suit: Suit; spec: SizeSpec }) {
  return (
    <div
      className={`absolute ${spec.faceFrame} grid place-items-center rounded-sm border-2 border-black/20`}
      style={{ background: 'linear-gradient(135deg, rgba(0,0,0,0.04), rgba(0,0,0,0.10))' }}
    >
      <span className={`${spec.indexSuit} absolute left-0.5 top-0.5`}>{SUIT_SYMBOL[suit]}</span>
      <span className={`${spec.indexSuit} absolute bottom-0.5 right-0.5 rotate-180`}>
        {SUIT_SYMBOL[suit]}
      </span>
      <span className={spec.face} style={{ lineHeight: 1 }}>
        {COURT_GLYPH[rank]}
      </span>
    </div>
  );
}

function JokerFace({ spec }: { spec: SizeSpec }) {
  return (
    <>
      <div className="absolute left-0.5 top-0.5 flex flex-col items-center font-bold text-fuchsia-700">
        <span className={spec.index}>JKR</span>
        <span className={spec.indexSuit}>{'\u2605'}</span>
      </div>
      <div className="absolute bottom-0.5 right-0.5 flex rotate-180 flex-col items-center font-bold text-fuchsia-700">
        <span className={spec.index}>JKR</span>
        <span className={spec.indexSuit}>{'\u2605'}</span>
      </div>
      <div className="absolute inset-0 grid place-items-center">
        <div className="flex flex-col items-center leading-none text-fuchsia-700">
          <span className={spec.face}>{'\u265F'}</span>
          <span className={`${spec.indexSuit} font-black tracking-widest`}>JOKER</span>
        </div>
      </div>
    </>
  );
}
