import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Lightbulb, RotateCcw, SkipForward, Undo2, Check } from 'lucide-react';
import {
  applyOperator,
  buildCombinedExpr,
  createInitialTiles,
  Difficulty,
  findNextStepHint,
  formatFraction,
  fractionToDecimalHint,
  HintRecommendation,
  isInteger,
  isTen,
  MergeStep,
  Operator,
  TileNode,
} from '../utils/make10';
import { soundFX } from '../utils/sound';

interface GameBoardProps {
  initialDigits: number[];
  puzzleTier: Difficulty;
  puzzleKey: string | number;
  onSolved: (solutionExpr: string, usedHint: boolean) => void;
  onNextPuzzle: () => void;
  onSkip?: () => void;
  nextButtonLabel?: string;
  autoAdvanceMs?: number;
}

const OPERATORS: { op: Operator; label: string; keyHint: string }[] = [
  { op: '+', label: '＋', keyHint: '+' },
  { op: '-', label: '−', keyHint: '-' },
  { op: '×', label: '×', keyHint: '*' },
  { op: '÷', label: '÷', keyHint: '/' },
];

const TIER_LABELS: Record<Difficulty, string> = {
  super_easy: '超やさしい',
  easy: 'やさしい',
  normal: 'ふつう',
  hard: 'むずかしい',
  oni: '鬼',
};

const CONFETTI_PARTICLES: {
  tx: string;
  ty: string;
  rot: string;
  color: string;
  w: string;
  h: string;
  delay: string;
}[] = [
  { tx: '-165px', ty: '-95px', rot: '-210deg', color: '#0ea5e9', w: '10px', h: '6px', delay: '0ms' },
  { tx: '-130px', ty: '-125px', rot: '160deg', color: '#2563eb', w: '8px', h: '8px', delay: '20ms' },
  { tx: '-85px', ty: '-140px', rot: '-140deg', color: '#38bdf8', w: '12px', h: '5px', delay: '10ms' },
  { tx: '-35px', ty: '-148px', rot: '220deg', color: '#f59e0b', w: '8px', h: '8px', delay: '30ms' },
  { tx: '25px', ty: '-150px', rot: '-180deg', color: '#14b8a6', w: '11px', h: '6px', delay: '0ms' },
  { tx: '80px', ty: '-138px', rot: '190deg', color: '#0ea5e9', w: '9px', h: '9px', delay: '25ms' },
  { tx: '132px', ty: '-120px', rot: '-240deg', color: '#2563eb', w: '12px', h: '6px', delay: '15ms' },
  { tx: '170px', ty: '-85px', rot: '150deg', color: '#38bdf8', w: '8px', h: '8px', delay: '35ms' },
  { tx: '-190px', ty: '-25px', rot: '180deg', color: '#14b8a6', w: '11px', h: '5px', delay: '15ms' },
  { tx: '-175px', ty: '45px', rot: '-160deg', color: '#f59e0b', w: '8px', h: '8px', delay: '40ms' },
  { tx: '-125px', ty: '95px', rot: '210deg', color: '#0ea5e9', w: '10px', h: '6px', delay: '20ms' },
  { tx: '-60px', ty: '115px', rot: '-190deg', color: '#2563eb', w: '8px', h: '8px', delay: '35ms' },
  { tx: '60px', ty: '115px', rot: '170deg', color: '#38bdf8', w: '12px', h: '6px', delay: '25ms' },
  { tx: '125px', ty: '95px', rot: '-210deg', color: '#14b8a6', w: '8px', h: '8px', delay: '10ms' },
  { tx: '175px', ty: '40px', rot: '230deg', color: '#0ea5e9', w: '11px', h: '5px', delay: '30ms' },
  { tx: '192px', ty: '-25px', rot: '-150deg', color: '#f59e0b', w: '8px', h: '8px', delay: '20ms' },
  { tx: '-95px', ty: '-70px', rot: '140deg', color: '#bae6fd', w: '7px', h: '7px', delay: '45ms' },
  { tx: '95px', ty: '-70px', rot: '-140deg', color: '#bae6fd', w: '7px', h: '7px', delay: '45ms' },
  { tx: '-145px', ty: '15px', rot: '260deg', color: '#60a5fa', w: '9px', h: '5px', delay: '50ms' },
  { tx: '145px', ty: '15px', rot: '-260deg', color: '#60a5fa', w: '9px', h: '5px', delay: '50ms' },
];

export const GameBoard: React.FC<GameBoardProps> = ({
  initialDigits,
  puzzleTier,
  puzzleKey,
  onSolved,
  onNextPuzzle,
  onSkip,
  nextButtonLabel = '次の問題へ',
  autoAdvanceMs,
}) => {
  const [tiles, setTiles] = useState<TileNode[]>(() => createInitialTiles(initialDigits));
  const [history, setHistory] = useState<{ tiles: TileNode[]; steps: MergeStep[] }[]>([]);
  const [steps, setSteps] = useState<MergeStep[]>([]);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [selectedOp, setSelectedOp] = useState<Operator | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeTileId, setShakeTileId] = useState<string | null>(null);
  const [newestTileId, setNewestTileId] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [hintData, setHintData] = useState<HintRecommendation | null>(null);
  const [usedHintThisPuzzle, setUsedHintThisPuzzle] = useState(false);
  const [solvedExpr, setSolvedExpr] = useState<string | null>(null);

  // Reset board cleanly whenever puzzleKey changes
  useEffect(() => {
    setTiles(createInitialTiles(initialDigits));
    setHistory([]);
    setSteps([]);
    setSelectedTileId(null);
    setSelectedOp(null);
    setErrorMsg(null);
    setShakeTileId(null);
    setNewestTileId(null);
    setHintLevel(0);
    setHintData(null);
    setUsedHintThisPuzzle(false);
    setSolvedExpr(null);
  }, [puzzleKey, initialDigits]);

  // Optional auto-advance (used in Time Attack)
  useEffect(() => {
    if (!solvedExpr || !autoAdvanceMs) return;
    const timer = window.setTimeout(() => {
      onNextPuzzle();
    }, autoAdvanceMs);
    return () => window.clearTimeout(timer);
  }, [solvedExpr, autoAdvanceMs, onNextPuzzle]);

  const executeMerge = useCallback(
    (tileA: TileNode, op: Operator, tileB: TileNode) => {
      const result = applyOperator(tileA.value, op, tileB.value);
      if (!result) {
        soundFX.error();
        setErrorMsg('0で割ることはできません');
        setShakeTileId(tileB.id);
        window.setTimeout(() => setShakeTileId(null), 260);
        setSelectedOp(null);
        return;
      }

      const combinedExpr = buildCombinedExpr(
        tileA.expr,
        tileA.opCount,
        op,
        tileB.expr,
        tileB.opCount
      );

      const newTileId = `merged-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const mergedTile: TileNode = {
        id: newTileId,
        value: result,
        expr: combinedExpr,
        opCount: tileA.opCount + tileB.opCount + 1,
        usedFraction: tileA.usedFraction || tileB.usedFraction || !isInteger(result),
        usedNegative: tileA.usedNegative || tileB.usedNegative || result.num < 0,
      };

      const nextTiles: TileNode[] = [];
      for (const t of tiles) {
        if (t.id === tileA.id) continue;
        if (t.id === tileB.id) {
          nextTiles.push(mergedTile);
        } else {
          nextTiles.push(t);
        }
      }

      const step: MergeStep = {
        leftExpr: formatFraction(tileA.value),
        op,
        rightExpr: formatFraction(tileB.value),
        resultValue: result,
        resultExpr: formatFraction(result),
      };

      setHistory((prev) => [...prev, { tiles, steps }]);
      setTiles(nextTiles);
      setSteps((prev) => [...prev, step]);
      setSelectedTileId(null);
      setSelectedOp(null);
      setErrorMsg(null);
      setNewestTileId(newTileId);
      setHintLevel(0);
      setHintData(null);

      if (nextTiles.length === 1) {
        if (isTen(nextTiles[0].value)) {
          soundFX.win();
          const finalEquation = `${nextTiles[0].expr} = 10`;
          setSolvedExpr(finalEquation);
          onSolved(finalEquation, usedHintThisPuzzle);
        } else {
          soundFX.merge();
          setErrorMsg(
            `合計が ${formatFraction(nextTiles[0].value)} になりました。「もどす」で戻って調整できます。`
          );
        }
      } else {
        soundFX.merge();
      }
    },
    [tiles, steps, onSolved, usedHintThisPuzzle]
  );

  const handleTileClick = useCallback(
    (tile: TileNode) => {
      if (solvedExpr) return;
      setErrorMsg(null);

      if (!selectedTileId) {
        soundFX.select();
        setSelectedTileId(tile.id);
        return;
      }

      if (selectedTileId === tile.id) {
        soundFX.select();
        setSelectedTileId(null);
        return;
      }

      const tileA = tiles.find((t) => t.id === selectedTileId);
      if (!tileA) {
        setSelectedTileId(tile.id);
        return;
      }

      if (selectedOp) {
        executeMerge(tileA, selectedOp, tile);
      } else {
        soundFX.select();
        setSelectedTileId(tile.id);
      }
    },
    [solvedExpr, selectedTileId, selectedOp, tiles, executeMerge]
  );

  const handleOpClick = useCallback(
    (op: Operator) => {
      if (solvedExpr || tiles.length <= 1) return;
      soundFX.operator();
      setErrorMsg(null);
      setSelectedOp((prev) => (prev === op ? null : op));
    },
    [solvedExpr, tiles.length]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || solvedExpr) return;
    soundFX.undo();
    const last = history[history.length - 1];
    setTiles(last.tiles);
    setSteps(last.steps);
    setHistory((prev) => prev.slice(0, -1));
    setSelectedTileId(null);
    setSelectedOp(null);
    setErrorMsg(null);
    setHintLevel(0);
    setHintData(null);
  }, [history, solvedExpr]);

  const handleReset = useCallback(() => {
    if ((history.length === 0 && !selectedTileId && !selectedOp) || solvedExpr) return;
    soundFX.undo();
    setTiles(createInitialTiles(initialDigits));
    setHistory([]);
    setSteps([]);
    setSelectedTileId(null);
    setSelectedOp(null);
    setErrorMsg(null);
    setHintLevel(0);
    setHintData(null);
  }, [history.length, selectedTileId, selectedOp, solvedExpr, initialDigits]);

  const handleHint = useCallback(() => {
    if (solvedExpr) return;
    soundFX.hint();
    setUsedHintThisPuzzle(true);
    setErrorMsg(null);

    if (hintLevel === 0) {
      const rec = findNextStepHint(tiles);
      setHintData(rec);
      setHintLevel(1);
    } else if (hintLevel === 1) {
      if (hintData && hintData.solvable) {
        setHintLevel(2);
      } else {
        // Compute full answer from initial digits
        const initialRec = findNextStepHint(createInitialTiles(initialDigits));
        setHintData(initialRec);
        setHintLevel(2);
      }
    }
  }, [solvedExpr, hintLevel, tiles, hintData, initialDigits]);

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (solvedExpr) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onNextPuzzle();
        }
        return;
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleOpClick('+');
      } else if (e.key === '-') {
        e.preventDefault();
        handleOpClick('-');
      } else if (e.key === '*' || e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleOpClick('×');
      } else if (e.key === '/') {
        e.preventDefault();
        handleOpClick('÷');
      } else if (e.key === 'Backspace' || e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleReset();
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        handleHint();
      } else if (/^[0-9]$/.test(e.key)) {
        const digit = Number(e.key);
        const matchingTiles = tiles.filter(
          (t) => t.value.den === 1 && t.value.num === digit && t.id !== selectedTileId
        );
        if (matchingTiles.length > 0) {
          e.preventDefault();
          handleTileClick(matchingTiles[0]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    solvedExpr,
    onNextPuzzle,
    handleOpClick,
    handleUndo,
    handleReset,
    handleHint,
    tiles,
    selectedTileId,
    handleTileClick,
  ]);

  const selectedTile = tiles.find((t) => t.id === selectedTileId) ?? null;

  const getGuideText = (): string => {
    if (solvedExpr) return `完成: ${solvedExpr}`;
    if (errorMsg) return errorMsg;
    if (selectedTile && selectedOp) {
      return `${formatFraction(selectedTile.value)} ${selectedOp} … 2つ目の数字を選んでください`;
    }
    if (selectedTile) {
      return `${formatFraction(selectedTile.value)} を選択中 · 演算子（＋ − × ÷）を選んでください`;
    }
    if (selectedOp) {
      return `演算子「${selectedOp}」を選択中 · 1つ目の数字を選んでください`;
    }
    return '数字を2つ選んで演算子でつなぎ、最終的に 10 を作ってください';
  };

  return (
    <div className="relative overflow-hidden w-full max-w-2xl mx-auto bg-white border border-sky-200 rounded-2xl p-6 sm:p-8 shadow-sm shadow-sky-900/5">
      {/* Quiet top status line (zero static pills) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-sky-100">
        <div className="flex items-center gap-2.5 text-sm text-sky-900/75">
          <span>
            難易度:{' '}
            <strong
              className={`font-semibold ${
                puzzleTier === 'oni' ? 'text-rose-700' : 'text-sky-950'
              }`}
            >
              {TIER_LABELS[puzzleTier]}
            </strong>
          </span>
          <span aria-hidden="true" className="text-sky-300">
            ·
          </span>
          <span className="font-mono-tabular">手数 {steps.length} / 3</span>
        </div>
        <div className="text-xs text-sky-700/65 hidden sm:block">
          キー操作: 数字 · + − * / · Z(もどす) · R(やり直す)
        </div>
      </div>

      {/* Step Trail & Live Guide */}
      <div className="mt-5 min-h-[68px] flex flex-col justify-center">
        {steps.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-2.5 text-sm font-mono-tabular text-sky-900/80">
            {steps.map((s, idx) => (
              <span key={idx} className="inline-flex items-center gap-1.5">
                <span className="text-sky-500 text-xs">{idx + 1}.</span>
                <span>
                  {s.leftExpr} {s.op} {s.rightExpr} ={' '}
                  <strong className="text-sky-950">{s.resultExpr}</strong>
                </span>
                {idx < steps.length - 1 && (
                  <span aria-hidden="true" className="text-sky-300 ml-1">
                    /
                  </span>
                )}
              </span>
            ))}
          </div>
        )}
        <p
          className={`text-sm leading-relaxed ${
            solvedExpr
              ? 'text-teal-700 font-semibold'
              : errorMsg
              ? 'text-rose-600 font-medium'
              : 'text-sky-800/75'
          }`}
        >
          {getGuideText()}
        </p>
      </div>

      {/* Tactile Number Tiles */}
      <div className="relative mt-5">
        {solvedExpr && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center z-20"
          >
            {/* Dual expanding sky-blue shockwave rings */}
            <span className="absolute w-32 h-32 rounded-full border-4 border-sky-400/70 animate-victory-ring" />
            <span className="absolute w-28 h-28 rounded-full border-2 border-teal-400/60 animate-victory-ring-delay" />
            {/* Confetti burst */}
            {CONFETTI_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                className="absolute rounded-[2px] animate-confetti-burst"
                style={
                  {
                    width: p.w,
                    height: p.h,
                    backgroundColor: p.color,
                    animationDelay: p.delay,
                    '--tx': p.tx,
                    '--ty': p.ty,
                    '--rot': p.rot,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        <div
          className="relative z-10 grid gap-3 sm:gap-4"
          style={{
            gridTemplateColumns: `repeat(${Math.max(tiles.length, 1)}, minmax(0, 1fr))`,
          }}
        >
          {tiles.map((tile) => {
            const isSelected = tile.id === selectedTileId;
            const isHinted =
              hintLevel === 1 &&
              hintData?.solvable &&
              (hintData.tileAId === tile.id || hintData.tileBId === tile.id);
            const isShaking = shakeTileId === tile.id;
            const isNew = newestTileId === tile.id;
            const isVictoryTile = Boolean(solvedExpr) && tiles.length === 1 && isTen(tile.value);
            const decimalHint = fractionToDecimalHint(tile.value);
            const displayStr = formatFraction(tile.value);
            const isLong = displayStr.length >= 5;

            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => handleTileClick(tile)}
                disabled={Boolean(solvedExpr)}
                aria-pressed={isSelected}
                className={`relative overflow-hidden flex flex-col items-center justify-center rounded-xl min-h-[108px] sm:min-h-[124px] px-2 py-4 select-none transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 ${
                  isVictoryTile
                    ? 'bg-gradient-to-br from-sky-500 via-blue-600 to-teal-600 text-white border border-blue-700 border-b-4 border-b-blue-900 shadow-lg shadow-sky-500/25 animate-victory-tile'
                    : isSelected
                    ? 'bg-sky-600 text-white border border-sky-700 border-b-2 translate-y-[2px] shadow-inner'
                    : isHinted
                    ? 'bg-amber-50 text-sky-950 border-2 border-amber-500 border-b-4 border-b-amber-600 hover:bg-amber-100/70'
                    : 'bg-sky-50/90 text-sky-950 border border-sky-200 border-b-4 border-b-sky-300 hover:bg-sky-100/70 hover:border-sky-300 active:translate-y-[2px] active:border-b-2'
                } ${isShaking ? 'animate-tile-shake' : ''} ${isNew && !isVictoryTile ? 'animate-tile-pop' : ''}`}
              >
                {isVictoryTile && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-victory-sheen"
                  />
                )}
                {isHinted && !isSelected && (
                  <span className="text-[11px] font-semibold text-amber-700 mb-1">
                    候補
                  </span>
                )}
                {isVictoryTile && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold tracking-wide text-sky-50 mb-1">
                    <Check className="w-4 h-4" aria-hidden="true" />
                    10 完成！
                  </span>
                )}
                <span
                  className={`font-mono-tabular font-bold tracking-tight leading-none ${
                    isLong ? 'text-2xl sm:text-3xl' : 'text-4xl sm:text-5xl'
                  }`}
                >
                  {displayStr}
                </span>
                {decimalHint && (
                  <span
                    className={`mt-1.5 text-xs font-mono-tabular ${
                      isSelected ? 'text-sky-50' : 'text-sky-700/75'
                    }`}
                  >
                    {decimalHint}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Operator Keycaps */}
      {!solvedExpr ? (
        <div className="mt-5 grid grid-cols-4 gap-3">
          {OPERATORS.map(({ op, label }) => {
            const isOpSelected = selectedOp === op;
            const isOpHinted = hintLevel === 1 && hintData?.solvable && hintData.op === op;
            const disabled = tiles.length <= 1;

            return (
              <button
                key={op}
                type="button"
                onClick={() => handleOpClick(op)}
                disabled={disabled}
                aria-pressed={isOpSelected}
                aria-label={`演算子 ${op}`}
                className={`h-14 rounded-xl text-2xl font-bold font-mono-tabular flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 ${
                  disabled
                    ? 'bg-sky-50/50 text-sky-200 border border-sky-100 cursor-not-allowed'
                    : isOpSelected
                    ? 'bg-blue-700 text-white border border-blue-800 border-b-2 translate-y-[2px]'
                    : isOpHinted
                    ? 'bg-amber-50 text-amber-900 border-2 border-amber-500 border-b-4 border-b-amber-600 hover:bg-amber-100'
                    : 'bg-white text-sky-900 border border-sky-200 border-b-4 border-b-sky-300 hover:bg-sky-50 active:translate-y-[2px] active:border-b-2'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : (
        /* Solved Action Row */
        <div className="mt-6 pt-5 border-t border-sky-100 flex flex-col sm:flex-row items-center justify-between gap-4 animate-success-in">
          <div className="flex items-center gap-3 text-center sm:text-left">
            <div className="hidden sm:flex w-10 h-10 rounded-xl bg-sky-100 text-blue-700 items-center justify-center shrink-0">
              <Check className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-bold text-blue-700">クリア！ 見事 10 を作りました</div>
              <div className="text-lg font-mono-tabular font-bold text-sky-950 mt-0.5">
                {solvedExpr}
              </div>
            </div>
          </div>
          {!autoAdvanceMs && (
            <button
              type="button"
              onClick={onNextPuzzle}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 active:translate-y-[1px] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <span>{nextButtonLabel}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Hint Display Area */}
      {!solvedExpr && hintLevel > 0 && hintData && (
        <div className="mt-5 p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-sm text-slate-800 animate-success-in">
          {hintLevel === 1 && hintData.solvable && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="font-semibold text-amber-900">ヒント:</strong> まずは{' '}
                <span className="font-mono-tabular font-bold">{hintData.stepDescription}</span>{' '}
                を作ってみましょう。
              </span>
              <button
                type="button"
                onClick={handleHint}
                className="text-xs font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950 whitespace-nowrap shrink-0"
              >
                こたえを見る
              </button>
            </div>
          )}
          {hintLevel === 1 && !hintData.solvable && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                現在の数字の組み合わせからは 10 を作れません。「もどす」で手前に戻すか、最初のこたえを見ることができます。
              </span>
              <button
                type="button"
                onClick={handleHint}
                className="text-xs font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950 whitespace-nowrap shrink-0"
              >
                こたえを見る
              </button>
            </div>
          )}
          {hintLevel === 2 && hintData.fullSolution && (
            <div>
              <strong className="font-semibold text-amber-900">解法の一例:</strong>{' '}
              <span className="font-mono-tabular font-bold text-slate-900">
                {hintData.fullSolution}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Utility Controls */}
      {!solvedExpr && (
        <div className="mt-5 pt-5 border-t border-sky-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-sky-900 bg-white border border-sky-200 hover:bg-sky-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <Undo2 className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <span>もどす</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={history.length === 0 && !selectedTileId && !selectedOp}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-sky-900 bg-white border border-sky-200 hover:bg-sky-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <RotateCcw className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <span>やり直す</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleHint}
              disabled={hintLevel === 2}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-sky-900 bg-sky-100/80 border border-sky-200 hover:bg-sky-200/70 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <Lightbulb className="w-4 h-4 text-sky-700" aria-hidden="true" />
              <span>{hintLevel === 1 ? 'こたえ' : 'ヒント'}</span>
            </button>

            {onSkip && (
              <button
                type="button"
                onClick={onSkip}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-sky-800/80 hover:text-sky-950 hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <SkipForward className="w-4 h-4" aria-hidden="true" />
                <span>スキップ</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
