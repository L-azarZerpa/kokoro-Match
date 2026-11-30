export interface Game {
  id: string;
  title: string;
  imageUrl?: string;
  isFeatured?: boolean;
  testIds?: string[];
  experienceType?: string;
  [key: string]: unknown;
}

export type AuthMode = 'login' | 'register';

export interface AccountActionsProps {
  isAuthenticated?: boolean;
  isSigningOut?: boolean;
  onRegister?: () => void;
  onSignIn?: () => void;
  onSignOut?: () => void;
  userEmail?: string | null;
}

export interface Question {
  id: string;
  order?: number;
  text?: string;
  system?: 'big_five' | 'mbti' | 'dark_triad' | string;
  trait?: BigFiveTrait | string;
  dimension?: string;
  pole?: MbtiPole;
  direction?: 'inverse' | 'direct' | string;
}

export type ThovpiSection = 'A' | 'B' | 'C' | 'D';
export type ThovpiResponseField = 'sectionRating' | 'aptitude';
export type ThovpiHollandDimension = 'R' | 'I' | 'A' | 'S' | 'E' | 'C';
export type ThovpiIntelligenceCode = 'LI' | 'LM' | 'VE' | 'CK' | 'MU' | 'IP' | 'IN' | 'NA';
export type ThovpiChasideCode = 'C' | 'H' | 'A' | 'S' | 'I' | 'D' | 'E';

export interface ThovpiQuestion {
  id: string;
  order: number;
  text: string;
  section: ThovpiSection;
  category: 'scored' | 'joke';
  isScored: boolean;
  responseFields: ThovpiResponseField[];
  holland?: ThovpiHollandDimension;
  intelligence?: ThovpiIntelligenceCode;
  chaside?: ThovpiChasideCode;
  hollandRatingField?: 'sectionRating' | 'aptitude';
}

export type ThovpiAnswers = Record<string, number>;

export interface ThovpiResponseScales {
  aptitude: string[];
  sectionRating: string[];
}

export interface ThovpiResults {
  answeredScored: number;
  holland: {
    dimension: ThovpiHollandDimension;
    label: string;
    score: number;
    parts: Record<ThovpiSection, number>;
  }[];
  intelligences: {
    dimension: ThovpiIntelligenceCode;
    label: string;
    affinity: number;
    aptitude: number;
    combined: number;
  }[];
  chaside: {
    area: ThovpiChasideCode;
    label: string;
    interest: number;
    aptitude: number;
    combined: number;
    hollandRelated: number;
    intelligenceRelated: number;
    integrated: number;
  }[];
}

export interface ThovpiCareer {
  id: string;
  name: string;
  categories: string[];
  order: number;
  chasideCodes: ThovpiChasideCode[];
}

export interface ThovpiCareerMatch {
  career: ThovpiCareer;
  score: number;
  naturalScore: number;
  matchedAreas: {
    area: ThovpiChasideCode;
    label: string;
    score: number;
  }[];
}

export interface TestItem {
  id: string;
  title: string;
  subtitle?: string;
  scaleType?: string;
  isActive?: boolean;
  pairGroup?: string;
  [key: string]: unknown;
}

export type BigFiveTrait = 'O' | 'C' | 'E' | 'A' | 'N';
export type MbtiPole = 'E' | 'I' | 'S' | 'N' | 'T' | 'F' | 'J' | 'P';

export interface HomeScreenProps {
  games?: Game[];
  featuredGames?: Game[];
  isLoading?: boolean;
  error?: string | null;
  authActionError?: string | null;
  isAuthenticated?: boolean;
  isSigningOut?: boolean;
  onSelectGame?: (game: Game) => void;
  onRegister?: () => void;
  onSignIn?: () => void;
  onSignOut?: () => void;
  userEmail?: string | null;
}

export interface GameDetailScreenProps extends AccountActionsProps {
  authActionError?: string | null;
  game: Game;
  onBack?: () => void;
}

export interface Feedback {
  type: 'success' | 'error';
  text: string;
}

export interface CharacterProfile {
  ocean?: {
    extraversion?: number;
    neuroticism?: number;
    agreeableness?: number;
    conscientiousness?: number;
    openness?: number;
  } | null;
  darkTriad?: {
    machiavellianism?: number;
    narcissism?: number;
    psychopathy?: number;
  };
  scl90?: {
    globalSeverity?: number;
  };
}

export interface Character {
  id: string;
  name: string;
  mbti?: string;
  enneagram?: string;
  archetype?: string;
  fear?: string;
  desire?: string;
  about?: string | null;
  imageUrl?: string;
  profile?: CharacterProfile;
}
