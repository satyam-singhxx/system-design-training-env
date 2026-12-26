import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { TopicLearningGuide } from '../lib/learning';
import type { QuizTopicResult } from '../lib/progress';

function InlineMarkdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <>{children}</>,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

interface TopicLearningPanelProps {
  guide: TopicLearningGuide;
  savedResult: QuizTopicResult | undefined;
  onSaveQuiz: (topicId: string, result: QuizTopicResult) => void;
  section: 'explain' | 'quiz';
}

export function TopicLearningPanel({
  guide,
  savedResult,
  onSaveQuiz,
  section,
}: TopicLearningPanelProps) {
  const [answers, setAnswers] = useState<number[]>(
    () => savedResult?.answers ?? [-1, -1, -1]
  );
  const [submitted, setSubmitted] = useState<boolean>(() => Boolean(savedResult));

  useEffect(() => {
    setAnswers(savedResult?.answers ?? [-1, -1, -1]);
    setSubmitted(Boolean(savedResult));
  }, [guide.topicId, savedResult]);

  if (section === 'explain') {
    return (
      <div className="learning-stack">
        <div className="learning-card">
          <div className="learning-card-head">
            <span className="layer-chip explain">My Explanations</span>
            <h3>Plain-Language Mental Model</h3>
          </div>
          <p className="learning-prose">
            <InlineMarkdown text={guide.plainExplanation} />
          </p>
        </div>

        <div className="learning-card">
          <div className="learning-card-head">
            <span className="layer-chip explain">My Explanations</span>
            <h3>Real-World Example</h3>
          </div>
          <p className="learning-prose">
            <InlineMarkdown text={guide.realExample} />
          </p>
        </div>

        <div className="learning-card">
          <div className="learning-card-head">
            <span className="layer-chip explain">My Explanations</span>
            <h3>Key Trade-Offs</h3>
          </div>
          <div className="tradeoff-list">
            {guide.tradeOffs.map((t, i) => (
              <div key={i} className="tradeoff-row">
                <div className="tradeoff-dim">{t.dimension}</div>
                <div className="tradeoff-cols">
                  <div className="tradeoff-col">
                    <InlineMarkdown text={t.optionA} />
                  </div>
                  <div className="tradeoff-col">
                    <InlineMarkdown text={t.optionB} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="learning-card">
          <div className="learning-card-head">
            <span className="layer-chip explain">My Explanations</span>
            <h3>How to Say It in an Interview</h3>
          </div>
          <div className="quote-list">
            {guide.interviewPhrasing.map((phrase, i) => (
              <blockquote key={i} className="interview-quote">
                <InlineMarkdown text={phrase} />
              </blockquote>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const allAnswered = answers.every((a) => a >= 0);
  const currentScore = guide.quiz.reduce(
    (sum, q, i) => sum + (answers[i] === q.correctIndex ? 1 : 0),
    0
  );

  const handleSubmit = () => {
    if (!allAnswered) return;
    setSubmitted(true);
    onSaveQuiz(guide.topicId, {
      answers: [...answers],
      score: currentScore,
      total: guide.quiz.length,
      completedAt: new Date().toISOString(),
    });
  };

  const handleRetry = () => {
    setAnswers([-1, -1, -1]);
    setSubmitted(false);
  };

  return (
    <div className="learning-stack">
      <div className="quiz-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="layer-chip exercise">Exercises</span>
          <strong>3-Question Concept Check</strong>
        </div>
        {submitted ? (
          <div className="btn-row">
            <span
              className={`badge ${
                currentScore === 3 ? 'ok' : currentScore >= 2 ? 'warn' : 'err'
              }`}
            >
              Score: {currentScore} / {guide.quiz.length}
            </span>
            <button type="button" className="btn" onClick={handleRetry}>
              Retry Quiz
            </button>
          </div>
        ) : (
          <span className="muted-inline">
            {answers.filter((a) => a >= 0).length} / {guide.quiz.length} answered
          </span>
        )}
      </div>

      {guide.quiz.map((q, qi) => {
        const chosen = answers[qi] ?? -1;
        const isCorrect = chosen === q.correctIndex;
        return (
          <fieldset key={q.id} className="quiz-card">
            <legend className="quiz-q">
              <span className="quiz-num">Q{qi + 1}.</span> {q.question}
            </legend>
            <div className="quiz-options">
              {q.options.map((opt, oi) => {
                const selected = chosen === oi;
                let cls = 'quiz-opt';
                if (submitted) {
                  if (oi === q.correctIndex) cls += ' correct';
                  else if (selected && !isCorrect) cls += ' wrong';
                } else if (selected) {
                  cls += ' selected';
                }
                return (
                  <label key={oi} className={cls}>
                    <input
                      type="radio"
                      name={q.id}
                      checked={selected}
                      disabled={submitted}
                      onChange={() => {
                        setAnswers((prev) => {
                          const next = [...prev];
                          next[qi] = oi;
                          return next;
                        });
                      }}
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </div>
            {submitted && (
              <div className={`inline-notice ${isCorrect ? 'ok' : 'err'}`} style={{ marginTop: 10, marginBottom: 0 }}>
                <strong>{isCorrect ? 'Correct.' : 'Not quite.'}</strong> {q.explanation}
              </div>
            )}
          </fieldset>
        );
      })}

      {!submitted && (
        <div>
          <button
            type="button"
            className="btn primary"
            disabled={!allAnswered}
            onClick={handleSubmit}
          >
            Check Answers
          </button>
        </div>
      )}
    </div>
  );
}
