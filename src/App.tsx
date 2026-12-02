import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Hash,
  Infinity as InfinityIcon,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CustomSolver } from './components/CustomSolver';
import { GameBoard } from './components/GameBoard';
import { Difficulty, generatePuzzle } from './utils/make10';
import { soundFX } from './utils/sound';

type ScreenState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER' | 'CUSTOM_SOLVER';
type PlayMode = 'endless' | 'time_attack';

interface SolvedRecord {
  digits: number[];
  expression: string;
  usedHint: boolean;
}

interface BestRecords {
  endlessBestStreak: number;
  timeAttackBest: number;
  totalSolved: number;
}

const STORAGE_KEY = 'make10_puzzle_records_v1';
const TIME_ATTACK_SECONDS = 60;

const DIFFICULTY_OPTIONS: { value: Difficulty; label: string; desc: string }[] = [
  { value: 'super_easy', label: '超やさしい', desc: '足し算・引き算だけでサクッと解ける' },
  { value: 'easy', label: 'やさしい', desc: '足し算・引き算・掛け算中心' },
  { value: 'normal', label: 'ふつう', desc: '割り算を含む標準的な問題' },
  { value: 'hard', label: 'むずかしい', desc: '解法が少ないひらめき問題' },
  { value: 'oni', label: '鬼', desc: '分数計算が必須の超難問' },
];

function loadRecords(): BestRecords {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { endlessBestStreak: 0, timeAttackBest: 0, totalSolved: 0 };
    const parsed = JSON.parse(raw);
    return {
      endlessBestStreak: Number(parsed.endlessBestStreak) || 0,
      timeAttackBest: Number(parsed.timeAttackBest) || 0,
      totalSolved: Number(parsed.totalSolved) || 0,
    };
  } catch {
    return { endlessBestStreak: 0, timeAttackBest: 0, totalSolved: 0 };
  }
}

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('TITLE_MENU');
  const [playMode, setPlayMode] = useState<PlayMode>('endless');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [muted, setMuted] = useState(false);

  const [records, setRecords] = useState<BestRecords>(() => loadRecords());

  // Active puzzle state
  const [puzzle, setPuzzle] = useState<{
    digits: number[];
    tier: Difficulty;
    key: number;
  }>(() => {
    const init = generatePuzzle('normal');
    return { ...init, key: 1 };
  });

  // Session stats
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIME_ATTACK_SECONDS);
  const [sessionHistory, setSessionHistory] = useState<SolvedRecord[]>([]);

  const rulesRef = useRef<HTMLElement | null>(null);

  const saveRecords = useCallback((next: BestRecords) => {
    setRecords(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFX.setMuted(next);
  };

  const spawnNextPuzzle = useCallback(
    (targetDiff: Difficulty, currentDigits?: number[]) => {
      const excludeKey = currentDigits ? [...currentDigits].sort().join('') : undefined;
      const next = generatePuzzle(targetDiff, excludeKey);
      setPuzzle((prev) => ({
        ...next,
        key: prev.key + 1,
      }));
    },
    []
  );

  const startGame = useCallback(
    (mode: PlayMode, diff: Difficulty = difficulty) => {
      soundFX.select();
      setPlayMode(mode);
      setDifficulty(diff);
      setScore(0);
      setStreak(0);
      setSessionHistory([]);
      setTimeLeft(TIME_ATTACK_SECONDS);
      spawnNextPuzzle(diff);
      setScreen('PLAYING');
    },
    [difficulty, spawnNextPuzzle]
  );

  // Time Attack Countdown
  useEffect(() => {
    if (screen !== 'PLAYING' || playMode !== 'time_attack') return;
    if (timeLeft <= 0) {
      soundFX.finish();
      setScreen('GAME_OVER');
      return;
    }
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [screen, playMode, timeLeft]);

  const handlePuzzleSolved = useCallback(
    (solutionExpr: string, usedHint: boolean) => {
      const nextScore = score + 1;
      const nextStreak = usedHint ? 0 : streak + 1;

      setScore(nextScore);
      setStreak(nextStreak);
      setSessionHistory((prev) => [
        ...prev,
        { digits: puzzle.digits, expression: solutionExpr, usedHint },
      ]);

      const updatedRecords: BestRecords = {
        totalSolved: records.totalSolved + 1,
        endlessBestStreak:
          playMode === 'endless'
            ? Math.max(records.endlessBestStreak, nextStreak)
            : records.endlessBestStreak,
        timeAttackBest:
          playMode === 'time_attack'
            ? Math.max(records.timeAttackBest, nextScore)
            : records.timeAttackBest,
      };
      saveRecords(updatedRecords);
    },
    [score, streak, puzzle.digits, records, playMode, saveRecords]
  );

  const handleNextPuzzle = useCallback(() => {
    soundFX.select();
    spawnNextPuzzle(difficulty, puzzle.digits);
  }, [difficulty, puzzle.digits, spawnNextPuzzle]);

  const handleSkipPuzzle = useCallback(() => {
    soundFX.undo();
    setStreak(0);
    spawnNextPuzzle(difficulty, puzzle.digits);
  }, [difficulty, puzzle.digits, spawnNextPuzzle]);

  const scrollToRules = () => {
    if (screen !== 'TITLE_MENU') {
      setScreen('TITLE_MENU');
      window.setTimeout(() => {
        rulesRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      rulesRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const activeDiffInfo =
    DIFFICULTY_OPTIONS.find((d) => d.value === difficulty) ?? DIFFICULTY_OPTIONS[1];

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#eaf4ff] via-[#f2f8ff] to-[#e6f1fe] text-[#0c2340]">
      {/* 3-Zone Top Bar */}
      <header className="w-full bg-white/95 backdrop-blur-sm border-b border-sky-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setScreen('TITLE_MENU')}
            className="text-xl font-extrabold tracking-tight text-sky-950 hover:text-blue-600 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
          >
            メイク10
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-sky-900/75">
            <button
              type="button"
              onClick={() => startGame('endless')}
              className={`hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 ${
                screen === 'PLAYING' && playMode === 'endless'
                  ? 'text-blue-700 font-semibold underline underline-offset-4'
                  : ''
              }`}
            >
              エンドレス
            </button>
            <button
              type="button"
              onClick={() => startGame('time_attack')}
              className={`hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 ${
                screen === 'PLAYING' && playMode === 'time_attack'
                  ? 'text-blue-700 font-semibold underline underline-offset-4'
                  : ''
              }`}
            >
              60秒チャレンジ
            </button>
            <button
              type="button"
              onClick={() => setScreen('CUSTOM_SOLVER')}
              className={`hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 ${
                screen === 'CUSTOM_SOLVER'
                  ? 'text-blue-700 font-semibold underline underline-offset-4'
                  : ''
              }`}
            >
              ナンバー検索
            </button>
            <button
              type="button"
              onClick={scrollToRules}
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              遊び方
            </button>
          </nav>

          {/* Zone 3: 1 primary utility action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? '効果音をオンにする' : '効果音をオフにする'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-sky-900 bg-sky-100/80 hover:bg-sky-200/70 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-sky-700/70" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-sky-700" aria-hidden="true" />
              )}
              <span>{muted ? '音声オフ' : '音声オン'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {screen === 'TITLE_MENU' && (
          <div className="space-y-12">
            {/* Hero / Mode Setup Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Left: Title & Difficulty Selector */}
              <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-sky-200 rounded-2xl p-6 sm:p-8 shadow-sm shadow-sky-900/5">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-sky-600 mb-2">
                    テンパズル · 4つの数字で10を作る
                  </p>
                  <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-sky-950 leading-tight [text-wrap:balance]">
                    4つの数字をつないで、ぴったり「10」を組み立てよう。
                  </h1>
                  <p className="mt-3 text-base text-slate-600 leading-relaxed">
                    ＋・−・×・÷の四則演算を使って、すべての数字を1回ずつ組み合わせる計算パズルです。すべての出題に必ず解が存在します。
                  </p>

                  {/* Segmented Difficulty Selector */}
                  <div className="mt-7">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-sm font-semibold text-sky-950">難易度を選択</span>
                      <span className="text-xs text-sky-700">{activeDiffInfo.desc}</span>
                    </div>
                    <div
                      role="group"
                      aria-label="難易度選択"
                      className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1.5 bg-sky-100/80 rounded-xl"
                    >
                      {DIFFICULTY_OPTIONS.map((opt) => {
                        const active = difficulty === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              soundFX.select();
                              setDifficulty(opt.value);
                            }}
                            aria-pressed={active}
                            className={`px-2 py-2.5 rounded-lg text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                              active
                                ? 'bg-white text-blue-700 shadow-sm'
                                : 'text-sky-900/75 hover:text-sky-950'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Primary & Secondary Start Actions */}
                <div className="mt-8 pt-6 border-t border-sky-100 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => startGame('endless')}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 text-white font-semibold text-base hover:bg-blue-700 active:translate-y-[1px] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>エンドレスを始める</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startGame('time_attack')}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-sky-900 text-white font-semibold text-base hover:bg-sky-950 active:translate-y-[1px] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-900 focus-visible:ring-offset-2"
                  >
                    <Clock className="w-4 h-4" aria-hidden="true" />
                    <span>60秒タイムアタック</span>
                  </button>
                </div>
              </div>

              {/* Right: Tactile Example Preview + Records & Custom Tool */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-6">
                {/* Interactive Illustration / Example Card */}
                <div className="bg-white border border-sky-200 rounded-2xl p-6 sm:p-7 shadow-sm shadow-sky-900/5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs text-sky-800/75 mb-4">
                      <span>解法イメージ · 名問「1, 1, 9, 9」</span>
                      <span className="font-mono-tabular text-blue-700 font-semibold">
                        = 10
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2.5">
                      {[1, 1, 9, 9].map((n, i) => (
                        <div
                          key={i}
                          className="h-16 rounded-xl bg-sky-50 border border-sky-200 border-b-4 border-b-sky-300 flex items-center justify-center font-mono-tabular text-2xl font-bold text-sky-950"
                        >
                          {n}
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 space-y-2 text-sm font-mono-tabular text-slate-600">
                      <div className="flex items-center justify-between py-1.5 border-b border-sky-100">
                        <span>1 ÷ 9</span>
                        <span className="font-bold text-sky-950">= 1/9</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-sky-100">
                        <span>1 + 1/9</span>
                        <span className="font-bold text-sky-950">= 10/9</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span>10/9 × 9</span>
                        <span className="font-bold text-blue-700">= 10</span>
                      </div>
                    </div>
                  </div>

                  {/* Custom 4-digit checker entry */}
                  <div className="mt-6 pt-5 border-t border-sky-100 flex items-center justify-between gap-4">
                    <div className="text-sm text-sky-900/75">
                      好きな4桁の答えを検索
                    </div>
                    <button
                      type="button"
                      onClick={() => setScreen('CUSTOM_SOLVER')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-sm font-semibold hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Hash className="w-4 h-4 text-sky-600" aria-hidden="true" />
                      <span>ナンバー検索</span>
                    </button>
                  </div>
                </div>

                {/* Best Records Strip (Unboxed tabular metrics) */}
                <div className="bg-white border border-sky-200 rounded-2xl px-6 py-5 shadow-sm shadow-sky-900/5 grid grid-cols-3 divide-x divide-sky-100 text-center">
                  <div className="px-2">
                    <div className="text-xs text-sky-800/70">累計クリア</div>
                    <div className="mt-1 text-2xl font-bold font-mono-tabular text-sky-950">
                      {records.totalSolved}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-xs text-sky-800/70">最高連続正解</div>
                    <div className="mt-1 text-2xl font-bold font-mono-tabular text-sky-950">
                      {records.endlessBestStreak}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-xs text-sky-800/70">60秒ベスト</div>
                    <div className="mt-1 text-2xl font-bold font-mono-tabular text-sky-950">
                      {records.timeAttackBest}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Rules Section */}
            <section
              ref={rulesRef}
              className="pt-6 border-t border-sky-200/80 grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              <div>
                <h2 className="text-sm font-bold text-sky-950">01. 2つの数字をつなぐ</h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  4つの数字タイルから1つ選び、演算子（＋・−・×・÷）を選んで次の数字を押すと、計算結果の新しいタイルにまとまります。
                </p>
              </div>
              <div>
                <h2 className="text-sm font-bold text-sky-950">02. 分数や負の数もOK</h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  途中で割り切れない分数（例: 1/9）やマイナスの値になっても、そのまま次の計算に使えます。最終的に最後の1枚が「10」になればクリアです。
                </p>
              </div>
              <div>
                <h2 className="text-sm font-bold text-sky-950">03. いつでもやり直し可能</h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  「もどす」で1手ずつ戻れるほか、「ヒント」で次の一手や解法例を確認できます。PCではキーボードの数字や演算記号でも操作できます。
                </p>
              </div>
            </section>
          </div>
        )}

        {screen === 'PLAYING' && (
          <div className="space-y-6">
            {/* Tidy Unboxed HUD */}
            <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setScreen('TITLE_MENU')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-900/75 hover:text-blue-700 py-2 px-1 transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>メニューへ</span>
              </button>

              <div className="flex items-center gap-3 text-sm text-sky-900/75">
                <span className="inline-flex items-center gap-1.5 font-medium text-sky-950">
                  {playMode === 'endless' ? (
                    <InfinityIcon className="w-4 h-4 text-sky-600" aria-hidden="true" />
                  ) : (
                    <Clock className="w-4 h-4 text-sky-600" aria-hidden="true" />
                  )}
                  <span>{playMode === 'endless' ? 'エンドレス' : '60秒アタック'}</span>
                </span>

                <span aria-hidden="true" className="text-sky-300">
                  ·
                </span>

                <span>
                  正解 <strong className="font-mono-tabular text-sky-950">{score}</strong>
                </span>

                {playMode === 'endless' ? (
                  <>
                    <span aria-hidden="true" className="text-sky-300">
                      ·
                    </span>
                    <span>
                      連続 <strong className="font-mono-tabular text-sky-950">{streak}</strong>
                    </span>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true" className="text-sky-300">
                      ·
                    </span>
                    <span
                      className={`font-mono-tabular font-bold ${
                        timeLeft <= 10 ? 'text-rose-600' : 'text-blue-700'
                      }`}
                    >
                      残り {formatTimer(timeLeft)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <GameBoard
              initialDigits={puzzle.digits}
              puzzleTier={puzzle.tier}
              puzzleKey={puzzle.key}
              onSolved={handlePuzzleSolved}
              onNextPuzzle={handleNextPuzzle}
              onSkip={handleSkipPuzzle}
              autoAdvanceMs={playMode === 'time_attack' ? 1050 : undefined}
            />
          </div>
        )}

        {screen === 'GAME_OVER' && (
          <div className="max-w-xl mx-auto bg-white border border-sky-200 rounded-2xl p-6 sm:p-8 shadow-sm shadow-sky-900/5 animate-success-in">
            <div className="text-center pb-6 border-b border-sky-100">
              <p className="text-xs font-semibold text-sky-600">タイムアップ</p>
              <h2 className="mt-1 text-3xl font-extrabold text-sky-950">
                60秒チャレンジ結果
              </h2>
              <div className="mt-5 flex items-baseline justify-center gap-2">
                <span className="text-5xl font-extrabold font-mono-tabular text-blue-700">
                  {score}
                </span>
                <span className="text-base font-medium text-sky-900/75">問クリア</span>
              </div>
              <p className="mt-2 text-sm text-sky-800/70">
                自己ベスト: <span className="font-mono-tabular font-semibold">{records.timeAttackBest}</span> 問
              </p>
            </div>

            {sessionHistory.length > 0 && (
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-sky-950 mb-3">
                  今回解いた問題
                </h3>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {sessionHistory.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-sky-50/70 border border-sky-200 text-sm font-mono-tabular"
                    >
                      <span className="text-sky-700">[{item.digits.join(', ')}]</span>
                      <span className="font-semibold text-sky-950">{item.expression}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => startGame('time_attack')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>もう一度挑戦</span>
              </button>
              <button
                type="button"
                onClick={() => setScreen('TITLE_MENU')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-sky-900 border border-sky-200 font-semibold text-sm hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0"
              >
                <span>メニューへ戻る</span>
              </button>
            </div>
          </div>
        )}

        {screen === 'CUSTOM_SOLVER' && (
          <CustomSolver onBackToMenu={() => setScreen('TITLE_MENU')} />
        )}
      </main>
    </div>
  );
}
