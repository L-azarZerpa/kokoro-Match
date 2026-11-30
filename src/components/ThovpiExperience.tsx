import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState, type ElementRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import AccountActions from './AccountActions';
import ThovpiResultsView from './ThovpiResultsView';
import { QUESTIONS_PER_PAGE } from '../constants/psychometrics';
import { auth } from '../services/firebase';
import { loadThovpiTest, saveThovpiTestAttempt } from '../services/gameTestsService';
import type {
  Feedback,
  GameDetailScreenProps,
  ThovpiAnswers,
  ThovpiCareer,
  ThovpiQuestion,
  ThovpiResponseField,
  ThovpiResponseScales,
  ThovpiResults,
  ThovpiSection,
} from '../types';
import { rankThovpiCareers } from '../utils/thovpiCareers';
import { calculateThovpiResults } from '../utils/thovpiScoring';

const THOVPI_TEST_ID = 'thovpi_120';

const SECTION_PROMPTS: Record<ThovpiSection, string> = {
  A: '¿Cuánto te identificas con esta afirmación?',
  B: '¿Qué tan capaz te consideras para realizar esta actividad?',
  C: '¿Cuánto te gustaría orientar tu futuro hacia esta actividad?',
  D: '¿Cuánto preferirías realizar esta actividad frente a otras?',
};

const FIELD_LABELS: Record<ThovpiResponseField, string> = {
  sectionRating: 'Tu respuesta',
  aptitude: 'Aptitud percibida',
};

interface ResponseScaleProps {
  field: ThovpiResponseField;
  labels: string[];
  selectedValue?: number;
  onSelect: (value: number) => void;
}

function ResponseScale({
  field,
  labels,
  selectedValue,
  onSelect,
}: ResponseScaleProps) {
  return (
    <View className="mb-5">
      <Text className="mb-2 text-sm font-extrabold text-violet-300">
        {FIELD_LABELS[field]}
      </Text>
      <View className="flex-row justify-between">
        {labels.map((label, index) => {
          const value = index + 1;
          const isSelected = selectedValue === value;
          return (
            <Pressable
              key={value}
              onPress={() => onSelect(value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${FIELD_LABELS[field]}: ${label}`}
              className="flex-1 items-center px-0.5"
            >
              <View
                className={`h-9 w-9 items-center justify-center rounded-full border-2 ${
                  isSelected
                    ? 'border-lime-300 bg-lime-300'
                    : 'border-[#535467] bg-[#22232d]'
                }`}
              >
                <Text className={`text-xs font-black ${isSelected ? 'text-[#11120f]' : 'text-white'}`}>
                  {value}
                </Text>
              </View>
              <Text
                numberOfLines={3}
                className="mt-1 text-center text-[9px] leading-3 text-[#9ea0b3]"
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface QuestionCardProps {
  question: ThovpiQuestion;
  answer: number | undefined;
  responseScales: ThovpiResponseScales;
  onSelect: (value: number) => void;
}

function getThovpiLoadErrorMessage(error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);

  if (detail.startsWith('TEST_NOT_FOUND:')) {
    return 'No existe tests/thovpi_120 en Firestore. Ejecuta node adminTool.js para subir el test.';
  }
  if (detail.startsWith('NO_QUESTIONS:')) {
    return 'El test existe, pero no tiene preguntas. Ejecuta node adminTool.js para subir sus 125 preguntas.';
  }
  if (detail.startsWith('INVALID_RESPONSE_SCALES:')) {
    return 'Las escalas guardadas en Firestore no coinciden con el formato actual. Ejecuta node adminTool.js para actualizarlas.';
  }
  if (detail.startsWith('INVALID_QUESTION_COUNT:')) {
    return `Firestore no tiene las 125 preguntas esperadas (${detail}). Ejecuta node adminTool.js para sincronizarlas.`;
  }
  if (detail.startsWith('INVALID_QUESTION:') || detail.startsWith('INVALID_SCORING_MAPPING:')) {
    return `Una pregunta en Firestore tiene datos incompletos o antiguos (${detail}). Ejecuta node adminTool.js para sincronizarla.`;
  }
  if (detail === 'INVALID_JOKE_QUESTION_SET') {
    return 'Las cinco preguntas excluidas no están en las posiciones esperadas. Ejecuta node adminTool.js para sincronizar el test.';
  }
  if (
    detail.startsWith('INVALID_CAREER_CATEGORY_COUNT:')
    || detail.startsWith('INVALID_CAREER_COUNT:')
    || detail.startsWith('INVALID_CAREER_CATEGORY:')
    || detail.startsWith('INVALID_CAREER:')
  ) {
    return `El catálogo de carreras de Firestore falta o tiene datos inválidos (${detail}). Ejecuta node adminTool.js para sincronizarlo.`;
  }
  if (/permission-denied|insufficient permissions/i.test(detail)) {
    return 'Firebase denegó la lectura de THOVPI. Revisa las reglas de Firestore para tests y sus preguntas.';
  }

  return `No se pudo cargar THOVPI desde Firebase. Detalle técnico: ${detail}`;
}

function QuestionCard({
  question,
  answer,
  responseScales,
  onSelect,
}: QuestionCardProps) {
  return (
    <View className="mb-5 rounded-3xl border border-[#262730] bg-[#17181f] p-5">
      <Text className="mb-5 text-center text-base font-bold text-white">
        {question.text}
      </Text>
      <Text className="mb-2 text-xs leading-4 text-[#b0b1c2]">
        {SECTION_PROMPTS[question.section]}
      </Text>
      <ResponseScale
        field={question.responseFields[0]}
        labels={responseScales[question.responseFields[0]]}
        selectedValue={answer}
        onSelect={onSelect}
      />
    </View>
  );
}

export default function ThovpiExperience({
  authActionError = null,
  game,
  isAuthenticated = false,
  isSigningOut = false,
  onBack,
  onRegister,
  onSignIn,
  onSignOut,
  userEmail,
}: GameDetailScreenProps) {
  const testId = game.testIds?.find(
    (id) => typeof id === 'string' && id.trim().toLowerCase() === THOVPI_TEST_ID,
  );
  const [questions, setQuestions] = useState<ThovpiQuestion[]>([]);
  const [responseScales, setResponseScales] = useState<ThovpiResponseScales | null>(null);
  const [careers, setCareers] = useState<ThovpiCareer[]>([]);
  const [answers, setAnswers] = useState<ThovpiAnswers>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const [results, setResults] = useState<ThovpiResults | null>(null);
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<Feedback | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const scrollViewRef = useRef<ElementRef<typeof ScrollView>>(null);

  useEffect(() => {
    let isMounted = true;

    async function initTest() {
      setQuestions([]);
      setResponseScales(null);
      setCareers([]);
      setAnswers({});
      setResults(null);
      setSaveFeedback(null);
      setCurrentPage(0);
      setLoadError(null);
      setResultError(null);
      setIsLoading(true);

      if (!testId) {
        setLoadError('Asigna thovpi_120 en los testIds de este juego para cargar el cuestionario.');
        setIsLoading(false);
        return;
      }

      try {
        const loadedTest = await loadThovpiTest(testId);
        if (isMounted) {
          setQuestions(loadedTest.questions);
          setResponseScales(loadedTest.responseScales);
          setCareers(loadedTest.careers);
        }
      } catch (error) {
        console.error('No se pudo cargar el cuestionario THOVPI.', error);
        if (isMounted) {
          setLoadError(getThovpiLoadErrorMessage(error));
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void initTest();
    return () => {
      isMounted = false;
    };
  }, [testId]);

  const totalQuestions = questions.length;
  const totalPages = Math.ceil(totalQuestions / QUESTIONS_PER_PAGE);
  const startIndex = currentPage * QUESTIONS_PER_PAGE;
  const currentQuestions = questions.slice(startIndex, startIndex + QUESTIONS_PER_PAGE);
  const answeredCount = questions.filter((question) =>
    typeof answers[question.id] === 'number',
  ).length;
  const progressPercent = totalQuestions ? (answeredCount / totalQuestions) * 100 : 0;
  const isCurrentPageComplete = currentQuestions.length > 0
    && currentQuestions.every((question) =>
      typeof answers[question.id] === 'number',
    );
  const careerMatches = useMemo(
    () => results ? rankThovpiCareers(careers, results.chaside, 10) : [],
    [careers, results],
  );

  const handleSelect = (questionId: string, value: number) => {
    setResultError(null);
    setSaveFeedback(null);
    setAnswers((previous) => ({
      ...previous,
      [questionId]: value,
    }));
  };

  const scrollToTop = () => {
    requestAnimationFrame(() => scrollViewRef.current?.scrollTo({ y: 0, animated: true }));
  };

  const handleSubmit = () => {
    try {
      setResults(calculateThovpiResults(questions, answers));
      setResultError(null);
      setSaveFeedback(null);
      scrollToTop();
    } catch (error) {
      console.error('No se pudieron calcular los resultados THOVPI.', error);
      setResultError('No se pudieron calcular los resultados. Revisa las respuestas y la matriz del test.');
    }
  };

  const handleNext = () => {
    if (currentPage < totalPages - 1) {
      setCurrentPage((previous) => previous + 1);
      scrollToTop();
    } else {
      handleSubmit();
    }
  };

  const handleReview = () => {
    setResults(null);
    setSaveFeedback(null);
    setCurrentPage(0);
    scrollToTop();
  };

  const handleSaveResults = async () => {
    if (!results) return;

    const currentUser = auth.currentUser;
    if (!currentUser || !isAuthenticated) {
      if (onSignIn) {
        onSignIn();
      } else {
        setSaveFeedback({
          type: 'error',
          text: 'Debes iniciar sesión primero para guardar tus resultados.',
        });
      }
      return;
    }

    setIsSavingResult(true);
    setSaveFeedback(null);
    try {
      await saveThovpiTestAttempt({
        uid: currentUser.uid,
        gameId: game.id,
        gameTitle: game.title,
        questions,
        answers,
        results,
        careerMatches,
      });
      setSaveFeedback({
        type: 'success',
        text: '¡Resultados y respuestas guardados en tu perfil!',
      });
    } catch (error) {
      console.error('Error al guardar resultados THOVPI en Firestore:', error);
      setSaveFeedback({
        type: 'error',
        text: 'No se pudieron guardar los resultados. Intenta de nuevo.',
      });
    } finally {
      setIsSavingResult(false);
    }
  };

  const handleQuickFill = () => {
    const generatedAnswers: ThovpiAnswers = {};
    questions.forEach((question) => {
      generatedAnswers[question.id] = Math.floor(Math.random() * 5) + 1;
    });
    setAnswers(generatedAnswers);
    setResultError(null);
    setSaveFeedback(null);
    try {
      setResults(calculateThovpiResults(questions, generatedAnswers));
      scrollToTop();
    } catch (error) {
      console.error('No se pudo generar un resultado de prueba THOVPI.', error);
      setResultError('No se pudieron calcular los resultados de prueba.');
    }
  };

  const heading = isLoading
    ? 'Cargando preguntas...'
    : results
      ? 'Resultados obtenidos'
      : totalQuestions
        ? `Tanda ${currentPage + 1} de ${totalPages}`
        : 'Sin preguntas';

  return (
    <View className="flex-1 bg-[#0c0d13]">
      <StatusBar style="light" />

      <View className="border-b border-[#262730] bg-[#17181f] px-3 py-2">
        <View className="h-10 flex-row items-center">
          <Pressable
            onPress={onBack}
            accessibilityLabel="Volver a los juegos"
            accessibilityRole="button"
            className="h-10 w-9 items-center justify-center rounded-full bg-[#22232d]"
          >
            <Text className="text-xl font-bold text-white">←</Text>
          </Pressable>
          <View className="ml-3 flex-1">
            <Text className="text-sm font-black text-white" numberOfLines={1}>
              {game.title}
            </Text>
            <Text className="text-xs font-semibold text-violet-400">{heading}</Text>
          </View>
          <AccountActions
            isAuthenticated={isAuthenticated}
            isSigningOut={isSigningOut}
            onRegister={onRegister}
            onSignIn={onSignIn}
            onSignOut={onSignOut}
            userEmail={userEmail}
          />
        </View>
      </View>

      {authActionError ? (
        <Text accessibilityRole="alert" className="bg-[#17181f] px-3 py-2 text-center text-xs font-semibold text-rose-400">
          {authActionError}
        </Text>
      ) : null}

      {!results && totalQuestions > 0 ? (
        <View className="h-1.5 w-full bg-[#20212a]">
          <View className="h-full bg-lime-300" style={{ width: `${progressPercent}%` }} />
        </View>
      ) : null}

      <ScrollView
        ref={scrollViewRef}
        className="flex-1"
        contentContainerClassName="items-center px-4 py-8 pb-16"
      >
        <View className="w-full max-w-[680px]">
          {isLoading ? (
            <Text className="py-8 text-center text-sm font-semibold text-[#b0b1c2]">
              Cargando preguntas...
            </Text>
          ) : loadError ? (
            <Text accessibilityRole="alert" className="py-8 text-center text-sm font-semibold text-rose-400">
              {loadError}
            </Text>
          ) : !responseScales ? (
            <Text accessibilityRole="alert" className="py-8 text-center text-sm font-semibold text-rose-400">
              No hay escalas de respuesta disponibles para este cuestionario.
            </Text>
          ) : results ? (
            <ThovpiResultsView
              results={results}
              careerMatches={careerMatches}
              answeredCount={answeredCount}
              totalQuestions={totalQuestions}
              isAuthenticated={isAuthenticated}
              isSavingResult={isSavingResult}
              saveFeedback={saveFeedback}
              onSaveResults={handleSaveResults}
              onReview={handleReview}
            />
          ) : (
            <>
              <Text className="mb-5 text-center text-sm leading-5 text-[#b0b1c2]">
                Elige una respuesta por afirmación: A mide identificación personal, B aptitud
                percibida, C aspiraciones y D preferencias. No hay respuestas correctas o incorrectas.
              </Text>
              {__DEV__ ? (
                <Pressable
                  onPress={handleQuickFill}
                  accessibilityRole="button"
                  className="mb-5 self-center rounded-full border border-violet-400/50 bg-violet-500/15 px-4 py-2"
                >
                  <Text className="text-xs font-extrabold text-violet-300">
                    Autollenar y ver resultados (Prueba)
                  </Text>
                </Pressable>
              ) : null}
              {currentQuestions.map((question) => (
                <QuestionCard
                  key={question.id}
                  question={question}
                  answer={answers[question.id]}
                  responseScales={responseScales}
                  onSelect={(value) => handleSelect(question.id, value)}
                />
              ))}

              {resultError ? (
                <Text accessibilityRole="alert" className="mb-4 text-center text-sm font-semibold text-rose-400">
                  {resultError}
                </Text>
              ) : null}

              <View className="mt-2 flex-row items-center justify-between">
                {currentPage > 0 ? (
                  <Pressable
                    onPress={() => {
                      setCurrentPage((previous) => previous - 1);
                      scrollToTop();
                    }}
                    className="rounded-full border border-[#37384f] bg-[#17181f] px-6 py-3"
                  >
                    <Text className="text-sm font-extrabold text-white">← Anterior</Text>
                  </Pressable>
                ) : <View />}

                <Pressable
                  disabled={!isCurrentPageComplete}
                  onPress={handleNext}
                  className={`rounded-full px-7 py-3 ${
                    isCurrentPageComplete ? 'bg-lime-300' : 'bg-[#262730]'
                  }`}
                >
                  <Text className={`text-sm font-extrabold ${
                    isCurrentPageComplete ? 'text-[#11120f]' : 'text-[#7a7b8c]'
                  }`}>
                    {currentPage === totalPages - 1 ? 'Ver resultados' : 'Siguiente →'}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
