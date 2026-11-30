import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import type { GameDetailScreenProps } from '../types';

type HelloWorldExperienceProps = Pick<GameDetailScreenProps, 'game' | 'onBack'>;

export default function HelloWorldExperience({
  game,
  onBack,
}: HelloWorldExperienceProps) {
  return (
    <View className="flex-1 items-center justify-center bg-[#0c0d13] px-4">
      <StatusBar style="light" />

      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Volver a los juegos"
          className="absolute left-4 top-4 rounded-full bg-[#22232d] px-4 py-2"
        >
          <Text className="font-bold text-white">← Volver</Text>
        </Pressable>
      ) : null}

      <Text className="mb-2 text-sm font-semibold text-violet-400">
        {game.title}
      </Text>
      <Text className="text-3xl font-black text-white">Hola mundo</Text>
    </View>
  );
}
