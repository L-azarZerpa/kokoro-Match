// adminTool.js
import 'dotenv/config';
import fs from 'node:fs/promises';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

let db;

async function commitInChunks(items, buildOp) {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const batch = db.batch();
    const slice = items.slice(i, i + CHUNK_SIZE);
    slice.forEach((item, idx) => buildOp(batch, item, i + idx));
    await batch.commit();
  }
}

async function upsertTestsCollection({
  collectionName = 'tests',
  tests = [],
  pruneQuestions = false,
  replaceTestDocuments = false,
}) {
  for (const testItem of tests) {
    const { id, questions = [], careerCategories = [], ...testData } = testItem;
    if (typeof id !== 'string' || !id) {
      throw new Error('Cada test en el JSON debe tener un campo "id".');
    }
    if (!Array.isArray(questions)) {
      throw new Error(`El test "${id}" debe tener un arreglo "questions".`);
    }
    if (!Array.isArray(careerCategories)) {
      throw new Error(`El test "${id}" debe tener un arreglo "careerCategories".`);
    }

    const testReference = db.doc(`${collectionName}/${id}`);
    if (replaceTestDocuments) {
      await testReference.set(testData);
    } else {
      await testReference.set(testData, { merge: true });
    }

    if (questions.length > 0) {
      await commitInChunks(questions, (batch, q, idx) => {
        const order = q.order ?? idx + 1;
        const qId = q.id ?? `q_${String(order).padStart(3, '0')}`;
        const qRef = db.doc(`${collectionName}/${id}/questions/${qId}`);
        const { id: _ignoredId, ...qPayload } = q;

        batch.set(qRef, {
          order,
          ...qPayload,
        });
      });

      if (pruneQuestions) {
        const expectedQuestionIds = new Set(
          questions.map((question, index) =>
            question.id ?? `q_${String(question.order ?? index + 1).padStart(3, '0')}`,
          ),
        );
        const existingQuestions = await db
          .collection(`${collectionName}/${id}/questions`)
          .get();
        const staleQuestions = existingQuestions.docs.filter(
          (questionDocument) => !expectedQuestionIds.has(questionDocument.id),
        );
        await commitInChunks(staleQuestions, (batch, questionDocument) => {
          batch.delete(questionDocument.ref);
        });
        if (staleQuestions.length > 0) {
          console.log(
            `Eliminadas ${staleQuestions.length} preguntas obsoletas de ${collectionName}/${id}/questions.`,
          );
        }
      }
    }

    if (careerCategories.length > 0) {
      await commitInChunks(careerCategories, (batch, category) => {
        const categoryRef = db.doc(
          `${collectionName}/${id}/career_categories/${category.id}`,
        );
        batch.set(categoryRef, {
          name: category.name,
          order: category.order,
          careers: category.careers,
        });
      });
    }

    console.log(
      `Guardado ${collectionName}/${id} (${questions.length} preguntas, ${careerCategories.length} categorías de carreras).`,
    );
  }
}

async function upsertGameCharacters({ gameId, characters = [] }) {
  await commitInChunks(characters, (batch, character) => {
    const { id, ...characterData } = character;
    if (!id) {
      throw new Error('Cada personaje en el JSON debe tener un campo "id".');
    }

    const charRef = db.doc(`games/${gameId}/characters/${id}`);
    batch.set(charRef, characterData, { merge: true });
  });

  console.log(`Guardados ${characters.length} personajes en games/${gameId}/characters.`);
}

async function uploadThovpiTest() {
  const rawTest = JSON.parse(
    await fs.readFile(new URL('./thovpi_120.json', import.meta.url), 'utf8')
  );
  const careerCatalog = JSON.parse(
    await fs.readFile(new URL('./thovpi_careers.json', import.meta.url), 'utf8')
  );
  if (!rawTest || typeof rawTest.id !== 'string' || !Array.isArray(rawTest.questions)) {
    throw new Error('thovpi_120.json debe contener un id y un arreglo questions.');
  }
  if (
    !careerCatalog
    || careerCatalog.testId !== rawTest.id
    || !Array.isArray(careerCatalog.categories)
    || !Array.isArray(careerCatalog.careerChasideOverrides)
  ) {
    throw new Error('thovpi_careers.json debe tener el testId y los arreglos categories y careerChasideOverrides.');
  }
  if (
    rawTest.questions.length !== 120
    || rawTest.questionCount !== 120
    || rawTest.scoredQuestionCount !== 120
  ) {
    throw new Error(`THOVPI debe tener 120 preguntas puntuables; se encontraron ${rawTest.questions.length}.`);
  }
  if (rawTest.questions.some((question, index) =>
    question.category !== 'scored'
    || question.isScored !== true
    || question.order !== index + 1
    || question.id !== `q_${String(index + 1).padStart(3, '0')}`,
  )) {
    throw new Error('Las preguntas THOVPI deben estar puntuadas y numeradas consecutivamente del 1 al 120.');
  }

  const careerCategories = buildThovpiCareerCategories(careerCatalog);
  const uniqueCareerIds = new Set(
    careerCategories.flatMap((category) => category.careers.map((career) => career.id)),
  );
  if (careerCategories.length !== 11 || uniqueCareerIds.size !== 125) {
    throw new Error(
      `El catálogo debe tener 11 categorías y 125 carreras únicas; se encontraron ${careerCategories.length} categorías y ${uniqueCareerIds.size} carreras.`,
    );
  }

  console.log(
    `Subiendo tests/${rawTest.id} (${rawTest.questions.length} preguntas, ${uniqueCareerIds.size} carreras)...`,
  );
  await upsertTestsCollection({
    tests: [{
      ...rawTest,
      careerCategories,
    }],
    pruneQuestions: true,
    replaceTestDocuments: true,
  });
  console.log('Importación del THOVPI terminada.');
}

function buildThovpiCareerCategories(careerCatalog) {
  const validChasideCodes = new Set(['C', 'H', 'A', 'S', 'I', 'D', 'E']);
  const overrides = new Map();
  careerCatalog.careerChasideOverrides.forEach((override) => {
    if (
      !override
      || typeof override.name !== 'string'
      || !Array.isArray(override.chasideCodes)
      || !override.chasideCodes.length
      || override.chasideCodes.some((code) => !validChasideCodes.has(code))
    ) {
      throw new Error('Cada cruce de carrera debe tener un nombre y códigos CHASIDE válidos.');
    }
    overrides.set(normalizeCareerId(override.name), override.chasideCodes);
  });

  const usedOverrides = new Set();
  const categories = careerCatalog.categories.map((category) => {
    if (
      !category
      || typeof category.id !== 'string'
      || typeof category.name !== 'string'
      || typeof category.order !== 'number'
      || !Array.isArray(category.chasideCodes)
      || !category.chasideCodes.length
      || category.chasideCodes.some((code) => !validChasideCodes.has(code))
      || !Array.isArray(category.careers)
      || !category.careers.length
    ) {
      throw new Error('Cada categoría debe tener nombre, orden, códigos CHASIDE y carreras.');
    }

    return {
      id: category.id,
      name: category.name,
      order: category.order,
      careers: category.careers.map((careerEntry, index) => {
        const name = typeof careerEntry === 'string' ? careerEntry : careerEntry?.name;
        if (typeof name !== 'string' || !name.trim()) {
          throw new Error(`Nombre de carrera inválido en la categoría "${category.name}".`);
        }

        const id = normalizeCareerId(name);
        const overrideCodes = overrides.get(id);
        if (overrideCodes) usedOverrides.add(id);
        return {
          id,
          name: name.trim(),
          order: index + 1,
          chasideCodes: overrideCodes || category.chasideCodes,
        };
      }),
    };
  });

  const missingOverrides = [...overrides.keys()].filter((id) => !usedOverrides.has(id));
  if (missingOverrides.length > 0) {
    throw new Error(`Hay cruces CHASIDE para carreras que no existen: ${missingOverrides.join(', ')}.`);
  }
  return categories;
}

function normalizeCareerId(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function uploadGameCharacters() {
  const GAME_ID = '7u74UUbUjOGEG20rHYsu';
  const rawCharacters = JSON.parse(
    await fs.readFile(new URL('./devilman_characters.json', import.meta.url), 'utf8')
  );

  console.log(`3. Subiendo personajes a games/${GAME_ID}/characters...`);
  await upsertGameCharacters({
    gameId: GAME_ID,
    characters: rawCharacters,
  });
}

async function run() {
  const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error('Define EXPO_PUBLIC_FIREBASE_PROJECT_ID en .env.');
  }
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new Error(
      'Define GOOGLE_APPLICATION_CREDENTIALS en .env con la ruta local a la clave de una cuenta de servicio.',
    );
  }

  initializeApp({
    credential: applicationDefault(),
    projectId,
  });
  db = getFirestore();

  const mode = process.argv[2] || 'tests';

  if (mode === 'tests' || mode === 'test') {
    await uploadThovpiTest();
    return;
  }
  if (mode === 'characters') {
    await uploadGameCharacters();
    return;
  }

  throw new Error(`Modo desconocido "${mode}". Usa "tests" o "characters".`);
}

run().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});