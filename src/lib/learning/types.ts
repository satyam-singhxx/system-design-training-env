export interface TradeOffItem {
  dimension: string;
  optionA: string;
  optionB: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface TopicLearningGuide {
  topicId: string;
  plainExplanation: string;
  realExample: string;
  tradeOffs: TradeOffItem[];
  interviewPhrasing: string[];
  quiz: [QuizQuestion, QuizQuestion, QuizQuestion];
}
