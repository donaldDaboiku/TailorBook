import { useEffect, useRef, useState } from 'react'

const MAX_SECONDS = 120
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function micError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''

  if (name === 'NotAllowedError') {
    return 'The microphone is blocked. Allow it for this site in your browser settings, then try again.'
  }
  if (name === 'NotFoundError') {
    return 'No microphone was found on this device.'
  }
  if (name === 'NotReadableError') {
    return 'Another app is using the microphone. Close it and try again.'
  }

  return 'Could not start recording on this device. Use Type instead.'
}

export default function VoiceRecorder({
  audio,
  onAudio,
}: {
  audio: File | null
  onAudio: (audio: File | null) => void
}) {
  const recorder = useRef<MediaRecorder | null>(null)
  const alive = useRef(true)
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'paused'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    alive.current = true

    return () => {
      alive.current = false
      recorder.current?.stream.getTracks().forEach((track) => track.stop())
    }
  }, [])

  useEffect(() => {
    if (!audio) {
      setUrl(null)
      return
    }

    const next = URL.createObjectURL(audio)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [audio])

  useEffect(() => {
    if (state !== 'recording') {
      return
    }

    const timer = window.setInterval(() => setSeconds((now) => now + 1), 1000)
    return () => window.clearInterval(timer)
  }, [state])

  useEffect(() => {
    if (seconds >= MAX_SECONDS && recorder.current?.state === 'recording') {
      recorder.current.stop()
    }
  }, [seconds])

  async function start() {
    setError('')

    if (!navigator.mediaDevices?.getUserMedia || !('MediaRecorder' in window)) {
      setError('This browser cannot record. Use Type instead.')
      return
    }

    setState('starting')

    let stream: MediaStream | null = null

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const microphone = stream

      // The page may have been left while the permission box was open.
      if (!alive.current) {
        microphone.getTracks().forEach((track) => track.stop())
        return
      }

      const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type))
      const next = new MediaRecorder(microphone, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 32000,
      })
      const chunks: Blob[] = []

      next.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data)
        }
      }
      next.onstop = () => {
        microphone.getTracks().forEach((track) => track.stop())
        if (!alive.current) {
          return
        }
        setState('idle')
        if (chunks.length === 0) {
          setError('Nothing was recorded. Try again.')
          return
        }
        const type = next.mimeType || 'audio/webm'
        const extension = type.includes('mp4') ? 'mp4' : 'webm'
        onAudio(new File(chunks, `voice.${extension}`, { type }))
      }

      recorder.current = next
      setSeconds(0)
      next.start()
      setState('recording')
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop())
      setState('idle')
      setError(micError(err))
    }
  }

  const active = state === 'recording' || state === 'paused'

  return (
    <div className="form">
      <p className="status" role="status">
        {active
          ? `${state === 'paused' ? 'Paused' : 'Recording'} ${clock(seconds)} of ${clock(MAX_SECONDS)}`
          : 'Say the client, the style, each measurement with its number, the price and the date. Up to 2 minutes.'}
      </p>

      {active && (
        <>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (state === 'paused') {
                recorder.current?.resume()
                setState('recording')
              } else {
                recorder.current?.pause()
                setState('paused')
              }
            }}
          >
            {state === 'paused' ? 'Continue' : 'Pause'}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => recorder.current?.stop()}
          >
            Stop
          </button>
        </>
      )}

      {!active && url && (
        <>
          <audio controls src={url} aria-label="Your recording" />
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (window.confirm('Delete this recording?')) {
                onAudio(null)
              }
            }}
          >
            Delete and record again
          </button>
        </>
      )}

      {!active && !url && (
        <button
          type="button"
          className="secondary"
          disabled={state === 'starting'}
          onClick={() => void start()}
        >
          {state === 'starting' ? 'Opening microphone…' : 'Start recording'}
        </button>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
