import {
  collection,
  doc,
  type DocumentData,
  getDoc,
  getDocs,
  type QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  DEVILMAN_TEST_IDS,
  type DevilmanTestResults,
  type HumanityVerdict,
} from '../constants/psychometrics';
import type {
  Character,
  Question,
  ThovpiAnswers,
  ThovpiCareer,
  ThovpiCareerMatch,
  ThovpiChasideCode,
  ThovpiQuestion,
  ThovpiResponseField,
  ThovpiResponseScales,
  ThovpiResults,
} from '../types';

export interface LoadedGameSession {
  questions: Question[];
  characters: Character[];
}

export interface LoadedThovpiTest {
  questions: ThovpiQuestion[];
  responseScales: ThovpiResponseScales;
  careers: ThovpiCareer[];
}

export interface SaveTestAttemptParams {
  uid: string;
  gameId: string;
  gameTitle?: string;
  questions: Question[];
  answers: Record<string, number>;
  devilmanResults: DevilmanTestResults | null;
  humanityVerdict: HumanityVerdict | null;
  oceanResults: ReturnType<typeof import('../utils/scoring').calculateTestResults> | null;
}

export interface SaveThovpiTestAttemptParams {
  uid: string;
  gameId: string;
  gameTitle?: string;
  questions: ThovpiQuestion[];
  answers: ThovpiAnswers;
  results: ThovpiResults;
  careerMatches: ThovpiCareerMatch[];
}

export async function loadGameSession(gameId: string): Promise<LoadedGameSession> {
  const gameDoc = await getDoc(doc(db, 'games', gameId));
  const gameData = gameDoc.data();
  const testIds = Array.isArray(gameData?.testIds)
    ? gameData.testIds.filter((testId): testId is string => typeof testId === 'string')
    : [];

  if (!testIds.length) {
    throw new Error('NO_TESTS_ASSIGNED');
  }

  const targetTestId = testIds.includes('mbti_ocean') ? 'mbti_ocean' : testIds[0];
  const snapshot = await getDocs(collection(db, 'tests', targetTestId, 'questions'));
  const questions = snapshot.docs
    .map((questionDocument) => ({
      ...questionDocument.data(),
      id: questionDocument.id,
    } as Question))
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0));

  const charsSnapshot = await getDocs(collection(db, 'games', gameId, 'characters'));
  const characters = charsSnapshot.empty
    ? []
    : charsSnapshot.docs.map((charDoc) => ({
        ...charDoc.data(),
        id: charDoc.id,
      } as Character));

  return { questions, characters };
}

export async function loadThovpiTest(testId: string): Promise<LoadedThovpiTest> {
  const [testSnapshot, questionsSnapshot, careerCategoriesSnapshot] = await Promise.all([
    getDoc(doc(db, 'tests', testId)),
    getDocs(collection(db, 'tests', testId, 'questions')),
    getDocs(collection(db, 'tests', testId, 'career_categories')),
  ]);

  if (!testSnapshot.exists()) {
    throw new Error(`TEST_NOT_FOUND:${testId}`);
  }
  if (questionsSnapshot.empty) {
    throw new Error(`NO_QUESTIONS:${testId}`);
  }

  const scalesData = testSnapshot.data().responseScales;
  if (
    !scalesData
    || !isStringArray(scalesData.aptitude)
    || !isStringArray(scalesData.sectionRating)
    || scalesData.aptitude.length !== 5
    || scalesData.sectionRating.length !== 5
  ) {
    throw new Error(`INVALID_RESPONSE_SCALES:${testId}`);
  }

  const questions = questionsSnapshot.docs
    .map((questionDocument) => parseThovpiQuestion(
      questionDocument.id,
      questionDocument.data(),
    ))
    .sort((left, right) => left.order - right.order);

  if (questions.length !== 125) {
    throw new Error(`INVALID_QUESTION_COUNT:${questions.length}`);
  }
  const jokeOrders = questions
    .filter((question) => question.category === 'joke')
    .map((question) => question.order);
  if (
    jokeOrders.length !== 5
    || jokeOrders.some((order, index) => order !== [15, 41, 77, 100, 118][index])
  ) {
    throw new Error('INVALID_JOKE_QUESTION_SET');
  }
  const careers = parseThovpiCareerCategories(careerCategoriesSnapshot.docs);

  return {
    questions,
    careers,
    responseScales: {
      aptitude: scalesData.aptitude,
      sectionRating: scalesData.sectionRating,
    },
  };
}

function parseThovpiCareerCategories(
  categoryDocuments: QueryDocumentSnapshot<DocumentData>[],
): ThovpiCareer[] {
  if (categoryDocuments.length !== 11) {
    throw new Error(`INVALID_CAREER_CATEGORY_COUNT:${categoryDocuments.length}`);
  }

  const careersById = new Map<string, ThovpiCareer>();
  categoryDocuments.forEach((categoryDocument) => {
    const categoryData = categoryDocument.data();
    if (
      typeof categoryData.name !== 'string'
      || typeof categoryData.order !== 'number'
      || !Array.isArray(categoryData.careers)
    ) {
      throw new Error(`INVALID_CAREER_CATEGORY:${categoryDocument.id}`);
    }

    categoryData.careers.forEach((value: unknown, index: number) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`INVALID_CAREER:${categoryDocument.id}:${index}`);
      }

      const careerData = value as Record<string, unknown>;
      if (
        typeof careerData.id !== 'string'
        || typeof careerData.name !== 'string'
        || typeof careerData.order !== 'number'
        || !Array.isArray(careerData.chasideCodes)
        || !careerData.chasideCodes.length
        || !careerData.chasideCodes.every(isThovpiChasideCode)
      ) {
        throw new Error(`INVALID_CAREER:${categoryDocument.id}:${index}`);
      }

      const careerOrder = categoryData.order * 1000 + careerData.order;
      const existing = careersById.get(careerData.id);
      if (existing) {
        if (existing.name !== careerData.name) {
          throw new Error(`DUPLICATE_CAREER_ID:${careerData.id}`);
        }
        existing.categories = [...new Set([...existing.categories, categoryData.name])];
        existing.chasideCodes = [...new Set([
          ...existing.chasideCodes,
          ...(careerData.chasideCodes as ThovpiChasideCode[]),
        ])];
        existing.order = Math.min(existing.order, careerOrder);
      } else {
        careersById.set(careerData.id, {
          id: careerData.id,
          name: careerData.name,
          categories: [categoryData.name],
          order: careerOrder,
          chasideCodes: careerData.chasideCodes as ThovpiChasideCode[],
        });
      }
    });
  });

  if (careersById.size !== 125) {
    throw new Error(`INVALID_CAREER_COUNT:${careersById.size}`);
  }
  return [...careersById.values()].sort((left, right) => left.order - right.order);
}

function isThovpiChasideCode(value: unknown): value is ThovpiChasideCode {
  return ['C', 'H', 'A', 'S', 'I', 'D', 'E'].includes(String(value));
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function parseThovpiQuestion(id: string, data: Record<string, unknown>): ThovpiQuestion {
  const isSection = (value: unknown) => ['A', 'B', 'C', 'D'].includes(String(value));
  const expectedResponseFields: ThovpiResponseField[] = data.section === 'B'
    ? ['aptitude']
    : ['sectionRating'];
  const responseFields = data.responseFields;
  const expectedHollandRatingField = data.section === 'B' ? 'aptitude' : 'sectionRating';

  if (
    typeof data.order !== 'number'
    || typeof data.text !== 'string'
    || !isSection(data.section)
    || (data.category !== 'scored' && data.category !== 'joke')
    || typeof data.isScored !== 'boolean'
    || !Array.isArray(responseFields)
    || responseFields.length !== expectedResponseFields.length
    || !responseFields.every((field, index) => field === expectedResponseFields[index])
    || ((data.category === 'joke') !== (data.isScored === false))
  ) {
    throw new Error(`INVALID_QUESTION:${id}`);
  }

  if (
    data.isScored
    && (
      typeof data.holland !== 'string'
      || typeof data.intelligence !== 'string'
      || typeof data.chaside !== 'string'
      || data.hollandRatingField !== expectedHollandRatingField
    )
  ) {
    throw new Error(`INVALID_SCORING_MAPPING:${id}`);
  }

  return { ...data, id } as ThovpiQuestion;
}

export async function saveThovpiTestAttempt({
  uid,
  gameId,
  gameTitle,
  questions,
  answers,
  results,
  careerMatches,
}: SaveThovpiTestAttemptParams): Promise<void> {
  if (careerMatches.length !== 10) {
    throw new Error(`THOVPI_INVALID_CAREER_TOP_COUNT:${careerMatches.length}`);
  }

  const resolvedGameTitle = gameTitle || 'THOVPI-120';
  const careerTop10 = careerMatches.map((match, index) => ({
    rank: index + 1,
    careerId: match.career.id,
    name: match.career.name,
    categories: match.career.categories,
    chasideCodes: match.career.chasideCodes,
    score: match.score,
    naturalScore: match.naturalScore,
    matchedAreas: match.matchedAreas,
  }));
  const detailedResponses = questions.map((question) => ({
    questionId: question.id,
    order: question.order,
    text: question.text,
    section: question.section,
    category: question.category,
    isScored: question.isScored,
    responseFields: question.responseFields,
    holland: question.holland ?? null,
    intelligence: question.intelligence ?? null,
    chaside: question.chaside ?? null,
    hollandRatingField: question.hollandRatingField ?? null,
    answer: typeof answers[question.id] === 'number' ? answers[question.id] : null,
  }));
  const updatedAt = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(doc(db, 'users', uid, 'test_attempts', 'thovpi_120'), {
    testId: 'thovpi_120',
    gameId,
    gameTitle: resolvedGameTitle,
    answeredScored: results.answeredScored,
    holland: results.holland,
    intelligences: results.intelligences,
    chaside: results.chaside,
    careerTop10,
    detailedResponses,
    updatedAt,
  });
  batch.set(
    doc(db, 'users', uid),
    {
      latestResult: {
        gameId,
        thovpiTest: {
          testId: 'thovpi_120',
          gameTitle: resolvedGameTitle,
          holland: results.holland,
          intelligences: results.intelligences,
          chaside: results.chaside,
          careerTop10,
          updatedAt,
        },
      },
    },
    { merge: true },
  );

  await batch.commit();
}

export async function loadDevilmanTestQuestions(): Promise<Question[]> {
  const questionSets = await Promise.all(
    DEVILMAN_TEST_IDS.map(async (testId) => ({
      testId,
      snapshot: await getDocs(collection(db, 'tests', testId, 'questions')),
    })),
  );

  const missingTestIds = questionSets
    .filter(({ snapshot }) => snapshot.empty)
    .map(({ testId }) => testId);

  if (missingTestIds.length) {
    throw new Error(`MISSING_TESTS:${missingTestIds.join(', ')}`);
  }

  return questionSets.flatMap(({ testId, snapshot }) =>
    snapshot.docs
      .map((questionDocument) => ({
        ...questionDocument.data(),
        id: `${testId}_${questionDocument.id}`,
      } as Question))
      .sort((left, right) => (left.order ?? 0) - (right.order ?? 0)),
  );
}

export async function saveTestAttempt({
  uid,
  gameId,
  gameTitle,
  questions,
  answers,
  devilmanResults,
  humanityVerdict,
  oceanResults,
}: SaveTestAttemptParams): Promise<void> {
  if (devilmanResults) {
    if (!humanityVerdict) {
      throw new Error('HUMANITY_VERDICT_MISSING');
    }

    const detailedResponses = questions.map((question) => ({
      questionId: question.id,
      testId: question.system ?? '',
      order: question.order ?? null,
      text: question.text ?? '',
      trait: question.trait ?? null,
      dimension: question.dimension ?? null,
      direction: question.direction ?? null,
      answer: answers[question.id] ?? null,
    }));

    await setDoc(doc(db, 'users', uid, 'test_attempts', 'devilman_humanity'), {
      testId: 'devilman_humanity',
      gameId,
      gameTitle: gameTitle || 'Prueba de humanidad',
      scl90: devilmanResults.scl90,
      darkTriad: devilmanResults.darkTriad,
      humanityVerdict,
      detailedResponses,
      updatedAt: serverTimestamp(),
    });

    await setDoc(
      doc(db, 'users', uid),
      {
        latestResult: {
          gameId,
          devilmanTest: {
            testId: 'devilman_humanity',
            outcome: humanityVerdict.outcome,
            infectionIndex: humanityVerdict.infectionIndex,
            demonIndex: humanityVerdict.demonIndex,
            humanityAnchor: humanityVerdict.humanityAnchor,
            susceptibilityLevel: humanityVerdict.susceptibilityLevel,
            scl90: {
              igs: devilmanResults.scl90.globalIndices.igs,
              igsNormalized: devilmanResults.scl90.globalIndices.igsNormalized,
              stp: devilmanResults.scl90.globalIndices.stp,
              psdi: devilmanResults.scl90.globalIndices.psdi,
            },
            darkTriad: devilmanResults.darkTriad.profileMatch,
            updatedAt: serverTimestamp(),
          },
        },
      },
      { merge: true },
    );
    return;
  }

  if (!oceanResults) return;

  const detailedResponses = questions.map((q) => ({
    questionId: q.id,
    order: q.order ?? null,
    text: q.text ?? '',
    system: q.system ?? '',
    trait: q.trait ?? null,
    pole: q.pole ?? null,
    direction: q.direction ?? null,
    answer: answers[q.id] ?? null,
  }));

  await setDoc(doc(db, 'users', uid, 'test_attempts', 'mbti_ocean'), {
    testId: 'mbti_ocean',
    gameId,
    gameTitle: gameTitle || 'Test Psicológico',
    oceanSummary: oceanResults.oceanSummary,
    mbtiSummary: oceanResults.mbtiSummary,
    bigFive: oceanResults.bigFive,
    mbti: oceanResults.mbti,
    detailedResponses,
    updatedAt: serverTimestamp(),
  });

  await setDoc(
    doc(db, 'users', uid),
    {
      latestResult: {
        gameId,
        oceanSummary: oceanResults.oceanSummary,
        mbtiSummary: oceanResults.mbtiSummary,
        updatedAt: serverTimestamp(),
      },
    },
    { merge: true },
  );
}