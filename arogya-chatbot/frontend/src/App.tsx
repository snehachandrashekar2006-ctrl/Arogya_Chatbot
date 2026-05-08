import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlertCircle,
  Languages,
  Loader2,
  Mic,
  MicOff,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react'
import { ChatMessage } from './components/ChatMessage'
import { SuggestedQuestions } from './components/SuggestedQuestions'

const normalizeApiBaseUrl = (url: string) => url.trim().replace(/\/$/, '')

const LOCAL_BACKEND_HOSTS = ['127.0.0.1', 'localhost']

const isLocalBrowserHost = (hostname = window.location.hostname) =>
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname === '[::1]' ||
  hostname === '::1' ||
  hostname.endsWith('.localhost')

const getApiBaseUrls = () => {
  const configuredUrls = [
    import.meta.env.VITE_API_BASE_URL,
    import.meta.env.VITE_API_URL,
  ].filter(Boolean) as string[]

  const devBackendUrls =
    window.location.port.startsWith('517') || isLocalBrowserHost()
      ? LOCAL_BACKEND_HOSTS.flatMap((host) => [
          `http://${host}:8000`,
          `http://${host}:8001`,
        ])
      : [
          `${window.location.protocol}//${window.location.hostname}:8000`,
          `${window.location.protocol}//${window.location.hostname}:8001`,
        ]

  return [...configuredUrls, ...devBackendUrls, '']
    .map(normalizeApiBaseUrl)
    .filter((url, index, urls) => urls.indexOf(url) === index)
}

const API_BASE_URLS = getApiBaseUrls()

const apiFetch = async (path: string, init?: RequestInit) => {
  let lastError: unknown

  for (const baseUrl of API_BASE_URLS) {
    try {
      return await fetch(`${baseUrl}${path}`, init)
    } catch (error) {
      lastError = error
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Could not connect to the chat server')
}
const DEFAULT_LANGUAGES = ['English', 'Hindi', 'Kannada']

type LanguageName = 'English' | 'Hindi' | 'Kannada'

interface Message {
  id: number
  text: string
  isBot: boolean
  timestamp: string
}

interface AppSettings {
  languages?: string[]
  providerConfigured?: boolean
  suggestedQuestions?: string[]
  suggestedQuestionsByLanguage?: Record<string, string[]>
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number
  results: SpeechRecognitionResultList
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  maxAlternatives: number
  onend: (() => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  start: () => void
  stop: () => void
}

type MicrophonePermissionState = PermissionState | 'unknown'

interface SpeechSynthesisVoiceWithLang extends SpeechSynthesisVoice {
  lang: string
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognition
    webkitSpeechRecognition?: new () => SpeechRecognition
  }
}

const speechLanguageCodes: Record<string, string> = {
  English: 'en-US',
  Hindi: 'hi-IN',
  Kannada: 'kn-IN',
}

const voiceNameHints: Record<string, RegExp> = {
  English: /english|india|indian|heera|neerja|ravi|aria|jenny|zira|guy/i,
  Hindi: /hindi|india|kalpana|hemant|heera|neerja|ravi/i,
  Kannada: /kannada|kn-in|gagan|shruti|ಕನ್ನಡ/i,
}

const voiceInstallHelp: Record<string, string> = {
  English: 'English voice is not installed. I will use the browser default voice.',
  Hindi: 'Hindi voice is not installed in this browser/Windows. I will show the response as text.',
  Kannada: 'Kannada voice is not installed in this browser/Windows. I will show the response as text.',
}

const getMicrophonePermissionState = async (): Promise<MicrophonePermissionState> => {
  if (!navigator.permissions?.query) {
    return 'unknown'
  }

  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName })
    return status.state
  } catch (error) {
    return 'unknown'
  }
}

const requestMicrophoneAccess = async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('media-devices-unavailable')
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
    },
  })
  stream.getTracks().forEach((track) => track.stop())
}

const uiCopy: Record<LanguageName, {
  assistantName: string
  title: string
  subtitle: string
  languageLabel: string
  placeholder: string
  initialMessage: string
  quickLabel: string
  reset: string
  listening: string
  micUnavailable: string
  voiceError: string
  safety: string
  providerMissing: string
  loadingSettings: string
  clinicalSafetyLabel: string
  voiceModeLabel: string
  thinkingLabel: string
  sendLabel: string
  voiceSearchLabel: string
  speakQuestionLabel: string
  listenLabel: string
  voiceFollowsLabel: string
  voiceSelectedLabel: string
  voiceReadyLabel: string
  voiceFailedLabel: string
  voiceNotSupportedLabel: string
  suggestions: string[]
}> = {
  English: {
    assistantName: 'Arogya Assistant',
    title: 'Ask Arogya Clinic',
    subtitle: 'Chat in English, Hindi, or Kannada. Use the mic for voice search and get clinic-aware answers.',
    languageLabel: 'Language',
    placeholder: 'Type or speak your question...',
    initialMessage: 'Namaste. I can help with clinic timings, doctors, appointments, pharmacy, lab tests, and fees.',
    quickLabel: 'Quick questions',
    reset: 'Reset chat',
    listening: 'Listening...',
    micUnavailable: 'Voice search is not supported in this browser.',
    voiceError: 'I could not capture that clearly. Please try again.',
    safety: 'For emergencies, call +91-98765-43210 or dial 112 immediately.',
    providerMissing: 'The backend AI provider is not configured. Add the API key in backend/.env.',
    loadingSettings: 'Loading chat settings...',
    clinicalSafetyLabel: 'Clinical safety',
    voiceModeLabel: 'Voice + AI chat',
    thinkingLabel: 'Thinking...',
    sendLabel: 'Send',
    voiceSearchLabel: 'Voice search',
    speakQuestionLabel: 'Speak question',
    listenLabel: 'Listen',
    voiceFollowsLabel: 'Voice follows selected language',
    voiceSelectedLabel: 'voice selected',
    voiceReadyLabel: 'voice ready',
    voiceFailedLabel: 'voice failed',
    voiceNotSupportedLabel: 'Text-to-speech is not supported in this browser.',
    suggestions: [
      'What are the clinic hours?',
      'Which doctors are available?',
      'Do I need an appointment?',
      'What lab tests are available?',
      'Is the pharmacy available?',
      'What are the consultation fees?',
      'Do you accept insurance?',
      'What payment methods are accepted?',
      'Is parking available?',
      'Can I get reports online?',
      'Is home sample collection available?',
      'What should I do in an emergency?',
    ],
  },
  Hindi: {
    assistantName: 'आरोग्य सहायक',
    title: 'आरोग्य क्लिनिक से पूछें',
    subtitle: 'हिंदी, कन्नड़ या अंग्रेज़ी में चैट करें। आवाज़ से सवाल पूछने के लिए माइक इस्तेमाल करें।',
    languageLabel: 'भाषा',
    placeholder: 'अपना सवाल लिखें या बोलें...',
    initialMessage: 'नमस्ते। मैं क्लिनिक समय, डॉक्टर, अपॉइंटमेंट, फार्मेसी, लैब टेस्ट और फीस में मदद कर सकता हूँ।',
    quickLabel: 'जल्दी पूछें',
    reset: 'चैट रीसेट करें',
    listening: 'सुन रहा हूँ...',
    micUnavailable: 'इस ब्राउज़र में वॉइस सर्च उपलब्ध नहीं है।',
    voiceError: 'आवाज़ साफ़ नहीं मिली। कृपया फिर कोशिश करें।',
    safety: 'आपातकाल में +91-98765-43210 पर कॉल करें या तुरंत 112 डायल करें।',
    providerMissing: 'बैकएंड AI प्रदाता कॉन्फ़िगर नहीं है। backend/.env में API key जोड़ें।',
    loadingSettings: 'चैट सेटिंग लोड हो रही हैं...',
    clinicalSafetyLabel: 'क्लिनिकल सुरक्षा',
    voiceModeLabel: 'वॉइस + AI चैट',
    thinkingLabel: 'सोच रहा हूँ...',
    sendLabel: 'भेजें',
    voiceSearchLabel: 'वॉइस सर्च',
    speakQuestionLabel: 'प्रश्न सुनें',
    listenLabel: 'सुनें',
    voiceFollowsLabel: 'आवाज़ चुनी गई भाषा के अनुसार चलेगी',
    voiceSelectedLabel: 'आवाज़ चुनी गई',
    voiceReadyLabel: 'आवाज़ तैयार है',
    voiceFailedLabel: 'आवाज़ नहीं चली',
    voiceNotSupportedLabel: 'इस ब्राउज़र में टेक्स्ट-टू-स्पीच उपलब्ध नहीं है।',
    suggestions: [
      'क्लिनिक का समय क्या है?',
      'कौन से डॉक्टर उपलब्ध हैं?',
      'क्या अपॉइंटमेंट चाहिए?',
      'कौन से लैब टेस्ट उपलब्ध हैं?',
      'क्या फार्मेसी उपलब्ध है?',
      'परामर्श फीस कितनी है?',
      'क्या आप इंश्योरेंस स्वीकार करते हैं?',
      'कौन से पेमेंट तरीके स्वीकार हैं?',
      'क्या पार्किंग उपलब्ध है?',
      'क्या रिपोर्ट ऑनलाइन मिल सकती है?',
      'क्या घर से सैंपल कलेक्शन उपलब्ध है?',
      'आपातकाल में क्या करना चाहिए?',
    ],
  },
  Kannada: {
    assistantName: 'ಆರೋಗ್ಯ ಸಹಾಯಕ',
    title: 'ಆರೋಗ್ಯ ಕ್ಲಿನಿಕ್ ಕೇಳಿ',
    subtitle: 'ಕನ್ನಡ, ಹಿಂದಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಚಾಟ್ ಮಾಡಿ. ಧ್ವನಿ ಹುಡುಕಾಟಕ್ಕೆ ಮೈಕ್ ಬಳಸಿ.',
    languageLabel: 'ಭಾಷೆ',
    placeholder: 'ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ಬರೆಯಿರಿ ಅಥವಾ ಮಾತನಾಡಿ...',
    initialMessage: 'ನಮಸ್ಕಾರ. ಕ್ಲಿನಿಕ್ ಸಮಯ, ವೈದ್ಯರು, ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್, ಫಾರ್ಮಸಿ, ಲ್ಯಾಬ್ ಪರೀಕ್ಷೆಗಳು ಮತ್ತು ಶುಲ್ಕಗಳ ಬಗ್ಗೆ ಸಹಾಯ ಮಾಡುತ್ತೇನೆ.',
    quickLabel: 'ತ್ವರಿತ ಪ್ರಶ್ನೆಗಳು',
    reset: 'ಚಾಟ್ ಮರುಹೊಂದಿಸಿ',
    listening: 'ಕೇಳುತ್ತಿದೆ...',
    micUnavailable: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಹುಡುಕಾಟ ಲಭ್ಯವಿಲ್ಲ.',
    voiceError: 'ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಸಿಕ್ಕಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    safety: 'ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ +91-98765-43210 ಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ತಕ್ಷಣ 112 ಡಯಲ್ ಮಾಡಿ.',
    providerMissing: 'ಬ್ಯಾಕೆಂಡ್ AI provider configure ಆಗಿಲ್ಲ. backend/.env ನಲ್ಲಿ API key ಸೇರಿಸಿ.',
    loadingSettings: 'ಚಾಟ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಲೋಡ್ ಆಗುತ್ತಿವೆ...',
    clinicalSafetyLabel: 'ಕ್ಲಿನಿಕಲ್ ಸುರಕ್ಷತೆ',
    voiceModeLabel: 'ಧ್ವನಿ + AI ಚಾಟ್',
    thinkingLabel: 'ಯೋಚಿಸುತ್ತಿದೆ...',
    sendLabel: 'ಕಳುಹಿಸಿ',
    voiceSearchLabel: 'ಧ್ವನಿ ಹುಡುಕಾಟ',
    speakQuestionLabel: 'ಪ್ರಶ್ನೆ ಕೇಳಿ',
    listenLabel: 'ಕೇಳಿ',
    voiceFollowsLabel: 'ಧ್ವನಿ ಆಯ್ದ ಭಾಷೆಯನ್ನು ಅನುಸರಿಸುತ್ತದೆ',
    voiceSelectedLabel: 'ಧ್ವನಿ ಆಯ್ಕೆಯಾಗಿದೆ',
    voiceReadyLabel: 'ಧ್ವನಿ ಸಿದ್ಧವಾಗಿದೆ',
    voiceFailedLabel: 'ಧ್ವನಿ ಕಾರ್ಯನಿರ್ವಹಿಸಲಿಲ್ಲ',
    voiceNotSupportedLabel: 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ text-to-speech ಲಭ್ಯವಿಲ್ಲ.',
    suggestions: [
      'ಕ್ಲಿನಿಕ್ ಸಮಯ ಏನು?',
      'ಯಾವ ವೈದ್ಯರು ಲಭ್ಯವಿದ್ದಾರೆ?',
      'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬೇಕೇ?',
      'ಯಾವ ಲ್ಯಾಬ್ ಪರೀಕ್ಷೆಗಳು ಲಭ್ಯವಿವೆ?',
      'ಫಾರ್ಮಸಿ ಲಭ್ಯವಿದೆಯೇ?',
      'ಸಲಹೆ ಶುಲ್ಕ ಎಷ್ಟು?',
      'ವಿಮೆ ಸ್ವೀಕರಿಸುತ್ತೀರಾ?',
      'ಯಾವ ಪಾವತಿ ವಿಧಾನಗಳು ಸ್ವೀಕರಿಸಲಾಗುತ್ತವೆ?',
      'ಪಾರ್ಕಿಂಗ್ ಲಭ್ಯವಿದೆಯೇ?',
      'ರಿಪೋರ್ಟ್ ಆನ್‌ಲೈನ್ ಸಿಗುತ್ತದೆಯೇ?',
      'ಮನೆಯಿಂದ ಸ್ಯಾಂಪಲ್ ಸಂಗ್ರಹ ಲಭ್ಯವಿದೆಯೇ?',
      'ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ಏನು ಮಾಡಬೇಕು?',
    ],
  },
}

function getCopy(language: string) {
  return uiCopy[(language as LanguageName) in uiCopy ? (language as LanguageName) : 'English']
}

function nowLabel() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function createInitialMessage(language: string): Message {
  return {
    id: 1,
    text: getCopy(language).initialMessage,
    isBot: true,
    timestamp: nowLabel(),
  }
}

export default function App() {
  const [language, setLanguage] = useState('English')
  const [languages, setLanguages] = useState<string[]>(DEFAULT_LANGUAGES)
  const [messages, setMessages] = useState<Message[]>([createInitialMessage('English')])
  const [inputValue, setInputValue] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [showThinkingIndicator, setShowThinkingIndicator] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const [settingsLoading, setSettingsLoading] = useState(true)
  const [settingsSuggestedQuestions, setSettingsSuggestedQuestions] = useState<string[]>([])
  const [settingsSuggestedQuestionsByLanguage, setSettingsSuggestedQuestionsByLanguage] = useState<Record<string, string[]>>({})
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoiceWithLang[]>([])
  const [microphonePermission, setMicrophonePermission] = useState<MicrophonePermissionState>('unknown')
  const [activeVoiceLabel, setActiveVoiceLabel] = useState(getCopy('English').voiceFollowsLabel)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<SpeechRecognition | null>(null)
  const voiceDraftBeforeListeningRef = useRef('')
  const sessionIdRef = useRef(`session-${Date.now()}`)
  const copy = useMemo(() => getCopy(language), [language])
  const quickQuestions = useMemo(() => {
    const backendQuestions =
      settingsSuggestedQuestionsByLanguage[language] ??
      (language === 'English' ? settingsSuggestedQuestions : [])
    const seen = new Set<string>()
    return [...backendQuestions, ...copy.suggestions].filter((question) => {
      const normalized = question.trim().toLowerCase()
      if (!normalized || seen.has(normalized)) return false
      seen.add(normalized)
      return true
    })
  }, [copy, language, settingsSuggestedQuestions, settingsSuggestedQuestionsByLanguage])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isTyping])

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const response = await apiFetch('/settings')
        if (!response.ok) {
          throw new Error('Failed to load chat settings')
        }

        const data: AppSettings = await response.json()
        const requestedLanguages = (data.languages ?? []).filter((item) => DEFAULT_LANGUAGES.includes(item))
        if (requestedLanguages.length > 0) {
          setLanguages(requestedLanguages)
        }
        setSettingsSuggestedQuestions(data.suggestedQuestions ?? [])
        setSettingsSuggestedQuestionsByLanguage(data.suggestedQuestionsByLanguage ?? {})

        setSettingsError(data.providerConfigured === false ? getCopy(language).providerMissing : '')
      } catch (error) {
        console.error('Error loading app settings:', error)
      } finally {
        setSettingsLoading(false)
      }
    }

    loadSettings()
  }, [])

  useEffect(() => {
    setMessages((currentMessages) => {
      if (currentMessages.length !== 1 || !currentMessages[0].isBot) return currentMessages
      return [createInitialMessage(language)]
    })
    setSettingsError((currentError) => (currentError ? getCopy(language).providerMissing : ''))
    setActiveVoiceLabel(getCopy(language).voiceFollowsLabel)
    setVoiceError('')
  }, [language])

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop()
      window.speechSynthesis?.cancel()
    }
  }, [])

  useEffect(() => {
    if (!('speechSynthesis' in window)) return

    const loadVoices = () => {
      setSpeechVoices(window.speechSynthesis.getVoices() as SpeechSynthesisVoiceWithLang[])
    }

    loadVoices()
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices)
    }
  }, [])

  useEffect(() => {
    let permissionStatus: PermissionStatus | null = null

    const updateMicrophonePermission = async () => {
      if (!navigator.permissions?.query) {
        setMicrophonePermission('unknown')
        return
      }

      try {
        permissionStatus = await navigator.permissions.query({ name: 'microphone' as PermissionName })
        setMicrophonePermission(permissionStatus.state)
        permissionStatus.onchange = () => setMicrophonePermission(permissionStatus?.state ?? 'unknown')
      } catch (error) {
        setMicrophonePermission('unknown')
      }
    }

    updateMicrophonePermission()

    return () => {
      if (permissionStatus) {
        permissionStatus.onchange = null
      }
    }
  }, [])

  const getVoiceForLanguage = (spokenLanguage: string, availableVoices = speechVoices) => {
    const targetLang = speechLanguageCodes[spokenLanguage] ?? 'en-IN'
    const languagePrefix = targetLang.slice(0, 2).toLowerCase()
    const voiceHint = voiceNameHints[spokenLanguage]
    const voices =
      availableVoices.length > 0
        ? availableVoices
        : (window.speechSynthesis?.getVoices() as SpeechSynthesisVoiceWithLang[] | undefined) ?? []
    const sameLocaleVoices = voices.filter((voice) => voice.lang.toLowerCase() === targetLang.toLowerCase())
    const sameLanguageVoices = voices.filter((voice) => voice.lang.toLowerCase().startsWith(languagePrefix))
    const hintedVoices = voiceHint
      ? voices.filter((voice) => voiceHint.test(`${voice.name} ${voice.lang}`))
      : []
    const hintedLocaleVoice = voiceHint
      ? sameLocaleVoices.find((voice) => voiceHint.test(`${voice.name} ${voice.lang}`))
      : undefined
    const hintedLanguageVoice = voiceHint
      ? sameLanguageVoices.find((voice) => voiceHint.test(`${voice.name} ${voice.lang}`))
      : undefined

    return {
      targetLang,
      voice: hintedLocaleVoice ?? sameLocaleVoices[0] ?? hintedLanguageVoice ?? sameLanguageVoices[0] ?? hintedVoices[0] ?? null,
      voiceCount: voices.length,
    }
  }

  const getVoiceReadinessSummary = () => {
    const voices =
      speechVoices.length > 0
        ? speechVoices
        : (window.speechSynthesis?.getVoices() as SpeechSynthesisVoiceWithLang[] | undefined) ?? []
    const voiceLabels = languages.map((supportedLanguage) => {
      const { targetLang, voice } = getVoiceForLanguage(supportedLanguage, voices)
      const hasSameLanguageVoice = voices.some((item) =>
        item.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()),
      )
      if (voice || hasSameLanguageVoice || supportedLanguage === 'English') {
        return `${supportedLanguage}: voice ready`
      }

      return `${supportedLanguage}: text response ready`
    })
    const micLabel = !window.isSecureContext
      ? 'Mic: blocked on network HTTP'
      : microphonePermission === 'granted'
        ? 'Mic: allowed'
        : microphonePermission === 'denied'
          ? 'Mic: blocked in browser'
          : 'Mic: click to allow'

    return `${micLabel} | ${voiceLabels.join(' | ')}`
  }

  const canSpeakLanguage = (spokenLanguage: string) => {
    return Boolean(spokenLanguage && 'speechSynthesis' in window)
  }

  const loadSpeechVoices = async () => {
    if (!('speechSynthesis' in window)) return []

    const currentVoices = window.speechSynthesis.getVoices() as SpeechSynthesisVoiceWithLang[]
    if (currentVoices.length > 0) {
      setSpeechVoices(currentVoices)
      return currentVoices
    }

    return new Promise<SpeechSynthesisVoiceWithLang[]>((resolve) => {
      const handleVoicesChanged = () => {
        window.clearTimeout(timeout)
        const voices = window.speechSynthesis.getVoices() as SpeechSynthesisVoiceWithLang[]
        setSpeechVoices(voices)
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged)
        resolve(voices)
      }

      const timeout = window.setTimeout(() => {
        window.speechSynthesis.removeEventListener('voiceschanged', handleVoicesChanged)
        const voices = window.speechSynthesis.getVoices() as SpeechSynthesisVoiceWithLang[]
        setSpeechVoices(voices)
        resolve(voices)
      }, 600)

      window.speechSynthesis.addEventListener('voiceschanged', handleVoicesChanged)
    })
  }

  const speakText = async (text: string, spokenLanguage = language) => {
    const cleanText = text.trim()
    if (!cleanText || !('speechSynthesis' in window)) {
      setVoiceError(getCopy(spokenLanguage).voiceNotSupportedLabel)
      return
    }

    const browserVoices = window.speechSynthesis.getVoices() as SpeechSynthesisVoiceWithLang[]
    let loadedVoices = browserVoices.length > 0 ? browserVoices : speechVoices
    if (loadedVoices.length === 0) {
      loadedVoices = await loadSpeechVoices().catch((error) => {
        console.error('Error loading speech voices:', error)
        return []
      })
    }
    window.speechSynthesis.cancel()
    const { targetLang, voice } = getVoiceForLanguage(spokenLanguage, loadedVoices)
    const hasSelectedLanguageVoice =
      spokenLanguage === 'English' ||
      Boolean(voice) ||
      loadedVoices.some((item) => item.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()))

    const utterance = new SpeechSynthesisUtterance(cleanText)

    utterance.lang = targetLang
    utterance.rate = spokenLanguage === 'English' ? 0.96 : 0.92
    utterance.pitch = spokenLanguage === 'English' ? 0.98 : 1
    utterance.volume = 1
    if (voice) {
      utterance.voice = voice
    }
    utterance.onstart = () => {
      setActiveVoiceLabel(`${spokenLanguage}: speaking`)
    }
    utterance.onerror = (event) => {
      if (event.error === 'canceled' || event.error === 'interrupted') {
        return
      }

      setVoiceError(voiceInstallHelp[spokenLanguage] ?? getCopy(spokenLanguage).voiceFailedLabel)
      setActiveVoiceLabel(`${spokenLanguage}: ${getCopy(spokenLanguage).voiceFailedLabel}`)
    }
    utterance.onend = () => {
      setActiveVoiceLabel(`${spokenLanguage}: ${getCopy(spokenLanguage).voiceReadyLabel}`)
    }

    setActiveVoiceLabel(voice ? `${spokenLanguage}: ${voice.name} (${voice.lang})` : `${spokenLanguage}: browser default (${targetLang})`)
    setVoiceError(hasSelectedLanguageVoice ? '' : voiceInstallHelp[spokenLanguage] ?? '')
    window.speechSynthesis.resume()
    window.setTimeout(() => {
      window.speechSynthesis.speak(utterance)
      window.speechSynthesis.resume()
    }, 0)
    window.setTimeout(() => window.speechSynthesis.resume(), 150)
  }

  const handleReset = async () => {
    recognitionRef.current?.stop()
    window.speechSynthesis?.cancel()
    setInputValue('')
    setVoiceError('')
    setIsTyping(false)
    setShowThinkingIndicator(false)
    setActiveVoiceLabel(copy.voiceFollowsLabel)
    setMessages([createInitialMessage(language)])

    try {
      await apiFetch('/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionIdRef.current }),
      })
      sessionIdRef.current = `session-${Date.now()}`
    } catch (error) {
      console.error('Error resetting chat memory:', error)
    }
  }

  const handleLanguageChange = (nextLanguage: string) => {
    recognitionRef.current?.stop()
    window.speechSynthesis?.cancel()
    setLanguage(nextLanguage)
    setInputValue('')
    setVoiceError('')
    setIsTyping(false)
    setShowThinkingIndicator(false)
    setActiveVoiceLabel(`${nextLanguage}: ${getCopy(nextLanguage).voiceSelectedLabel}`)
    setMessages([createInitialMessage(nextLanguage)])
    apiFetch('/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionIdRef.current }),
    }).catch((error) => console.error('Error resetting chat memory after language change:', error))
    sessionIdRef.current = `session-${Date.now()}`
  }

  const handleSend = async (draft?: string, speakResponse = false) => {
    const text = (draft ?? inputValue).trim()
    if (!text) return

    const userMessage: Message = {
      id: Date.now(),
      text,
      isBot: false,
      timestamp: nowLabel(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInputValue('')
    setVoiceError('')
    setIsTyping(true)
    setShowThinkingIndicator(false)
    const thinkingTimer = window.setTimeout(() => setShowThinkingIndicator(true), 450)

    const botMessageId = Date.now() + 1
    setMessages((prev) => [
      ...prev,
      {
        id: botMessageId,
        text: '',
        isBot: true,
        timestamp: nowLabel(),
      },
    ])

    try {
      const response = await apiFetch('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          session_id: sessionIdRef.current,
          language,
        }),
      })

      if (!response.ok) {
        throw new Error('Network response was not ok')
      }

      const contentType = response.headers.get('content-type') ?? ''
      if (contentType.includes('application/json')) {
        const data: { answer?: string } = await response.json()
        const answer = data.answer ?? ''
        setIsTyping(false)
        setShowThinkingIndicator(false)
        setMessages((prev) =>
          prev.map((message) =>
            message.id === botMessageId ? { ...message, text: answer } : message,
          ),
        )
        if (speakResponse && answer) {
          void speakText(answer, language)
        }
        return
      }

      if (!response.body) {
        throw new Error('Network response was not ok')
      }

      setIsTyping(false)
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffered = ''
      let streamedAnswer = ''

      while (true) {
        const { value, done } = await reader.read()
        if (done) break

        buffered += decoder.decode(value, { stream: true })
        const events = buffered.split('\n\n')
        buffered = events.pop() ?? ''

        for (const event of events) {
          const dataLine = event.split('\n').find((line) => line.startsWith('data: '))
          if (!dataLine) continue

          try {
            const data = JSON.parse(dataLine.replace('data: ', '').trim())
            if (data.type === 'chunk') {
              streamedAnswer += data.data
              setMessages((prev) =>
                prev.map((message) =>
                  message.id === botMessageId ? { ...message, text: message.text + data.data } : message,
                ),
              )
            }
          } catch (error) {
            console.error('Error parsing SSE JSON:', error)
          }
        }
      }
      if (speakResponse && streamedAnswer) {
        void speakText(streamedAnswer, language)
      }
    } catch (error) {
      console.error('Error fetching chat:', error)
      setMessages((prev) =>
        prev.map((message) =>
          message.id === botMessageId
            ? { ...message, text: 'Sorry, I am having trouble connecting to the server.' }
            : message,
        ),
      )
    } finally {
      window.clearTimeout(thinkingTimer)
      setIsTyping(false)
      setShowThinkingIndicator(false)
    }
  }

  const handleKeyPress = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleSend()
    }
  }

  const handleSuggestedQuestion = (question: string) => {
    setInputValue(question)
    handleSend(question)
  }

  const buildVoiceInputValue = (transcript: string) => {
    const currentDraft = voiceDraftBeforeListeningRef.current.trim()
    return currentDraft ? `${currentDraft} ${transcript}`.trim() : transcript
  }

  const handleVoiceSearch = async () => {
    setVoiceError('')
    inputRef.current?.focus()

    if (isListening) {
      recognitionRef.current?.stop()
      setIsListening(false)
      return
    }

    if (!window.isSecureContext && !isLocalBrowserHost()) {
      setVoiceError('Voice search needs localhost, 127.0.0.1, or HTTPS. Browser mic input is blocked on plain network URLs.')
      return
    }

    window.speechSynthesis?.cancel()
    const currentMicrophonePermission = await getMicrophonePermissionState()
    setMicrophonePermission(currentMicrophonePermission)
    if (currentMicrophonePermission === 'denied') {
      setVoiceError('Microphone access is blocked. Click the site controls icon near the address bar, set Microphone to Allow, then try again.')
      return
    }

    try {
      await requestMicrophoneAccess()
      setMicrophonePermission('granted')
    } catch (error) {
      const mediaError = error as DOMException | Error
      const mediaErrorMessages: Record<string, string> = {
        NotAllowedError: 'Microphone access is blocked. Click the site controls icon near the address bar, set Microphone to Allow, then try again.',
        NotFoundError: 'No microphone was found. Connect or enable a microphone and try again.',
        NotReadableError: 'Your microphone is already in use by another app. Close the other app and try again.',
        SecurityError: 'Voice search needs localhost, 127.0.0.1, or HTTPS. Browser mic input is blocked on plain network URLs.',
        'media-devices-unavailable': 'Microphone input is not available in this browser. Open the app in Chrome or Edge on localhost or HTTPS.',
      }
      setVoiceError(mediaErrorMessages[mediaError.name] ?? mediaErrorMessages[mediaError.message] ?? copy.voiceError)
      setIsListening(false)
      return
    }

    const SpeechRecognitionConstructor = window.SpeechRecognition ?? window.webkitSpeechRecognition
    if (!SpeechRecognitionConstructor) {
      setVoiceError(copy.micUnavailable)
      return
    }

    const recognition = new SpeechRecognitionConstructor()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    recognition.lang = speechLanguageCodes[language] ?? 'en-IN'
    let heardTranscript = false
    let finalTranscript = ''
    let latestTranscript = ''
    let sentTranscript = false
    voiceDraftBeforeListeningRef.current = inputValue

    recognition.onresult = (event) => {
      let interimTranscript = ''

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const transcript = event.results[index][0]?.transcript ?? ''
        if (event.results[index].isFinal) {
          finalTranscript += transcript
        } else {
          interimTranscript += transcript
        }
      }

      const visibleTranscript = `${finalTranscript} ${interimTranscript}`.trim()
      if (visibleTranscript) {
        heardTranscript = true
        latestTranscript = visibleTranscript
        setInputValue(buildVoiceInputValue(visibleTranscript))
        window.setTimeout(() => inputRef.current?.focus(), 0)
      }

      const finalInputValue = buildVoiceInputValue(finalTranscript.trim())
      if (finalTranscript.trim()) {
        sentTranscript = true
        recognition.stop()
        handleSend(finalInputValue, true)
      }
    }
    recognition.onerror = (event) => {
      if (heardTranscript && (event.error === 'aborted' || event.error === 'no-speech')) {
        return
      }

      const errorMessages: Record<string, string> = {
        'not-allowed': 'Microphone access is blocked. Click the site controls icon near the address bar, set Microphone to Allow, then try again.',
        'service-not-allowed': 'Browser speech recognition is blocked for this site. Use Chrome or Edge, allow microphone access, and try again.',
        'audio-capture': 'No microphone was found. Connect or enable a microphone and try again.',
        'no-speech': 'I did not hear anything. Click the mic and speak clearly.',
        network: 'Voice recognition is unavailable in this browser right now. Type the question and I will still answer in the selected language.',
        aborted: 'Voice search stopped before I heard a question. Click the mic and try again.',
      }
      setVoiceError(errorMessages[event.error] ?? copy.voiceError)
      setIsListening(false)
    }
    recognition.onend = () => {
      recognitionRef.current = null
      setIsListening(false)
      const fallbackTranscript = finalTranscript.trim() || latestTranscript.trim()
      if (heardTranscript && fallbackTranscript && !sentTranscript) {
        sentTranscript = true
        handleSend(buildVoiceInputValue(fallbackTranscript), true)
      }
    }
    recognitionRef.current = recognition
    try {
      recognition.start()
      setIsListening(true)
    } catch (error) {
      console.error('Error starting voice search:', error)
      setVoiceError(copy.voiceError)
      setIsListening(false)
    }
  }

  const isSendDisabled = !inputValue.trim() || isTyping

  return (
    <div className="min-h-screen bg-[#f7f5f0] text-zinc-950 font-body-md">
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#24524a] text-white shadow-sm">
              <Stethoscope size={22} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#2f665c]">Arogya Clinic</p>
              <h1 className="truncate font-headline-md text-xl font-semibold text-zinc-950 md:text-2xl">
                {copy.assistantName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700">
              <Languages size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{copy.languageLabel}</span>
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="appearance-none border-none bg-transparent p-0 pr-1 text-sm font-semibold text-zinc-900 focus:ring-0"
              >
                {languages.map((supportedLanguage) => (
                  <option key={supportedLanguage} value={supportedLanguage}>
                    {supportedLanguage}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={handleReset}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-50"
              title={copy.reset}
            >
              <RefreshCcw size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid min-h-[calc(100vh-77px)] max-w-6xl gap-6 px-4 py-6 md:grid-cols-[320px_1fr] md:px-8">
        <aside className="space-y-4">
          <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-[#f1c55b] text-zinc-950">
              <Sparkles size={21} aria-hidden="true" />
            </div>
            <h2 className="font-headline-md text-2xl font-semibold text-zinc-950">{copy.title}</h2>
            <p className="mt-3 text-sm leading-6 text-zinc-600">{copy.subtitle}</p>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <ShieldCheck size={17} className="text-[#2f665c]" aria-hidden="true" />
              {copy.clinicalSafetyLabel}
            </div>
            <p className="text-sm leading-6 text-zinc-600">{copy.safety}</p>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm">
            <p className="mb-3 text-sm font-semibold text-zinc-900">{copy.quickLabel}</p>
            <SuggestedQuestions
              onSelectQuestion={handleSuggestedQuestion}
              onSpeakQuestion={canSpeakLanguage(language) ? (question) => void speakText(question, language) : undefined}
              questions={quickQuestions}
              speakLabel={copy.speakQuestionLabel}
            />
          </section>
        </aside>

        <section className="flex min-h-[640px] flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
          <div className="border-b border-zinc-200 bg-[#fbfaf7] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline-md text-xl font-semibold text-zinc-950">{copy.title}</h2>
                <p className="text-sm text-zinc-500">{settingsLoading ? copy.loadingSettings : `Answers in ${language}`}</p>
              </div>
              <div className="rounded-full bg-[#dcebe3] px-3 py-1 text-xs font-semibold text-[#24524a]">
                {copy.voiceModeLabel}
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto bg-[#f7f5f0] px-4 py-5 md:px-6">
            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                message={message.text}
                isBot={message.isBot}
                timestamp={message.timestamp}
                onSpeak={message.isBot && canSpeakLanguage(language) ? (answer) => void speakText(answer, language) : undefined}
                listenLabel={copy.listenLabel}
              />
            ))}

            {showThinkingIndicator && (
              <div className="flex max-w-[88%] gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#dcebe3] text-[#24524a]">
                  <Loader2 className="animate-spin" size={18} aria-hidden="true" />
                </div>
                <div className="rounded-lg rounded-tl-sm border border-zinc-200 bg-white px-4 py-3 shadow-sm">
                  <span className="text-sm text-zinc-500">{copy.thinkingLabel}</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="border-t border-zinc-200 bg-white p-4">
            {(settingsError || voiceError) && (
              <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{settingsError || voiceError}</span>
              </div>
            )}
            <p className="mb-2 text-center text-xs text-zinc-500">{activeVoiceLabel}</p>
            <p className="mb-3 rounded-lg bg-[#f3f7f5] px-3 py-2 text-center text-xs font-medium text-[#2f665c]">
              {getVoiceReadinessSummary()}
            </p>

            <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 shadow-sm focus-within:border-[#2f665c] focus-within:ring-2 focus-within:ring-[#2f665c]/10">
              <button
                type="button"
                onClick={handleVoiceSearch}
                disabled={isTyping}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition ${isListening
                    ? 'bg-red-100 text-red-700'
                    : 'bg-[#dcebe3] text-[#24524a] hover:bg-[#c9e1d7]'
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                title={isListening ? copy.listening : copy.voiceSearchLabel}
              >
                {isListening ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
              </button>

              <input
                ref={inputRef}
                className="min-w-0 flex-1 border-none bg-transparent px-1 text-base text-zinc-950 outline-none placeholder:text-zinc-400 focus:ring-0"
                placeholder={isListening ? copy.listening : copy.placeholder}
                type="text"
                value={inputValue}
                onChange={(e: { target: { value: any } }) => setInputValue(e.target.value)}
                onKeyDown={handleKeyPress}
              />

              <button
                type="button"
                onClick={() => handleSend()}
                disabled={isSendDisabled}
                className="flex h-10 min-w-16 shrink-0 items-center justify-center rounded-lg bg-[#24524a] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1d443d] disabled:cursor-not-allowed disabled:opacity-45"
                title={copy.sendLabel}
              >
                {copy.sendLabel}
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
