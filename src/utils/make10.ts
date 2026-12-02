export type Operator = '+' | '-' | '×' | '÷';

export type Difficulty = 'super_easy' | 'easy' | 'normal' | 'hard' | 'oni';

export interface Fraction {
  num: number;
  den: number;
}

export interface TileNode {
  id: string;
  value: Fraction;
  expr: string;
  opCount: number;
  usedFraction: boolean;
  usedNegative: boolean;
}

export interface MergeStep {
  leftExpr: string;
  op: Operator;
  rightExpr: string;
  resultValue: Fraction;
  resultExpr: string;
}

export interface HintRecommendation {
  solvable: boolean;
  tileAId?: string;
  tileBId?: string;
  op?: Operator;
  stepDescription?: string;
  fullSolution?: string;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0 ? 1 : x;
}

export function makeFraction(num: number, den = 1): Fraction {
  if (den === 0) {
    throw new Error('Division by zero');
  }
  if (num === 0) {
    return { num: 0, den: 1 };
  }
  const sign = den < 0 ? -1 : 1;
  const n = num * sign;
  const d = Math.abs(den);
  const g = gcd(n, d);
  return { num: n / g, den: d / g };
}

export function applyOperator(a: Fraction, op: Operator, b: Fraction): Fraction | null {
  switch (op) {
    case '+':
      return makeFraction(a.num * b.den + b.num * a.den, a.den * b.den);
    case '-':
      return makeFraction(a.num * b.den - b.num * a.den, a.den * b.den);
    case '×':
      return makeFraction(a.num * b.num, a.den * b.den);
    case '÷':
      if (b.num === 0) return null;
      return makeFraction(a.num * b.den, a.den * b.num);
  }
}

export function isTen(f: Fraction): boolean {
  return f.den === 1 && f.num === 10;
}

export function isInteger(f: Fraction): boolean {
  return f.den === 1;
}

export function formatFraction(f: Fraction): string {
  if (f.den === 1) return `${f.num}`;
  return `${f.num}/${f.den}`;
}

export function fractionToDecimalHint(f: Fraction): string | null {
  if (f.den === 1) return null;
  const val = f.num / f.den;
  const rounded = Number.isInteger(val) ? `${val}` : val.toFixed(2).replace(/\.?0+$/, '');
  return `≈ ${rounded}`;
}

function parenthesize(expr: string, opCount: number, parentOp: Operator, isRight: boolean): string {
  if (opCount === 0) return expr;
  if (parentOp === '+' || parentOp === '×') {
    // Wrap lower-precedence or same-precedence cleanly for clarity
    if (parentOp === '×' && (expr.includes(' + ') || expr.includes(' - '))) {
      return `(${expr})`;
    }
    if (parentOp === '×' && expr.includes(' ÷ ')) {
      return `(${expr})`;
    }
    return expr;
  }
  if (parentOp === '-') {
    if (isRight && (expr.includes(' + ') || expr.includes(' - '))) {
      return `(${expr})`;
    }
    return expr;
  }
  if (parentOp === '÷') {
    if (expr.includes(' + ') || expr.includes(' - ')) {
      return `(${expr})`;
    }
    if (isRight && (expr.includes(' × ') || expr.includes(' ÷ '))) {
      return `(${expr})`;
    }
    if (!isRight && expr.includes(' ÷ ')) {
      return `(${expr})`;
    }
    return expr;
  }
  return expr;
}

export function buildCombinedExpr(
  leftExpr: string,
  leftOpCount: number,
  op: Operator,
  rightExpr: string,
  rightOpCount: number
): string {
  const l = parenthesize(leftExpr, leftOpCount, op, false);
  const r = parenthesize(rightExpr, rightOpCount, op, true);
  return `${l} ${op} ${r}`;
}

interface SolverNode {
  id: string;
  value: Fraction;
  expr: string;
  opCount: number;
  usedFraction: boolean;
  usedNegative: boolean;
  firstStep?: {
    aId: string;
    op: Operator;
    bId: string;
    aExpr: string;
    bExpr: string;
    res: Fraction;
  };
}

const ALL_OPS: Operator[] = ['+', '-', '×', '÷'];

function searchFirstSolution(nodes: SolverNode[]): SolverNode | null {
  if (nodes.length === 1) {
    return isTen(nodes[0].value) ? nodes[0] : null;
  }

  for (let i = 0; i < nodes.length; i++) {
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const a = nodes[i];
      const b = nodes[j];

      for (const op of ALL_OPS) {
        // Avoid redundant symmetric checks for + and ×
        if ((op === '+' || op === '×') && i > j) continue;

        const res = applyOperator(a.value, op, b.value);
        if (!res) continue;

        const nextExpr = buildCombinedExpr(a.expr, a.opCount, op, b.expr, b.opCount);
        const nextNode: SolverNode = {
          id: `${a.id}_${op}_${b.id}`,
          value: res,
          expr: nextExpr,
          opCount: a.opCount + b.opCount + 1,
          usedFraction: a.usedFraction || b.usedFraction || !isInteger(res),
          usedNegative: a.usedNegative || b.usedNegative || res.num < 0,
          firstStep:
            a.firstStep ??
            b.firstStep ?? {
              aId: a.id,
              op,
              bId: b.id,
              aExpr: formatFraction(a.value),
              bExpr: formatFraction(b.value),
              res,
            },
        };

        const remaining: SolverNode[] = [];
        for (let k = 0; k < nodes.length; k++) {
          if (k !== i && k !== j) remaining.push(nodes[k]);
        }
        remaining.push(nextNode);

        const solved = searchFirstSolution(remaining);
        if (solved) return solved;
      }
    }
  }
  return null;
}

export function findNextStepHint(tiles: TileNode[]): HintRecommendation {
  if (tiles.length === 0) return { solvable: false };
  if (tiles.length === 1) {
    return isTen(tiles[0].value)
      ? { solvable: true, fullSolution: `${tiles[0].expr} = 10` }
      : { solvable: false };
  }

  const solverNodes: SolverNode[] = tiles.map((t) => ({
    id: t.id,
    value: t.value,
    expr: t.expr,
    opCount: t.opCount,
    usedFraction: t.usedFraction,
    usedNegative: t.usedNegative,
  }));

  const solved = searchFirstSolution(solverNodes);
  if (!solved || !solved.firstStep) {
    return { solvable: false };
  }

  return {
    solvable: true,
    tileAId: solved.firstStep.aId,
    tileBId: solved.firstStep.bId,
    op: solved.firstStep.op,
    stepDescription: `${solved.firstStep.aExpr} ${solved.firstStep.op} ${solved.firstStep.bExpr} = ${formatFraction(solved.firstStep.res)}`,
    fullSolution: `${solved.expr} = 10`,
  };
}

export function findAllSolutions(digits: number[], limit = 16): string[] {
  const results = new Set<string>();

  interface EvalItem {
    value: Fraction;
    expr: string;
    opCount: number;
  }

  function dfs(items: EvalItem[]) {
    if (results.size >= limit) return;
    if (items.length === 1) {
      if (isTen(items[0].value)) {
        results.add(`${items[0].expr} = 10`);
      }
      return;
    }

    const seenPairs = new Set<string>();
    for (let i = 0; i < items.length; i++) {
      for (let j = 0; j < items.length; j++) {
        if (i === j) continue;
        const a = items[i];
        const b = items[j];
        for (const op of ALL_OPS) {
          if ((op === '+' || op === '×') && i > j) continue;
          const pairKey = `${a.value.num}/${a.value.den}|${op}|${b.value.num}/${b.value.den}`;
          if (seenPairs.has(pairKey)) continue;

          const res = applyOperator(a.value, op, b.value);
          if (!res) continue;

          const expr = buildCombinedExpr(a.expr, a.opCount, op, b.expr, b.opCount);
          const nextItems: EvalItem[] = [];
          for (let k = 0; k < items.length; k++) {
            if (k !== i && k !== j) nextItems.push(items[k]);
          }
          nextItems.push({
            value: res,
            expr,
            opCount: a.opCount + b.opCount + 1,
          });
          dfs(nextItems);
        }
      }
    }
  }

  dfs(
    digits.map((d) => ({
      value: makeFraction(d, 1),
      expr: `${d}`,
      opCount: 0,
    }))
  );

  return Array.from(results);
}

interface PuzzleAnalysis {
  solvable: boolean;
  hasIntegerSolution: boolean;
  hasSimpleAddSubMul: boolean;
  hasAddSubOnly: boolean;
  requiresFraction: boolean;
  solutionCount: number;
}

function analyzeDigits(digits: number[]): PuzzleAnalysis {
  let hasIntegerSolution = false;
  let hasSimpleAddSubMul = false;
  let hasAddSubOnly = false;
  const distinctExprs = new Set<string>();

  interface EvalItem {
    value: Fraction;
    expr: string;
    opCount: number;
    usedFraction: boolean;
    usedDiv: boolean;
    usedMulOrDiv: boolean;
    usedNegative: boolean;
  }

  function dfs(items: EvalItem[]) {
    if (distinctExprs.size >= 14 && hasAddSubOnly) return;
    if (items.length === 1) {
      if (isTen(items[0].value)) {
        distinctExprs.add(items[0].expr);
        if (!items[0].usedFraction) hasIntegerSolution = true;
        if (!items[0].usedDiv) hasSimpleAddSubMul = true;
        if (!items[0].usedMulOrDiv && !items[0].usedNegative) hasAddSubOnly = true;
      }
      return;
    }

    for (let i = 0; i < items.length; i++) {
      for (let j = 0; j < items.length; j++) {
        if (i === j) continue;
        const a = items[i];
        const b = items[j];
        for (const op of ALL_OPS) {
          if ((op === '+' || op === '×') && i > j) continue;
          const res = applyOperator(a.value, op, b.value);
          if (!res) continue;

          const nextItems: EvalItem[] = [];
          for (let k = 0; k < items.length; k++) {
            if (k !== i && k !== j) nextItems.push(items[k]);
          }
          nextItems.push({
            value: res,
            expr: buildCombinedExpr(a.expr, a.opCount, op, b.expr, b.opCount),
            opCount: a.opCount + b.opCount + 1,
            usedFraction: a.usedFraction || b.usedFraction || !isInteger(res),
            usedDiv: a.usedDiv || b.usedDiv || op === '÷',
            usedMulOrDiv: a.usedMulOrDiv || b.usedMulOrDiv || op === '×' || op === '÷',
            usedNegative: a.usedNegative || b.usedNegative || res.num < 0,
          });
          dfs(nextItems);
        }
      }
    }
  }

  dfs(
    digits.map((d) => ({
      value: makeFraction(d, 1),
      expr: `${d}`,
      opCount: 0,
      usedFraction: false,
      usedDiv: false,
      usedMulOrDiv: false,
      usedNegative: false,
    }))
  );

  const solvable = distinctExprs.size > 0;
  return {
    solvable,
    hasIntegerSolution,
    hasSimpleAddSubMul,
    hasAddSubOnly,
    requiresFraction: solvable && !hasIntegerSolution,
    solutionCount: distinctExprs.size,
  };
}

// Tailored super-easy Make 10 sets (sum = 10, simple +/-, pair-cancel, or 2x5 / 0xN)
const CLASSIC_SUPER_EASY_SETS: number[][] = [
  // Sum = 10
  [1, 1, 2, 6],
  [1, 1, 3, 5],
  [1, 1, 4, 4],
  [1, 2, 2, 5],
  [1, 2, 3, 4],
  [1, 3, 3, 3],
  [2, 2, 2, 4],
  [2, 2, 3, 3],
  [0, 1, 2, 7],
  [0, 1, 3, 6],
  [0, 1, 4, 5],
  [0, 2, 3, 5],
  [0, 2, 4, 4],
  [0, 3, 3, 4],
  // Pair-cancel + make 10
  [1, 9, 4, 4],
  [2, 8, 5, 5],
  [3, 7, 6, 6],
  [4, 6, 3, 3],
  [5, 5, 2, 2],
  [5, 5, 7, 7],
  [2, 8, 9, 9],
  [1, 9, 7, 7],
  // Simple + / - combinations
  [1, 2, 3, 6],
  [1, 2, 4, 5],
  [1, 3, 4, 4],
  [1, 4, 7, 2],
  [1, 5, 6, 2],
  [2, 3, 7, 2],
  [2, 3, 6, 1],
  [2, 4, 6, 2],
  [2, 4, 7, 3],
  [2, 5, 7, 4],
  [3, 4, 5, 2],
  [3, 4, 6, 3],
  [3, 5, 6, 4],
  [3, 5, 8, 6],
  [3, 6, 7, 6],
  [4, 5, 6, 5],
  [4, 5, 9, 8],
  [4, 6, 8, 8],
  [4, 7, 8, 9],
  [5, 6, 7, 8],
  [6, 7, 1, 4],
  [5, 8, 1, 4],
  // Instant 2 x 5 or 0 x N
  [1, 1, 2, 5],
  [2, 5, 3, 3],
  [2, 5, 4, 4],
  [0, 1, 9, 4],
  [0, 2, 8, 7],
  [0, 3, 7, 6],
  [0, 4, 6, 9],
  [0, 5, 5, 3],
];

// Verified fraction-required Make 10 classics for Oni mode
const CLASSIC_ONI_SETS: number[][] = [
  [1, 1, 9, 9],
  [3, 4, 7, 8],
  [1, 3, 3, 7],
  [1, 1, 5, 8],
  [2, 5, 7, 9],
  [1, 2, 3, 9],
  [2, 3, 7, 9],
  [1, 4, 7, 9],
  [2, 4, 7, 8],
  [3, 3, 5, 9],
  [1, 6, 7, 8],
  [2, 6, 7, 9],
];

function shuffleDigits(digits: number[]): number[] {
  const arr = [...digits];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generatePuzzle(
  difficulty: Difficulty,
  excludeKey?: string
): { digits: number[]; tier: Difficulty } {
  const targetTier: Difficulty = difficulty;

  if (targetTier === 'super_easy' && Math.random() < 0.65) {
    const candidates = CLASSIC_SUPER_EASY_SETS.filter(
      (s) => [...s].sort().join('') !== excludeKey
    );
    if (candidates.length > 0) {
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      return { digits: shuffleDigits(chosen), tier: 'super_easy' };
    }
  }

  if (targetTier === 'oni' && Math.random() < 0.4) {
    const verifiedOni = CLASSIC_ONI_SETS.filter(
      (s) => [...s].sort().join('') !== excludeKey && analyzeDigits(s).requiresFraction
    );
    if (verifiedOni.length > 0) {
      const chosen = verifiedOni[Math.floor(Math.random() * verifiedOni.length)];
      return { digits: shuffleDigits(chosen), tier: 'oni' };
    }
  }

  const maxAttempts = targetTier === 'oni' ? 600 : 250;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const minDigit = targetTier === 'easy' || targetTier === 'super_easy' ? 1 : 0;
    const digits = Array.from({ length: 4 }, () =>
      Math.floor(Math.random() * (10 - minDigit)) + minDigit
    );
    const sortedKey = [...digits].sort().join('');
    if (sortedKey === excludeKey) continue;

    const analysis = analyzeDigits(digits);
    if (!analysis.solvable) continue;

    if (targetTier === 'super_easy') {
      if (analysis.hasAddSubOnly && analysis.solutionCount >= 5) {
        return { digits, tier: 'super_easy' };
      }
    } else if (targetTier === 'easy') {
      if (analysis.hasSimpleAddSubMul && analysis.solutionCount >= 3) {
        return { digits, tier: 'easy' };
      }
    } else if (targetTier === 'normal') {
      if (analysis.hasIntegerSolution && analysis.solutionCount <= 8 && !analysis.hasSimpleAddSubMul) {
        return { digits, tier: 'normal' };
      }
      if (attempt > 120 && analysis.hasIntegerSolution) {
        return { digits, tier: 'normal' };
      }
    } else if (targetTier === 'hard') {
      if (!analysis.hasSimpleAddSubMul && analysis.solutionCount <= 3) {
        return { digits, tier: 'hard' };
      }
      if (attempt > 160 && analysis.solutionCount <= 4) {
        return { digits, tier: 'hard' };
      }
    } else {
      // Oni: strictly requires fractional intermediate results (no integer-only path)
      if (analysis.requiresFraction) {
        return { digits, tier: 'oni' };
      }
    }
  }

  // Fallback guaranteed solvable set
  if (targetTier === 'super_easy') {
    const superEasyFallbacks = CLASSIC_SUPER_EASY_SETS.filter(
      (s) => [...s].sort().join('') !== excludeKey
    );
    const chosen =
      superEasyFallbacks[Math.floor(Math.random() * superEasyFallbacks.length)] ?? [1, 2, 3, 4];
    return { digits: shuffleDigits(chosen), tier: 'super_easy' };
  }

  if (targetTier === 'oni') {
    const oniFallbacks = CLASSIC_ONI_SETS.filter((s) => [...s].sort().join('') !== excludeKey);
    const chosen = oniFallbacks[Math.floor(Math.random() * oniFallbacks.length)] ?? [1, 1, 9, 9];
    return { digits: shuffleDigits(chosen), tier: 'oni' };
  }

  const fallback =
    targetTier === 'easy'
      ? [1, 2, 3, 4]
      : targetTier === 'normal'
      ? [2, 4, 6, 8]
      : [1, 3, 4, 6];
  return { digits: shuffleDigits(fallback), tier: targetTier };
}

export function createInitialTiles(digits: number[]): TileNode[] {
  return digits.map((d, idx) => ({
    id: `tile-${idx}-${d}-${Math.random().toString(36).slice(2, 6)}`,
    value: makeFraction(d, 1),
    expr: `${d}`,
    opCount: 0,
    usedFraction: false,
    usedNegative: false,
  }));
}
