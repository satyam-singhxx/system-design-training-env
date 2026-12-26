import { LEARNING_PART_A } from './partA';
import { LEARNING_PART_B } from './partB';
import type { TopicLearningGuide } from './types';

export type { QuizQuestion, TopicLearningGuide, TradeOffItem } from './types';

export const LEARNING_GUIDES: TopicLearningGuide[] = [...LEARNING_PART_A, ...LEARNING_PART_B];

export const LEARNING_GUIDE_BY_TOPIC: Record<string, TopicLearningGuide> = Object.fromEntries(
  LEARNING_GUIDES.map((g) => [g.topicId, g])
);

export const TOTAL_QUIZ_QUESTIONS = LEARNING_GUIDES.reduce((sum, g) => sum + g.quiz.length, 0);
