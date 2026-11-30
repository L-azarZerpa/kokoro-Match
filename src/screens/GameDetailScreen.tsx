import { Text, View } from 'react-native';
import HelloWorldExperience from '../components/HelloWorldExperience';
import QuestionnaireExperience from '../components/QuestionnaireExperience';
import ThovpiExperience from '../components/ThovpiExperience';
import type { GameDetailScreenProps } from '../types';

export default function GameDetailScreen(props: GameDetailScreenProps) {
  const configuredExperienceType = props.game.experienceType?.trim();
  const hasThovpiTest = props.game.testIds?.some(
    (testId) => typeof testId === 'string' && testId.trim().toLowerCase() === 'thovpi_120',
  );
  const isDrStoneGame = props.game.title.trim().toLowerCase() === 'dr stone'
    || props.game.testIds?.some(
      (testId) => typeof testId === 'string' && testId.trim().toLowerCase() === 'dr stone',
    );
  const experienceType = configuredExperienceType
    || (hasThovpiTest ? 'thovpi_120' : isDrStoneGame ? 'hello_world' : 'questionnaire');

  if (experienceType === 'hello_world') {
    return <HelloWorldExperience game={props.game} onBack={props.onBack} />;
  }
  if (experienceType === 'thovpi_120') {
    return <ThovpiExperience {...props} />;
  }
  if (experienceType === 'questionnaire') {
    return <QuestionnaireExperience {...props} />;
  }

  return (
    <View className="flex-1 items-center justify-center bg-[#0c0d13] px-4">
      <Text className="text-center text-base font-semibold text-[#ff9b9b]">
        No hay una experiencia registrada para este formato.
      </Text>
    </View>
  );
}
