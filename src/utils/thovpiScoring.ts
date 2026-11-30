import type {
  ThovpiAnswers,
  ThovpiChasideCode,
  ThovpiHollandDimension,
  ThovpiIntelligenceCode,
  ThovpiQuestion,
  ThovpiResults,
  ThovpiSection,
} from '../types';

interface ScoreTotal {
  sum: number;
  count: number;
}

const SECTIONS: ThovpiSection[] = ['A', 'B', 'C', 'D'];

const HOLLAND_LABELS: Record<ThovpiHollandDimension, string> = {
  R: 'Realista',
  I: 'Investigador',
  A: 'Artístico',
  S: 'Social',
  E: 'Emprendedor',
  C: 'Convencional',
};

const INTELLIGENCE_LABELS: Record<ThovpiIntelligenceCode, string> = {
  LI: 'Lingüística',
  LM: 'Lógico-matemática',
  VE: 'Visual-espacial',
  CK: 'Corporal-kinestésica',
  MU: 'Musical-rítmica',
  IP: 'Interpersonal',
  IN: 'Intrapersonal',
  NA: 'Naturalista',
};

const CHASIDE_LABELS: Record<ThovpiChasideCode, string> = {
  C: 'Ciencias administrativas y contables',
  H: 'Humanidades, ciencias sociales y jurídicas',
  A: 'Artística',
  S: 'Ciencias de la salud',
  I: 'Enseñanzas técnicas e ingenierías',
  D: 'Defensa y seguridad',
  E: 'Ciencias experimentales',
};

function createTotal(): ScoreTotal {
  return { sum: 0, count: 0 };
}

function average(total: ScoreTotal, label: string): number {
  if (!total.count) {
    throw new Error(`THOVPI_NO_RESPONSES:${label}`);
  }
  return total.sum / total.count;
}

function toPercent(value: number, questionId: string, field: string): number {
  if (!Number.isInteger(value) || value < 1 || value > 5) {
    throw new Error(`THOVPI_INVALID_ANSWER:${questionId}:${field}`);
  }
  return (value - 1) * 25;
}

function readPercent(
  answers: ThovpiAnswers,
  question: ThovpiQuestion,
  field: 'sectionRating' | 'aptitude',
): number {
  const value = answers[question.id];
  if (typeof value !== 'number') {
    throw new Error(`THOVPI_MISSING_ANSWER:${question.id}:${field}`);
  }
  return toPercent(value, question.id, field);
}

function add(total: ScoreTotal, value: number) {
  total.sum += value;
  total.count += 1;
}

export function calculateThovpiResults(
  questions: ThovpiQuestion[],
  answers: ThovpiAnswers,
): ThovpiResults {
  const hollandTotals: Record<
    ThovpiHollandDimension,
    Record<ThovpiSection, ScoreTotal>
  > = {
    R: { A: createTotal(), B: createTotal(), C: createTotal(), D: createTotal() },
    I: { A: createTotal(), B: createTotal(), C: createTotal(), D: createTotal() },
    A: { A: createTotal(), B: createTotal(), C: createTotal(), D: createTotal() },
    S: { A: createTotal(), B: createTotal(), C: createTotal(), D: createTotal() },
    E: { A: createTotal(), B: createTotal(), C: createTotal(), D: createTotal() },
    C: { A: createTotal(), B: createTotal(), C: createTotal(), D: createTotal() },
  };
  const intelligenceTotals: Record<ThovpiIntelligenceCode, {
    interest: ScoreTotal;
    aptitude: ScoreTotal;
  }> = {
    LI: { interest: createTotal(), aptitude: createTotal() },
    LM: { interest: createTotal(), aptitude: createTotal() },
    VE: { interest: createTotal(), aptitude: createTotal() },
    CK: { interest: createTotal(), aptitude: createTotal() },
    MU: { interest: createTotal(), aptitude: createTotal() },
    IP: { interest: createTotal(), aptitude: createTotal() },
    IN: { interest: createTotal(), aptitude: createTotal() },
    NA: { interest: createTotal(), aptitude: createTotal() },
  };
  const chasideTotals: Record<ThovpiChasideCode, {
    interest: ScoreTotal;
    aptitude: ScoreTotal;
    hollandRelated: ScoreTotal;
    intelligenceInterest: ScoreTotal;
    intelligenceAptitude: ScoreTotal;
  }> = {
    C: { interest: createTotal(), aptitude: createTotal(), hollandRelated: createTotal(), intelligenceInterest: createTotal(), intelligenceAptitude: createTotal() },
    H: { interest: createTotal(), aptitude: createTotal(), hollandRelated: createTotal(), intelligenceInterest: createTotal(), intelligenceAptitude: createTotal() },
    A: { interest: createTotal(), aptitude: createTotal(), hollandRelated: createTotal(), intelligenceInterest: createTotal(), intelligenceAptitude: createTotal() },
    S: { interest: createTotal(), aptitude: createTotal(), hollandRelated: createTotal(), intelligenceInterest: createTotal(), intelligenceAptitude: createTotal() },
    I: { interest: createTotal(), aptitude: createTotal(), hollandRelated: createTotal(), intelligenceInterest: createTotal(), intelligenceAptitude: createTotal() },
    D: { interest: createTotal(), aptitude: createTotal(), hollandRelated: createTotal(), intelligenceInterest: createTotal(), intelligenceAptitude: createTotal() },
    E: { interest: createTotal(), aptitude: createTotal(), hollandRelated: createTotal(), intelligenceInterest: createTotal(), intelligenceAptitude: createTotal() },
  };

  const scoredQuestions = questions.filter(
    (question) => question.isScored && question.category !== 'joke',
  );
  if (!scoredQuestions.length) {
    throw new Error('THOVPI_NO_SCORED_QUESTIONS');
  }

  scoredQuestions.forEach((question) => {
    if (
      !question.holland
      || !question.intelligence
      || !question.chaside
      || !question.hollandRatingField
    ) {
      throw new Error(`THOVPI_SCORING_MAPPING_MISSING:${question.id}`);
    }

    const responseField = question.responseFields[0];
    if (question.responseFields.length !== 1 || !responseField) {
      throw new Error(`THOVPI_INVALID_RESPONSE_FIELDS:${question.id}`);
    }

    const responseScore = readPercent(answers, question, responseField);

    add(hollandTotals[question.holland][question.section], responseScore);
    add(chasideTotals[question.chaside].hollandRelated, responseScore);

    if (question.section === 'B') {
      add(intelligenceTotals[question.intelligence].aptitude, responseScore);
      add(chasideTotals[question.chaside].aptitude, responseScore);
      add(chasideTotals[question.chaside].intelligenceAptitude, responseScore);
    } else if (question.section === 'C' || question.section === 'D') {
      add(intelligenceTotals[question.intelligence].interest, responseScore);
      add(chasideTotals[question.chaside].interest, responseScore);
      add(chasideTotals[question.chaside].intelligenceInterest, responseScore);
    }
  });

  const holland = (Object.keys(HOLLAND_LABELS) as ThovpiHollandDimension[])
    .map((dimension) => {
      const parts = Object.fromEntries(
        SECTIONS.map((section) => [
          section,
          average(hollandTotals[dimension][section], `${dimension}:${section}`),
        ]),
      ) as Record<ThovpiSection, number>;

      return {
        dimension,
        label: HOLLAND_LABELS[dimension],
        score: SECTIONS.reduce((sum, section) => sum + parts[section], 0) / SECTIONS.length,
        parts,
      };
    })
    .sort((left, right) => right.score - left.score);

  const intelligences = (Object.keys(INTELLIGENCE_LABELS) as ThovpiIntelligenceCode[])
    .map((dimension) => {
      const totals = intelligenceTotals[dimension];
      const affinity = average(totals.interest, `${dimension}:interest`);
      const aptitude = average(totals.aptitude, `${dimension}:aptitude`);
      return {
        dimension,
        label: INTELLIGENCE_LABELS[dimension],
        affinity,
        aptitude,
        combined: (affinity + aptitude) / 2,
      };
    })
    .sort((left, right) => right.combined - left.combined);

  const chaside = (Object.keys(CHASIDE_LABELS) as ThovpiChasideCode[])
    .map((area) => {
      const totals = chasideTotals[area];
      const interest = average(totals.interest, `${area}:interest`);
      const aptitude = average(totals.aptitude, `${area}:aptitude`);
      const combined = (interest + aptitude) / 2;
      const hollandRelated = average(totals.hollandRelated, `${area}:holland`);
      const intelligenceInterest = average(
        totals.intelligenceInterest,
        `${area}:intelligence_interest`,
      );
      const intelligenceAptitude = average(
        totals.intelligenceAptitude,
        `${area}:intelligence_aptitude`,
      );
      const intelligenceRelated = (intelligenceInterest + intelligenceAptitude) / 2;

      return {
        area,
        label: CHASIDE_LABELS[area],
        interest,
        aptitude,
        combined,
        hollandRelated,
        intelligenceRelated,
        integrated: combined * 0.5 + hollandRelated * 0.25 + intelligenceRelated * 0.25,
      };
    })
    .sort((left, right) => right.integrated - left.integrated);

  return {
    answeredScored: scoredQuestions.length,
    holland,
    intelligences,
    chaside,
  };
}
