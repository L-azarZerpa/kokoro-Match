import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type {
  Feedback,
  ThovpiChasideCode,
  ThovpiHollandDimension,
  ThovpiIntelligenceCode,
  ThovpiCareerMatch,
  ThovpiResults,
  ThovpiSection,
} from '../types';

const SECTION_LABELS: Record<ThovpiSection, string> = {
  A: 'Autoconocimiento',
  B: 'Habilidades percibidas',
  C: 'Aspiraciones',
  D: 'Preferencias',
};

const HOLLAND_DETAILS: Record<ThovpiHollandDimension, string> = {
  R: 'Representa el interés por actividades prácticas y técnicas que implican trabajar con herramientas, máquinas, materiales, equipos o elementos del entorno físico.',
  I: 'Representa la curiosidad, el análisis, la investigación y el deseo de comprender cómo funcionan las cosas. Incluye experimentar, estudiar fenómenos, analizar información y resolver problemas.',
  A: 'Representa la creatividad, la imaginación, la originalidad y la expresión personal. Se relaciona con dibujar, diseñar, escribir, crear contenido, trabajar con música y desarrollar ideas.',
  S: 'Representa el interés por ayudar, enseñar, orientar, escuchar y colaborar con otras personas. Incluye actividades educativas, de acompañamiento, atención y participación comunitaria.',
  E: 'Representa el interés por liderar, organizar iniciativas, negociar, persuadir y alcanzar objetivos. Se relaciona con dirigir proyectos, coordinar equipos, tomar decisiones y desarrollar negocios.',
  C: 'Representa el interés por organizar información, administrar recursos, seguir procedimientos, trabajar con registros y mantener sistemas ordenados.',
};

const INTELLIGENCE_DETAILS: Record<ThovpiIntelligenceCode, string> = {
  LI: 'Se relaciona con usar el lenguaje para comunicar ideas, comprender textos, expresarse oralmente y transmitir información.',
  LM: 'Se relaciona con el razonamiento lógico, los números, la identificación de patrones, el análisis y la resolución de problemas.',
  VE: 'Se relaciona con interpretar imágenes, reconocer formas, comprender espacios, visualizar estructuras y representar información gráficamente.',
  CK: 'Se relaciona con usar el cuerpo y la coordinación física para realizar actividades, expresar ideas o manipular objetos.',
  MU: 'Se relaciona con la sensibilidad hacia los sonidos, ritmos, melodías, patrones musicales y expresiones sonoras.',
  IP: 'Se relaciona con comprender a otras personas, reconocer sus emociones, comunicarse, colaborar y desenvolverse en situaciones sociales.',
  IN: 'Se relaciona con el autoconocimiento, la reflexión personal, la identificación de emociones y la comprensión de las propias motivaciones.',
  NA: 'Se relaciona con observar, identificar, clasificar y comprender elementos de la naturaleza, los seres vivos y el entorno natural.',
};

const CHASIDE_DETAILS: Record<ThovpiChasideCode, { description: string; examples: string }> = {
  C: {
    description: 'Agrupa profesiones relacionadas con la administración, la contabilidad, la gestión de recursos, las finanzas y la organización empresarial.',
    examples: 'Algunas actividades son elaborar presupuestos, registrar operaciones, organizar documentos y gestionar recursos.',
  },
  H: {
    description: 'Agrupa profesiones relacionadas con el estudio de la sociedad, el comportamiento humano, la historia, la educación, las leyes y las relaciones sociales.',
    examples: 'Algunas actividades son investigar fenómenos sociales, enseñar, orientar personas, estudiar culturas y participar en procesos comunitarios.',
  },
  A: {
    description: 'Comprende profesiones relacionadas con la creatividad, el diseño, las artes, la comunicación visual y la expresión cultural.',
    examples: 'Algunas actividades son diseñar, ilustrar, escribir, producir contenido y desarrollar proyectos artísticos.',
  },
  S: {
    description: 'Comprende profesiones dedicadas a la prevención, atención, diagnóstico, tratamiento y promoción de la salud humana.',
    examples: 'Algunas actividades son atender pacientes, colaborar en procedimientos sanitarios y participar en programas de prevención.',
  },
  I: {
    description: 'Incluye profesiones relacionadas con la ingeniería, la tecnología, la informática, los procesos técnicos y el diseño de soluciones.',
    examples: 'Algunas actividades son programar, diseñar sistemas, analizar procesos y mejorar el funcionamiento de equipos.',
  },
  D: {
    description: 'Incluye profesiones relacionadas con la protección, la seguridad, la prevención de riesgos, la vigilancia y la respuesta ante emergencias.',
    examples: 'Algunas actividades son gestionar protocolos de seguridad, prevenir incidentes y proteger personas o instalaciones.',
  },
  E: {
    description: 'Comprende profesiones dedicadas al estudio científico de fenómenos naturales mediante la observación, la experimentación y el análisis de evidencias.',
    examples: 'Algunas actividades son realizar experimentos, analizar muestras e investigar fenómenos físicos, químicos y naturales.',
  },
};

interface ThovpiResultsViewProps {
  results: ThovpiResults;
  careerMatches: ThovpiCareerMatch[];
  answeredCount: number;
  totalQuestions: number;
  isAuthenticated: boolean;
  isSavingResult: boolean;
  saveFeedback: Feedback | null;
  onSaveResults: () => void;
  onReview: () => void;
}

function ScoreBar({ label, score }: { label: string; score: number }) {
  return (
    <View className="mt-2">
      <View className="mb-1 flex-row items-center justify-between">
        <Text className="text-xs text-[#b0b1c2]">{label}</Text>
        <Text className="text-xs font-bold text-lime-300">{Math.round(score)}%</Text>
      </View>
      <View className="h-2 overflow-hidden rounded-full bg-[#262730]">
        <View className="h-full rounded-full bg-lime-300" style={{ width: `${score}%` }} />
      </View>
    </View>
  );
}

function getSectionComparison(parts: Record<ThovpiSection, number>): string {
  const entries = (Object.entries(parts) as [ThovpiSection, number][]);
  const highest = Math.max(...entries.map(([, score]) => score));
  const lowest = Math.min(...entries.map(([, score]) => score));

  if (highest === lowest) {
    return 'Tus resultados son similares en las cuatro secciones.';
  }

  const highestLabels = entries
    .filter(([, score]) => score === highest)
    .map(([section]) => SECTION_LABELS[section])
    .join(' y ');
  const lowestLabels = entries
    .filter(([, score]) => score === lowest)
    .map(([section]) => SECTION_LABELS[section])
    .join(' y ');

  return `Tu resultado más alto aparece en ${highestLabels} y el más bajo en ${lowestLabels}.`;
}

function getInterestAptitudeComparison(interest: number, aptitude: number): string {
  const difference = Math.round(Math.abs(interest - aptitude));
  if (difference === 0) {
    return 'Tu interés y tu capacidad percibida son muy similares.';
  }
  if (interest > aptitude) {
    return `Tu interés supera tu capacidad percibida por ${difference} puntos porcentuales. Esto refleja motivación por el área, no una medida objetiva de habilidad.`;
  }
  return `Tu capacidad percibida supera tu interés por ${difference} puntos porcentuales. Esto puede indicar que te sientes capaz en el área aunque no sea tu preferencia principal.`;
}

export default function ThovpiResultsView({
  results,
  careerMatches,
  answeredCount,
  totalQuestions,
  isAuthenticated,
  isSavingResult,
  saveFeedback,
  onSaveResults,
  onReview,
}: ThovpiResultsViewProps) {
  const [expandedResult, setExpandedResult] = useState<string | null>(null);
  const toggleResult = (key: string) => {
    setExpandedResult((previous) => (previous === key ? null : key));
  };

  return (
    <View className="w-full">
      <View className="rounded-3xl border border-violet-400/40 bg-[#17181f] p-5">
        <Text className="text-center text-xl font-black text-lime-300">
          Tu perfil vocacional
        </Text>
        <Text className="mt-2 text-center text-xs leading-5 text-[#b0b1c2]">
          Se registraron {answeredCount} de {totalQuestions} respuestas. Es una autoevaluación
          orientativa, no una prueba objetiva de capacidad ni una profesión obligatoria. Toca la
          flecha de cada resultado para ver qué significa. En cada afirmación solo respondes una vez.
        </Text>
      </View>

      <View className="mt-5 rounded-3xl border border-[#262730] bg-[#17181f] p-5">
        <Text className="mb-3 text-base font-black text-white">Holland · RIASEC</Text>
        <Text className="mb-4 text-xs leading-5 text-[#b0b1c2]">
          Explora tus preferencias por actividades, ambientes de trabajo y formas de realizar tareas.
          Los porcentajes reflejan una autoevaluación y se comparan entre dimensiones.
        </Text>
        {results.holland.map((item) => {
          const key = `holland-${item.dimension}`;
          const isExpanded = expandedResult === key;
          return (
            <Pressable
              key={item.dimension}
              onPress={() => toggleResult(key)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isExpanded }}
              className="mb-3 rounded-2xl bg-[#111218] p-3"
            >
              <View className="flex-row items-center justify-between">
                <Text className="flex-1 pr-3 text-sm font-bold text-white">
                  {item.label} ({item.dimension})
                </Text>
                <Text className="text-base font-black text-violet-300">
                  {isExpanded ? '▴' : '▾'}
                </Text>
              </View>
              <ScoreBar label="Afinidad" score={item.score} />
              <View className="mt-2">
                {(['A', 'B', 'C', 'D'] as const).map((part) => (
                  <Text key={part} className="mt-1 text-[10px] text-[#9ea0b3]">
                    {part} · {SECTION_LABELS[part]}: {Math.round(item.parts[part])}%
                  </Text>
                ))}
              </View>
              {isExpanded ? (
                <View className="mt-3 border-t border-[#262730] pt-3">
                  <Text className="text-xs leading-5 text-[#d7d7e2]">
                    {HOLLAND_DETAILS[item.dimension]}
                  </Text>
                  <Text className="mt-2 text-xs leading-5 text-[#b0b1c2]">
                    El porcentaje resume tus respuestas de esta dimensión en las cuatro secciones;
                    no determina por sí solo una profesión.
                  </Text>
                  <Text className="mt-2 text-xs font-semibold leading-5 text-violet-300">
                    {getSectionComparison(item.parts)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <View className="mt-5 rounded-3xl border border-[#262730] bg-[#17181f] p-5">
        <Text className="mb-3 text-base font-black text-white">Inteligencias múltiples</Text>
        <Text className="mb-4 text-xs leading-5 text-[#b0b1c2]">
          Afinidad indica cuánto te interesan esas actividades; capacidad percibida indica cuánto
          consideras que podrías desenvolverte en ellas. Son respuestas de autoevaluación, no una
          medición objetiva de inteligencia.
        </Text>
        {results.intelligences.map((item) => {
          const key = `intelligence-${item.dimension}`;
          const isExpanded = expandedResult === key;
          return (
            <Pressable
              key={item.dimension}
              onPress={() => toggleResult(key)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isExpanded }}
              className="mb-3 rounded-2xl bg-[#111218] p-3"
            >
              <View className="flex-row items-center justify-between">
                <Text className="flex-1 pr-3 text-sm font-bold text-white">{item.label}</Text>
                <Text className="text-base font-black text-violet-300">
                  {isExpanded ? '▴' : '▾'}
                </Text>
              </View>
              <ScoreBar label="Afinidad" score={item.affinity} />
              <ScoreBar label="Capacidad percibida" score={item.aptitude} />
              {isExpanded ? (
                <View className="mt-3 border-t border-[#262730] pt-3">
                  <Text className="text-xs leading-5 text-[#d7d7e2]">
                    {INTELLIGENCE_DETAILS[item.dimension]}
                  </Text>
                  <Text className="mt-2 text-xs font-semibold leading-5 text-violet-300">
                    {getInterestAptitudeComparison(item.affinity, item.aptitude)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <View className="mt-5 rounded-3xl border border-[#262730] bg-[#17181f] p-5">
        <Text className="mb-3 text-base font-black text-white">CHASIDE y perfil integrado</Text>
        <Text className="mb-4 text-xs leading-5 text-[#b0b1c2]">
          CHASIDE agrupa áreas de orientación profesional. El perfil integrado relaciona este
          resultado con Holland y las inteligencias asociadas; sirve para comparar áreas, no para
          predecir el éxito profesional.
        </Text>
        {results.chaside.map((item) => {
          const key = `chaside-${item.area}`;
          const isExpanded = expandedResult === key;
          return (
            <Pressable
              key={item.area}
              onPress={() => toggleResult(key)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isExpanded }}
              className="mb-3 rounded-2xl bg-[#111218] p-3"
            >
              <View className="flex-row items-center justify-between">
                <Text className="flex-1 pr-3 text-sm font-bold text-white">
                  {item.label} ({item.area})
                </Text>
                <Text className="text-base font-black text-violet-300">
                  {isExpanded ? '▴' : '▾'}
                </Text>
              </View>
              <ScoreBar label="Interés" score={item.interest} />
              <ScoreBar label="Aptitud percibida" score={item.aptitude} />
              <ScoreBar label="Perfil integrado" score={item.integrated} />
              <Text className="mt-2 text-[10px] text-[#9ea0b3]">
                Holland relacionado: {Math.round(item.hollandRelated)}% · Inteligencia relacionada:{' '}
                {Math.round(item.intelligenceRelated)}%
              </Text>
              {isExpanded ? (
                <View className="mt-3 border-t border-[#262730] pt-3">
                  <Text className="text-xs leading-5 text-[#d7d7e2]">
                    {CHASIDE_DETAILS[item.area].description}
                  </Text>
                  <Text className="mt-2 text-xs leading-5 text-[#b0b1c2]">
                    {CHASIDE_DETAILS[item.area].examples}
                  </Text>
                  <Text className="mt-2 text-xs font-semibold leading-5 text-violet-300">
                    {getInterestAptitudeComparison(item.interest, item.aptitude)}
                  </Text>
                  <Text className="mt-2 text-xs leading-5 text-[#b0b1c2]">
                    El porcentaje integrado es un indicador orientativo para comparar áreas, no una
                    probabilidad de éxito ni una profesión obligatoria.
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <View className="mt-5 rounded-3xl border border-violet-400/40 bg-[#17181f] p-5">
        <Text className="mb-3 text-base font-black text-white">
          Carreras que podrías explorar
        </Text>
        <Text className="mb-4 text-xs leading-5 text-[#b0b1c2]">
          Este Top 10 se ordena por el promedio de interés y aptitud percibida de las áreas CHASIDE
          relacionadas. Son opciones para investigar, no una evaluación de tus capacidades ni una
          garantía de éxito. Odontología aparece destacada por una regla de la app; su porcentaje
          se ajusta para superar el siguiente resultado, mientras las demás carreras conservan su
          puntuación calculada.
        </Text>
        {careerMatches.map((match, index) => (
          <View
            key={match.career.id}
            className="mb-3 rounded-2xl border border-[#262730] bg-[#111218] p-3"
          >
            <View className="flex-row items-start">
              <Text className="mr-3 text-sm font-black text-violet-300">
                {index + 1}.
              </Text>
              <View className="flex-1">
                <Text className="text-sm font-bold text-white">{match.career.name}</Text>
                  {index === 0 ? (
                    <Text className="mt-1 text-[10px] font-bold text-violet-300">
                      Carrera destacada por la app
                    </Text>
                  ) : null}
                <Text className="mt-1 text-[10px] leading-4 text-[#9ea0b3]">
                  {match.career.categories.join(' · ')}
                </Text>
              </View>
              <Text className="ml-2 text-sm font-black text-lime-300">
                {Math.round(match.score)}%
              </Text>
            </View>
            <Text className="mt-2 text-[10px] leading-4 text-[#b0b1c2]">
              Áreas relacionadas: {match.matchedAreas
                .map((area) => `${area.area} · ${area.label}`)
                .join(' / ')}
            </Text>
            <ScoreBar label="Coincidencia orientativa" score={match.score} />
            {match.career.id === 'odontologia' ? (
              <Text className="mt-2 text-[10px] leading-4 text-[#9ea0b3]">
                Puntuación CHASIDE calculada: {Math.round(match.naturalScore)}%. El valor mostrado
                arriba incluye el ajuste de posición.
              </Text>
            ) : null}
          </View>
        ))}
      </View>

      <View className="mt-6 border-t border-[#262730] pt-5">
        <Pressable
          disabled={isSavingResult || saveFeedback?.type === 'success'}
          onPress={onSaveResults}
          accessibilityRole="button"
          className={`items-center rounded-full py-3.5 ${
            saveFeedback?.type === 'success' ? 'bg-[#262730]' : 'bg-lime-300'
          }`}
        >
          <Text
            className={`text-sm font-black ${
              saveFeedback?.type === 'success' ? 'text-lime-300' : 'text-[#11120f]'
            }`}
          >
            {isSavingResult
              ? 'Guardando...'
              : saveFeedback?.type === 'success'
                ? '✓ Guardado en tu perfil'
                : isAuthenticated
                  ? 'Guardar resultados y respuestas en mi perfil'
                  : 'Inicia sesión para guardar resultados'}
          </Text>
        </Pressable>
        {saveFeedback ? (
          <Text
            className={`mt-3 text-center text-xs font-semibold ${
              saveFeedback.type === 'success' ? 'text-lime-300' : 'text-rose-400'
            }`}
          >
            {saveFeedback.text}
          </Text>
        ) : null}
      </View>

      <Pressable
        onPress={onReview}
        accessibilityRole="button"
        className="mt-5 self-center rounded-full border border-[#37384f] bg-[#17181f] px-6 py-3"
      >
        <Text className="text-sm font-extrabold text-white">Revisar respuestas</Text>
      </Pressable>
    </View>
  );
}
