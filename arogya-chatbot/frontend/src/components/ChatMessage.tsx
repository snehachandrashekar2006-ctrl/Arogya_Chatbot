import { Sparkles, UserRound, Volume2 } from 'lucide-react'

interface ChatMessageProps {
  message: string
  isBot: boolean
  timestamp: string
  onSpeak?: (message: string) => void
  listenLabel: string
}

export function ChatMessage({ message, isBot, timestamp, onSpeak, listenLabel }: ChatMessageProps) {
  if (isBot) {
    return (
      <div className="flex max-w-[92%] gap-3 md:max-w-[84%]">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#dcebe3] text-[#24524a]">
          <Sparkles size={18} aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="rounded-lg rounded-tl-sm border border-zinc-200 bg-white p-4 shadow-sm">
            <p className="whitespace-pre-wrap break-words text-base leading-7 text-zinc-800">
              {message || '...'}
            </p>
          </div>
          <div className="flex items-center gap-2 pl-1 text-xs text-zinc-400">
            <span>{timestamp}</span>
            {message && onSpeak && (
              <button
                type="button"
                onClick={() => onSpeak(message)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[#24524a] transition hover:bg-[#dcebe3]"
                title={listenLabel}
              >
                <Volume2 size={13} aria-hidden="true" />
                <span>{listenLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="ml-auto flex max-w-[92%] flex-row-reverse gap-3 md:max-w-[84%]">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#24524a] text-white shadow-sm">
        <UserRound size={18} aria-hidden="true" />
      </div>
      <div className="min-w-0 space-y-1">
        <div className="rounded-lg rounded-tr-sm bg-[#24524a] p-4 text-white shadow-sm">
          <p className="whitespace-pre-wrap break-words text-base leading-7">{message}</p>
        </div>
        <div className="pr-1 text-right text-xs text-zinc-400">{timestamp}</div>
      </div>
    </div>
  )
}
