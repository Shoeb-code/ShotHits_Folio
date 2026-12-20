import type { DifficultyLabel, DifficultyTier, MathQuestion, MathTopic } from '../types.js';

export function getDifficultyLabel(tier: DifficultyTier): DifficultyLabel {
  switch (tier) {
    case 1:
      return 'Beginner';
    case 2:
      return 'Easy';
    case 3:
      return 'Intermediate';
    case 4:
    case 5:
      return 'Advanced';
    case 6:
    default:
      return 'Expert';
  }
}

export const TOPIC_CHALLENGE_LABELS: Record<MathTopic, string> = {
  addition: 'Solve the Equation',
  subtraction: 'Solve the Equation',
  multiplication: 'Solve the Product',
  division: 'Split & Divide',
  tables: 'Times Table Mastery',
  fractions: 'Choose the Correct Fraction',
  percentages: 'Percentage Problem',
  squares_roots: 'Powers & Roots',
  algebra: 'Find the Missing Number',
  patterns: 'Complete the Sequence',
  mixed: 'Multi-Step Calculation',
};

export const ALL_MATH_TOPICS: Array<{ id: MathTopic; label: string; symbol: string }> = [
  { id: 'addition', label: 'Addition', symbol: '+' },
  { id: 'subtraction', label: 'Subtraction', symbol: '−' },
  { id: 'multiplication', label: 'Multiplication', symbol: '×' },
  { id: 'division', label: 'Division', symbol: '÷' },
  { id: 'tables', label: 'Times Tables', symbol: '12×' },
  { id: 'fractions', label: 'Fractions', symbol: '½' },
  { id: 'percentages', label: 'Percentages', symbol: '%' },
  { id: 'squares_roots', label: 'Squares & Roots', symbol: 'x²' },
  { id: 'algebra', label: 'Basic Algebra', symbol: 'x' },
  { id: 'patterns', label: 'Number Patterns', symbol: '•••' },
  { id: 'mixed', label: 'Mixed Ops', symbol: '(+)' },
];

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function formatFraction(num: number, den: number): string {
  const g = gcd(num, den);
  const n = num / g;
  const d = den / g;
  return d === 1 ? String(n) : `${n}/${d}`;
}

export class MathGenerator {
  private recentKeys: string[] = [];
  private maxHistory = 64;
  private seqCounter = 0;

  constructor(private rng: () => number = Math.random) {}

  private randInt(min: number, max: number): number {
    return Math.floor(this.rng() * (max - min + 1)) + min;
  }

  private pickOne<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.rng() * arr.length)];
  }

  private shuffleChoices(answer: string, candidates: string[]): { choices: [string, string, string]; correctIndex: 0 | 1 | 2 } {
    const uniqueWrong: string[] = [];
    for (const c of candidates) {
      if (c !== answer && !uniqueWrong.includes(c)) {
        uniqueWrong.push(c);
      }
      if (uniqueWrong.length === 2) break;
    }

    // Fallback numeric perturbation if answer is integer and distractors collided
    let fallbackOffset = 1;
    const asNum = Number(answer);
    while (uniqueWrong.length < 2) {
      if (Number.isFinite(asNum)) {
        const cand = String(asNum + (fallbackOffset % 2 === 0 ? fallbackOffset : -fallbackOffset));
        if (cand !== answer && !uniqueWrong.includes(cand) && Number(cand) >= 0) {
          uniqueWrong.push(cand);
        } else {
          const posCand = String(Math.abs(asNum) + fallbackOffset + 3);
          if (posCand !== answer && !uniqueWrong.includes(posCand)) {
            uniqueWrong.push(posCand);
          }
        }
      } else {
        const cand = `${fallbackOffset + 1}/${fallbackOffset + 4}`;
        if (cand !== answer && !uniqueWrong.includes(cand)) {
          uniqueWrong.push(cand);
        }
      }
      fallbackOffset += 1;
    }

    const combined: [string, string, string] = [answer, uniqueWrong[0], uniqueWrong[1]];
    for (let i = combined.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = combined[i];
      combined[i] = combined[j];
      combined[j] = tmp;
    }
    const correctIndex = combined.indexOf(answer) as 0 | 1 | 2;
    return { choices: combined, correctIndex };
  }

  private buildNumericDistractors(correct: number, spreads: number[]): string[] {
    const out: string[] = [];
    for (const s of spreads) {
      const candidate = correct + s;
      if (candidate !== correct && candidate >= 0 && !out.includes(String(candidate))) {
        out.push(String(candidate));
      }
    }
    // Near perturbations so we always have sensible nearby numbers
    for (const delta of [-2, 2, -3, 3, -10, 10, 4, -4, 5, 1]) {
      const candidate = correct + delta;
      if (candidate !== correct && candidate >= 0 && !out.includes(String(candidate))) {
        out.push(String(candidate));
      }
    }
    return out;
  }

  private rememberKey(key: string): void {
    this.recentKeys.push(key);
    if (this.recentKeys.length > this.maxHistory) {
      this.recentKeys.shift();
    }
  }

  public resetHistory(): void {
    this.recentKeys = [];
  }

  public generate(
    topics: readonly MathTopic[],
    difficulty: DifficultyTier,
    opts?: { isBonus?: boolean; isBoss?: boolean }
  ): MathQuestion {
    const pool = topics.length > 0 ? topics : (['addition'] as const);
    let best: MathQuestion | null = null;

    for (let attempt = 0; attempt < 14; attempt++) {
      const topic = this.pickOne(pool);
      const q = this.generateForTopic(topic, difficulty, opts);
      best = q;
      if (!this.recentKeys.includes(q.key)) {
        this.rememberKey(q.key);
        return q;
      }
    }
    this.rememberKey(best!.key);
    return best!;
  }

  public generateForTopic(
    topic: MathTopic,
    difficulty: DifficultyTier,
    opts?: { isBonus?: boolean; isBoss?: boolean }
  ): MathQuestion {
    this.seqCounter += 1;
    const id = `q-${this.seqCounter}`;
    const diff = difficulty;

    let prompt = '';
    let answer = '';
    let explanation = '';
    let challengeType = TOPIC_CHALLENGE_LABELS[topic];
    let rawDistractors: string[] = [];

    switch (topic) {
      case 'addition': {
        const min = diff === 1 ? 6 : diff <= 3 ? 18 : 65;
        const max = diff === 1 ? 25 : diff === 2 ? 55 : diff <= 4 ? 140 : 420;
        const a = this.randInt(min, max);
        const b = this.randInt(min, max);
        const ans = a + b;
        prompt = `${a} + ${b} = ?`;
        answer = String(ans);
        rawDistractors = this.buildNumericDistractors(ans, [10, -10, 2, -2, 1, -1]);
        explanation = `Add ${a} + ${b}: combine ones (${(a % 10) + (b % 10)}) and tens to get ${ans}.`;
        break;
      }

      case 'subtraction': {
        const minB = diff === 1 ? 4 : diff <= 3 ? 14 : 45;
        const maxB = diff === 1 ? 22 : diff === 2 ? 50 : diff <= 4 ? 130 : 320;
        const b = this.randInt(minB, maxB);
        const ans = this.randInt(diff === 1 ? 3 : 12, diff <= 2 ? 40 : 210);
        const a = b + ans;
        prompt = `${a} − ${b} = ?`;
        answer = String(ans);
        rawDistractors = this.buildNumericDistractors(ans, [10, -10, 2, -2, 4, -4]);
        explanation = `${a} − ${b} = ${ans} (check: ${ans} + ${b} = ${a}).`;
        break;
      }

      case 'multiplication': {
        const a =
          diff === 1
            ? this.randInt(2, 9)
            : diff === 2
              ? this.randInt(4, 12)
              : diff <= 4
                ? this.randInt(11, 24)
                : this.randInt(14, 35);
        const b = diff <= 2 ? this.randInt(3, 9) : diff <= 4 ? this.randInt(4, 12) : this.randInt(6, 16);
        const ans = a * b;
        prompt = `${a} × ${b} = ?`;
        answer = String(ans);
        rawDistractors = this.buildNumericDistractors(ans, [a, -a, b, -b, 10, -10]);
        explanation = `${a} × ${b} = ${ans}${a > 10 ? ` (split ${Math.floor(a / 10) * 10}×${b} + ${a % 10}×${b})` : ''}.`;
        break;
      }

      case 'division': {
        const divisor =
          diff === 1
            ? this.randInt(2, 6)
            : diff <= 3
              ? this.randInt(3, 12)
              : this.randInt(6, 18);
        const quotient =
          diff === 1
            ? this.randInt(2, 9)
            : diff <= 3
              ? this.randInt(4, 15)
              : this.randInt(8, 26);
        const dividend = divisor * quotient;
        prompt = `${dividend} ÷ ${divisor} = ?`;
        answer = String(quotient);
        rawDistractors = this.buildNumericDistractors(quotient, [1, -1, 2, -2, divisor - quotient]);
        explanation = `${dividend} ÷ ${divisor} = ${quotient} because ${divisor} × ${quotient} = ${dividend}.`;
        break;
      }

      case 'tables': {
        const maxTable = diff === 1 ? 7 : diff === 2 ? 12 : diff <= 4 ? 15 : 19;
        const a = this.randInt(2, maxTable);
        const b = this.randInt(2, 12);
        const ans = a * b;
        prompt = `${a} × ${b} = ?`;
        answer = String(ans);
        rawDistractors = this.buildNumericDistractors(ans, [a, -a, b, -b, 10]);
        explanation = `From the ${a}× table: ${a} × ${b} = ${ans}.`;
        break;
      }

      case 'fractions': {
        const variant = this.randInt(0, diff >= 4 ? 2 : 1);
        if (variant === 0) {
          // Fraction of a whole number: e.g. 3/4 of 24 = 18
          const pairs: Array<[number, number]> = [
            [1, 2],
            [1, 3],
            [2, 3],
            [1, 4],
            [3, 4],
            [2, 5],
            [3, 5],
            [4, 5],
            [5, 6],
            [3, 8],
          ];
          const [n, d] = this.pickOne(diff <= 2 ? pairs.slice(0, 5) : pairs);
          const mult = this.randInt(2, diff <= 2 ? 6 : 12);
          const whole = d * mult;
          const ans = n * mult;
          challengeType = 'Fraction of Quantity';
          prompt = `${n}/${d} of ${whole} = ?`;
          answer = String(ans);
          rawDistractors = this.buildNumericDistractors(ans, [mult, -mult, 2, -2, whole - ans]);
          explanation = `Divide ${whole} ÷ ${d} = ${mult}, then multiply by ${n} to get ${ans}.`;
        } else if (variant === 1) {
          // Same-denominator fraction sum rendered cleanly
          const d = this.pickOne([4, 5, 6, 8, 10, 12]);
          const n1 = this.randInt(1, d - 2);
          const n2 = this.randInt(1, d - n1);
          const ansStr = formatFraction(n1 + n2, d);
          prompt = `${n1}/${d} + ${n2}/${d} = ?`;
          answer = ansStr;
          const g = gcd(n1 + n2, d);
          const wrong1 = formatFraction(Math.max(1, n1 + n2 - 1), d);
          const wrong2 = formatFraction(n1 + n2 + 1, d + (g > 1 ? 0 : 2));
          const wrong3 = `${n1 + n2}/${d * 2}`;
          rawDistractors = [wrong1, wrong2, wrong3];
          explanation = `Keep denominator ${d}: (${n1} + ${n2})/${d} = ${n1 + n2}/${d}${ansStr !== `${n1 + n2}/${d}` ? ` = ${ansStr}` : ''}.`;
        } else {
          // Simplify fraction
          const simps: Array<[number, number]> = [
            [1, 2],
            [1, 3],
            [2, 3],
            [3, 4],
            [2, 5],
            [3, 5],
            [5, 6],
            [3, 8],
          ];
          const [sn, sd] = this.pickOne(simps);
          const k = this.randInt(2, 5);
          challengeType = 'Simplify the Fraction';
          prompt = `Simplify ${sn * k}/${sd * k}`;
          answer = `${sn}/${sd}`;
          rawDistractors = [`${sn + 1}/${sd + 1}`, `${sn}/${sd + 1}`, `${Math.max(1, sn - 1)}/${sd}`];
          explanation = `Divide top and bottom of ${sn * k}/${sd * k} by ${k} to get ${sn}/${sd}.`;
        }
        break;
      }

      case 'percentages': {
        const pctPool = diff <= 2 ? [10, 20, 25, 50] : diff <= 4 ? [10, 15, 20, 25, 30, 50, 75] : [12, 15, 25, 35, 40, 60, 75, 80];
        const pct = this.pickOne(pctPool);
        // Pick base so result is a clean integer
        const step = pct % 25 === 0 ? 4 : pct % 10 === 0 ? 10 : pct % 5 === 0 ? 20 : 25;
        const base = step * this.randInt(2, diff <= 2 ? 10 : 18);
        const ans = (pct * base) / 100;
        prompt = `${pct}% of ${base} = ?`;
        answer = String(ans);
        rawDistractors = this.buildNumericDistractors(ans, [Math.round(base / 10), -Math.round(base / 10), 5, -5, 10, -10]);
        explanation = `${pct}% of ${base} = (${pct} × ${base}) ÷ 100 = ${ans}.`;
        break;
      }

      case 'squares_roots': {
        const askRoot = this.rng() < 0.5;
        const n =
          diff <= 2
            ? this.randInt(2, 10)
            : diff <= 4
              ? this.randInt(4, 15)
              : this.randInt(7, 22);
        const sq = n * n;
        if (askRoot) {
          prompt = `√${sq} = ?`;
          answer = String(n);
          rawDistractors = this.buildNumericDistractors(n, [1, -1, 2, -2, 3]);
          explanation = `√${sq} = ${n} because ${n} × ${n} = ${sq}.`;
        } else {
          prompt = `${n}² = ?`;
          answer = String(sq);
          rawDistractors = this.buildNumericDistractors(sq, [n, -n, 2 * n, 10, -10]);
          explanation = `${n}² = ${n} × ${n} = ${sq}.`;
        }
        break;
      }

      case 'algebra': {
        if (diff <= 3) {
          const x = this.randInt(3, 18);
          const a = this.randInt(4, 24);
          const addMode = this.rng() < 0.5;
          if (addMode) {
            const total = x + a;
            prompt = `x + ${a} = ${total} → x = ?`;
            answer = String(x);
            rawDistractors = this.buildNumericDistractors(x, [1, -1, 2, -2, 4]);
            explanation = `Subtract ${a} from ${total}: x = ${total} − ${a} = ${x}.`;
          } else {
            const mult = this.randInt(2, 9);
            const total = mult * x;
            prompt = `${mult}x = ${total} → x = ?`;
            answer = String(x);
            rawDistractors = this.buildNumericDistractors(x, [1, -1, 2, -2, mult]);
            explanation = `Divide ${total} by ${mult}: x = ${total} ÷ ${mult} = ${x}.`;
          }
        } else {
          const m = this.randInt(2, 7);
          const x = this.randInt(2, 14);
          const c = this.randInt(3, 19);
          const plus = this.rng() < 0.5;
          const rhs = plus ? m * x + c : m * x - c;
          prompt = plus ? `${m}x + ${c} = ${rhs} → x = ?` : `${m}x − ${c} = ${rhs} → x = ?`;
          answer = String(x);
          rawDistractors = this.buildNumericDistractors(x, [1, -1, 2, -2, 3]);
          explanation = plus
            ? `First subtract ${c}: ${m}x = ${rhs - c}. Then divide by ${m}: x = ${x}.`
            : `First add ${c}: ${m}x = ${rhs + c}. Then divide by ${m}: x = ${x}.`;
        }
        break;
      }

      case 'patterns': {
        const kind = this.randInt(0, diff >= 3 ? 2 : 1);
        if (kind === 0) {
          // Arithmetic sequence
          const start = this.randInt(2, 15);
          const step = this.randInt(2, diff <= 2 ? 7 : 14);
          const seq = [start, start + step, start + 2 * step, start + 3 * step];
          const ans = start + 4 * step;
          prompt = `${seq.join(', ')}, ?`;
          answer = String(ans);
          rawDistractors = this.buildNumericDistractors(ans, [step, -step, 2, -2, 4]);
          explanation = `Each term increases by +${step}: ${seq[3]} + ${step} = ${ans}.`;
        } else if (kind === 1) {
          // Geometric ×2 or ×3
          const ratio = diff >= 4 && this.rng() < 0.4 ? 3 : 2;
          const start = this.randInt(1, ratio === 3 ? 3 : 5);
          const seq = [start, start * ratio, start * ratio ** 2, start * ratio ** 3];
          const ans = start * ratio ** 4;
          prompt = `${seq.join(', ')}, ?`;
          answer = String(ans);
          rawDistractors = this.buildNumericDistractors(ans, [seq[3], -Math.floor(ans / 4), ratio * 2, -ratio]);
          explanation = `Multiply each term by ${ratio}: ${seq[3]} × ${ratio} = ${ans}.`;
        } else {
          // Growing step (+2, +4, +6, +8) or squares
          challengeType = 'Identify the Pattern';
          const base = this.randInt(1, 6);
          const d0 = this.randInt(2, 4);
          const s1 = base;
          const s2 = s1 + d0;
          const s3 = s2 + d0 + 2;
          const s4 = s3 + d0 + 4;
          const ans = s4 + d0 + 6;
          prompt = `${s1}, ${s2}, ${s3}, ${s4}, ?`;
          answer = String(ans);
          rawDistractors = this.buildNumericDistractors(ans, [2, -2, 4, -4, 6]);
          explanation = `Differences grow by +2 each step (+${d0}, +${d0 + 2}, +${d0 + 4}, +${d0 + 6}): ${s4} + ${d0 + 6} = ${ans}.`;
        }
        break;
      }

      case 'mixed':
      default: {
        const pattern = this.randInt(0, diff >= 3 ? 2 : 1);
        if (pattern === 0) {
          const a = this.randInt(2, diff <= 2 ? 7 : 12);
          const b = this.randInt(2, diff <= 2 ? 8 : 12);
          const c = this.randInt(3, diff <= 2 ? 15 : 35);
          const ans = a * b + c;
          prompt = `${a} × ${b} + ${c} = ?`;
          answer = String(ans);
          rawDistractors = this.buildNumericDistractors(ans, [a * (b + c) - ans, 10, -10, a, -a]);
          explanation = `Multiply first: ${a} × ${b} = ${a * b}, then add ${c} = ${ans}.`;
        } else if (pattern === 1) {
          const c = this.randInt(2, diff <= 2 ? 6 : 11);
          const b = this.randInt(2, diff <= 2 ? 7 : 10);
          const prod = b * c;
          const a = prod + this.randInt(4, 28);
          const ans = a - prod;
          prompt = `${a} − ${b} × ${c} = ?`;
          answer = String(ans);
          rawDistractors = this.buildNumericDistractors(ans, [10, -10, b, -b, c]);
          explanation = `Multiply first: ${b} × ${c} = ${prod}, then subtract: ${a} − ${prod} = ${ans}.`;
        } else {
          const d = this.randInt(2, 8);
          const q = this.randInt(3, 12);
          const x = this.randInt(4, d * q - 2);
          const y = d * q - x;
          prompt = `(${x} + ${y}) ÷ ${d} = ?`;
          answer = String(q);
          rawDistractors = this.buildNumericDistractors(q, [1, -1, 2, -2, d]);
          explanation = `Solve brackets first: ${x} + ${y} = ${x + y}, then ${x + y} ÷ ${d} = ${q}.`;
        }
        break;
      }
    }

    const { choices, correctIndex } = this.shuffleChoices(answer, rawDistractors);
    return {
      id,
      key: `${topic}:${prompt}`,
      topic,
      challengeType: opts?.isBoss ? 'Boss Core Trial' : opts?.isBonus ? 'Bonus Crystal Challenge' : challengeType,
      difficulty: diff,
      difficultyLabel: getDifficultyLabel(diff),
      prompt,
      answer,
      choices,
      correctIndex,
      explanation,
      isBonus: opts?.isBonus,
      isBoss: opts?.isBoss,
    };
  }
}

export function validateQuestionIntegrity(q: MathQuestion): boolean {
  if (!q.prompt || !q.answer || !q.explanation) return false;
  if (q.choices.length !== 3) return false;
  const unique = new Set(q.choices);
  if (unique.size !== 3) return false;
  if (q.choices[q.correctIndex] !== q.answer) return false;
  return true;
}
