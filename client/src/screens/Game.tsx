import { useEffect, useRef, useState } from 'react';
import type { CardView } from '@cameo/shared';
import { useGame } from '../hooks/useGame';
import { Card } from '../components/Card';
import { OpponentSeat } from '../components/OpponentSeat';
import { ReactionOverlay } from '../components/ReactionOverlay';
import { PowerModal } from '../components/PowerModal';
import { RevealModal } from '../components/RevealModal';
import { Showdown } from './Showdown';

export function Game() {
  const { view, reveal, sendAction, clearReveal } = useGame();
  const [selected, setSelected] = useState<number[]>([]);

  const turnStep = view?.turnStep ?? null;
  const pendingId = view?.pendingPick?.card.id ?? null;

  // Reset the hand selection whenever the turn context changes.
  useEffect(() => {
    setSelected([]);
  }, [turnStep, pendingId, view?.currentPlayerId]);

  if (!view) return null;

  if (view.phase === 'PEEK') return <PeekPhase />;

  const isMe = view.you.isCurrent;
  const legal = view.legalActions;
  const inReaction = !!view.reaction;
  const currentName =
    view.currentPlayerId === view.you.id
      ? 'You'
      : view.opponents.find((o) => o.id === view.currentPlayerId)?.name ?? '—';

  const toggle = (i: number) =>
    setSelected((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));

  const act = (payload: Parameters<typeof sendAction>[0]) => {
    sendAction(payload);
    setSelected([]);
  };

  const showPowerModal = isMe && turnStep === 'POWER_TARGET' && !!view.pendingPower && !inReaction;

  return (
    <div className="mx-auto min-h-screen max-w-5xl p-3 sm:p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/30 px-4 py-2">
        <div className="text-sm">
          <span className="font-black text-emerald-300">Cameo</span>
          <span className="ml-3 text-white/60">Round {view.round}</span>
        </div>
        <div className="text-sm">
          Turn:{' '}
          <span className={isMe ? 'font-bold text-yellow-300' : 'font-semibold text-white'}>
            {currentName}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs text-white/60">
          {view.config.wrongCameoPenalty && <span title="Wrong Cameo penalty on">+5 rule</span>}
          {view.cameo && (
            <span className="rounded bg-rose-500/30 px-2 py-0.5 text-rose-200">
              Cameo by {view.cameo.callerId === view.you.id ? 'You' : view.cameo.callerName}
            </span>
          )}
        </div>
      </div>

      {/* Opponents */}
      <div className="mb-6 flex flex-wrap justify-center gap-3">
        {view.opponents.map((o) => (
          <OpponentSeat key={o.id} opponent={o} />
        ))}
      </div>

      {/* Table center */}
      <div className="mb-6 flex items-center justify-center gap-8">
        <div className="text-center">
          <Card
            faceDown
            size="lg"
            label={`${view.drawCount}`}
            disabled={!(isMe && turnStep === 'PICK' && !inReaction)}
            onClick={
              isMe && turnStep === 'PICK' && !inReaction
                ? () => act({ type: 'PICK', source: 'draw' })
                : undefined
            }
          />
          <div className="mt-1 text-xs text-white/60">Draw ({view.drawCount})</div>
        </div>

        <div className="text-center">
          <Card
            card={view.discardTop}
            faceDown={!view.discardTop}
            size="lg"
            disabled={!(isMe && turnStep === 'PICK' && !inReaction && !!view.discardTop)}
            onClick={
              isMe && turnStep === 'PICK' && !inReaction && view.discardTop
                ? () => act({ type: 'PICK', source: 'discard' })
                : undefined
            }
          />
          <div className="mt-1 text-xs text-white/60">Discard ({view.discardCount})</div>
        </div>

        {view.pendingPick && (
          <div className="text-center">
            <Card card={view.pendingPick.card} size="lg" highlight />
            <div className="mt-1 text-xs text-yellow-300">
              Picked ({view.pendingPick.source})
            </div>
          </div>
        )}
      </div>

      {/* Your hand */}
      <div className="rounded-2xl bg-black/25 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">
            Your hand
            {view.you.isCameoCaller && <span className="ml-2 text-rose-300">· you called Cameo</span>}
          </h2>
          <div className="text-sm text-white/70">
            {view.you.hand.some((s) => s.known) ? (
              <>
                Total: <span className="font-bold text-emerald-300">{view.you.knownTotal}</span>
              </>
            ) : (
              <>
                {view.you.hand.length} cards ·{' '}
                <span className="text-white/50">hidden — remember them!</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {view.you.hand.map((slot, i) => {
            const selectable = isMe && turnStep === 'RESOLVE' && !inReaction;
            return (
              <Card
                key={i}
                card={slot.card}
                faceDown={!slot.known}
                size="lg"
                label={`#${i + 1}`}
                selected={selected.includes(i)}
                disabled={!selectable}
                onClick={selectable ? () => toggle(i) : undefined}
              />
            );
          })}
          {view.you.hand.length === 0 && (
            <div className="py-8 text-emerald-300">Empty hand — total 0!</div>
          )}
        </div>

        {/* Action panel */}
        <div className="mt-4 min-h-[3rem]">
          <ActionPanel
            isMe={isMe}
            inReaction={inReaction}
            turnStep={turnStep}
            legal={legal}
            selected={selected}
            pendingSource={view.pendingPick?.source ?? null}
            pendingRank={view.pendingPick?.card.rank ?? null}
            cameoAvailable={view.cameoAvailableToYou}
            currentName={currentName}
            onAct={act}
          />
        </div>
      </div>

      {inReaction && <ReactionOverlay view={view} onReact={(slot) => sendAction({ type: 'REACT', slot })} />}
      {showPowerModal && (
        <PowerModal
          view={view}
          onSubmit={(payload) => act({ type: 'POWER_TARGET', ...payload })}
        />
      )}
      {reveal && <RevealModal reveal={reveal} onClose={clearReveal} />}
      {view.phase === 'SHOWDOWN' && <Showdown />}
    </div>
  );
}

interface ActionPanelProps {
  isMe: boolean;
  inReaction: boolean;
  turnStep: string | null;
  legal: string[];
  selected: number[];
  pendingSource: string | null;
  pendingRank: string | null;
  cameoAvailable: boolean;
  currentName: string;
  onAct: (payload: any) => void;
}

function ActionPanel({
  isMe,
  inReaction,
  turnStep,
  legal,
  selected,
  pendingRank,
  cameoAvailable,
  currentName,
  onAct,
}: ActionPanelProps) {
  if (inReaction) {
    return <div className="text-center text-sm text-white/60">Reaction window open…</div>;
  }
  if (!isMe) {
    return (
      <div className="text-center text-sm text-white/60">Waiting for {currentName} to play…</div>
    );
  }

  if (turnStep === 'PICK') {
    return (
      <div className="flex flex-wrap justify-center gap-2 text-sm">
        <span className="self-center text-white/60">
          Your turn — draw a card or take the discard.
        </span>
        <button className="btn-primary" onClick={() => onAct({ type: 'PICK', source: 'draw' })}>
          Draw
        </button>
        <button
          className="btn-secondary"
          disabled={!legal.includes('PICK')}
          onClick={() => onAct({ type: 'PICK', source: 'discard' })}
        >
          Take discard
        </button>
      </div>
    );
  }

  if (turnStep === 'RESOLVE') {
    return (
      <div className="space-y-2">
        <div className="text-center text-sm text-white/70">
          Select hand card(s), then Replace (1) or Match (all same rank as your {pendingRank}). Or
          Reject / use Power.
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            className="btn-primary"
            disabled={selected.length !== 1}
            onClick={() => onAct({ type: 'REPLACE', slot: selected[0] })}
          >
            Replace (#{selected.length === 1 ? selected[0] + 1 : '?'})
          </button>
          <button
            className="btn-secondary"
            disabled={selected.length < 1}
            onClick={() => onAct({ type: 'MATCH', slots: selected })}
          >
            Match {pendingRank} ({selected.length})
          </button>
          <button className="btn-secondary" onClick={() => onAct({ type: 'REJECT' })}>
            Reject
          </button>
          {legal.includes('POWER') && (
            <button className="btn-danger" onClick={() => onAct({ type: 'POWER' })}>
              Use {pendingRank} power
            </button>
          )}
        </div>
      </div>
    );
  }

  if (turnStep === 'CAMEO_OPT') {
    return (
      <div className="flex flex-wrap justify-center gap-2">
        {cameoAvailable && (
          <button className="btn-danger" onClick={() => onAct({ type: 'CALL_CAMEO' })}>
            Call Cameo!
          </button>
        )}
        <button className="btn-primary" onClick={() => onAct({ type: 'END_TURN' })}>
          End turn
        </button>
      </div>
    );
  }

  if (turnStep === 'POWER_TARGET') {
    return <div className="text-center text-sm text-white/60">Choose your power target…</div>;
  }

  return null;
}

const PEEK_FLASH_MS = 4000;

function PeekPhase() {
  const { view, sendAction } = useGame();
  const [flash, setFlash] = useState<{ slot: number; card: CardView } | null>(null);
  const prevSlots = useRef<number[]>([]);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const revealed = view?.peek?.revealed ?? [];
  const revealedKey = revealed.map((r) => r.slot).join(',');

  // When the server reports a newly peeked slot, flash it briefly then hide it.
  useEffect(() => {
    const newOne = revealed.find((r) => !prevSlots.current.includes(r.slot));
    prevSlots.current = revealed.map((r) => r.slot);
    if (newOne) {
      setFlash(newOne);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlash(null), PEEK_FLASH_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealedKey]);

  if (!view || !view.peek) return null;
  const { peek } = view;
  const peekedSlots = revealed.map((r) => r.slot);

  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="panel text-center">
        <h1 className="mb-1 text-2xl font-black text-emerald-300">Peek phase</h1>
        <p className="mb-1 text-white/60">
          {peek.done
            ? 'Waiting for everyone to finish peeking…'
            : `Tap ${peek.remaining} card${peek.remaining === 1 ? '' : 's'} to peek (${peek.remaining} left).`}
        </p>
        <p className="mb-4 text-xs text-white/40">
          Each card flips up for a few seconds — memorize it and its position. After that it stays
          hidden for the whole round.
        </p>

        <div className="mb-6 flex flex-wrap justify-center gap-3">
          {view.you.hand.map((_, i) => {
            const showing = flash?.slot === i;
            const already = peekedSlots.includes(i);
            const canPeek = !peek.done && !already && peek.remaining > 0;
            return (
              <Card
                key={i}
                card={showing ? flash!.card : undefined}
                faceDown={!showing}
                size="lg"
                label={already ? `#${i + 1} ✓` : `#${i + 1}`}
                highlight={showing}
                disabled={!canPeek}
                onClick={canPeek ? () => sendAction({ type: 'PEEK', slot: i }) : undefined}
              />
            );
          })}
        </div>

        {!peek.done && (
          <button className="btn-primary" onClick={() => sendAction({ type: 'PEEK_COMPLETE' })}>
            Done peeking
          </button>
        )}
      </div>
    </div>
  );
}
