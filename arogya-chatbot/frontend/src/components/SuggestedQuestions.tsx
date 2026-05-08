import { Volume2 } from 'lucide-react'

interface SuggestedQuestionsProps {
  onSelectQuestion: (question: string) => void
  onSpeakQuestion?: (question: string) => void
  questions: string[]
  speakLabel: string
}

export function SuggestedQuestions({ onSelectQuestion, onSpeakQuestion, questions, speakLabel }: SuggestedQuestionsProps) {
  return (
    <div className="flex flex-col gap-2">
      {questions.map((question) => (
        <div key={question} className="flex overflow-hidden rounded-lg border border-zinc-200 bg-[#fbfaf7] transition focus-within:border-[#2f665c] hover:border-[#2f665c] hover:bg-[#eef6f1]">
          <button
            type="button"
            onClick={() => onSelectQuestion(question)}
            className="min-w-0 flex-1 px-3 py-2 text-left text-sm leading-5 text-zinc-700 transition hover:text-[#24524a]"
          >
            {question}
          </button>
          {onSpeakQuestion && (
            <button
              type="button"
              onClick={() => onSpeakQuestion(question)}
              className="flex w-10 shrink-0 items-center justify-center border-l border-zinc-200 text-[#24524a] transition hover:bg-[#dcebe3]"
              title={speakLabel}
              aria-label={`${speakLabel}: ${question}`}
            >
              <Volume2 size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
