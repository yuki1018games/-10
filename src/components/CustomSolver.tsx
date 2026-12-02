import React, { useState } from 'react';
import { ArrowLeft, Play, Search } from 'lucide-react';
import { findAllSolutions } from '../utils/make10';
import { GameBoard } from './GameBoard';
import { soundFX } from '../utils/sound';

interface CustomSolverProps {
  onBackToMenu: () => void;
}

const FAMOUS_PRESETS = [
  { label: '1199 (名問)', digits: '1199' },
  { label: '3478 (難問)', digits: '3478' },
  { label: '1337 (分数)', digits: '1337' },
  { label: '1158 (難関)', digits: '1158' },
];

export const CustomSolver: React.FC<CustomSolverProps> = ({ onBackToMenu }) => {
  const [inputStr, setInputStr] = useState('1199');
  const [solutions, setSolutions] = useState<string[] | null>(null);
  const [activePlayDigits, setActivePlayDigits] = useState<number[] | null>(null);
  const [playNonce, setPlayNonce] = useState(0);

  const parsedDigits = inputStr
    .replace(/[^0-9]/g, '')
    .slice(0, 4)
    .split('')
    .map(Number);
  const isValid = parsedDigits.length === 4;

  const handleInputChange = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '').slice(0, 4);
    setInputStr(cleaned);
    setSolutions(null);
  };

  const handleCheckSolutions = () => {
    if (!isValid) return;
    soundFX.select();
    const found = findAllSolutions(parsedDigits, 20);
    setSolutions(found);
    setActivePlayDigits(null);
  };

  const handlePlayCustom = () => {
    if (!isValid) return;
    soundFX.select();
    setSolutions(null);
    setActivePlayDigits(parsedDigits);
    setPlayNonce((n) => n + 1);
  };

  const handlePreset = (presetDigits: string) => {
    soundFX.select();
    setInputStr(presetDigits);
    setSolutions(null);
    setActivePlayDigits(null);
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToMenu}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-900/75 hover:text-blue-700 py-2 px-1 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>メニューへ戻る</span>
        </button>
        <span className="text-sm text-sky-800/70">自由入力 · ナンバーチェック</span>
      </div>

      <div className="bg-white border border-sky-200 rounded-2xl p-6 sm:p-8 shadow-sm shadow-sky-900/5">
        <h2 className="text-xl font-bold text-sky-950">好きな4桁で試す</h2>
        <p className="mt-1.5 text-sm text-slate-600">
          切符や車のナンバーなど、任意の4桁の数字から10を作れるか調べたり、そのままパズルとして遊べます。
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={inputStr}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="例: 3478"
            aria-label="4桁の数字を入力"
            className="w-full sm:w-44 h-12 px-4 rounded-xl border border-sky-200 bg-sky-50/70 font-mono-tabular text-2xl font-bold tracking-[0.25em] text-center text-sky-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
          />
          <div className="flex flex-1 gap-2.5">
            <button
              type="button"
              onClick={handlePlayCustom}
              disabled={!isValid}
              className="flex-1 inline-flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>この4桁で遊ぶ</span>
            </button>
            <button
              type="button"
              onClick={handleCheckSolutions}
              disabled={!isValid}
              className="flex-1 inline-flex items-center justify-center gap-2 h-12 px-4 rounded-xl bg-white text-sky-900 border border-sky-200 text-sm font-semibold hover:bg-sky-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4 text-sky-600" aria-hidden="true" />
              <span>答えを調べる</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-sky-800/75">
          <span>定番の難問:</span>
          {FAMOUS_PRESETS.map((p) => (
            <button
              key={p.digits}
              type="button"
              onClick={() => handlePreset(p.digits)}
              className="px-2.5 py-1.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900 font-medium hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
            >
              {p.label}
            </button>
          ))}
        </div>

        {solutions !== null && (
          <div className="mt-6 pt-5 border-t border-sky-100">
            {solutions.length === 0 ? (
              <p className="text-sm font-medium text-rose-600">
                「{inputStr}」の組み合わせでは 10 を作ることができません。
              </p>
            ) : (
              <div>
                <p className="text-sm font-semibold text-sky-950 mb-3">
                  見つかった解法 ({solutions.length}件{solutions.length >= 20 ? '以上' : ''})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {solutions.map((expr, idx) => (
                    <div
                      key={idx}
                      className="px-3.5 py-2.5 rounded-lg bg-sky-50/70 border border-sky-200 font-mono-tabular text-sm text-sky-950"
                    >
                      {expr}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {activePlayDigits && (
        <div>
          {findAllSolutions(activePlayDigits, 1).length === 0 ? (
            <div className="bg-white border border-sky-200 rounded-2xl p-6 text-center text-sm text-rose-600 font-medium">
              「{activePlayDigits.join('')}」からは 10 を作れません。別の4桁をお試しください。
            </div>
          ) : (
            <GameBoard
              initialDigits={activePlayDigits}
              puzzleTier="normal"
              puzzleKey={`custom-${playNonce}-${activePlayDigits.join('')}`}
              onSolved={() => {}}
              onNextPuzzle={() => {
                setActivePlayDigits(null);
              }}
              nextButtonLabel="別の4桁を試す"
            />
          )}
        </div>
      )}
    </div>
  );
};
