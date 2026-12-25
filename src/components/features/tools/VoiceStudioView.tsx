'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  AudioWaveform,
  Check,
  Copy,
  Download,
  Loader2,
  Mic,
  Play,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useAuth } from '@/components/features/auth/AuthContext';

const STUDIO_VOICES = [
  { id: 'en-IN-NeerjaNeural', label: 'Neerja — Indian English (Female)' },
  { id: 'en-IN-PrabhatNeural', label: 'Prabhat — Indian English (Male)' },
  { id: 'en-US-AriaNeural', label: 'Aria — US English (Female)' },
  { id: 'en-US-GuyNeural', label: 'Guy — US English (Male)' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia — UK English (Female)' },
] as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function VoiceStudioView() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<'stt' | 'tts'>('stt');

  // Speech-to-Text state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [includeSummary, setIncludeSummary] = useState(true);
  const [consent, setConsent] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [sttError, setSttError] = useState('');
  const [transcript, setTranscript] = useState('');
  const [summary, setSummary] = useState<string | null>(null);
  const [actionItems, setActionItems] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  // Text-to-Speech state
  const [ttsText, setTtsText] = useState('');
  const [systemVoices, setSystemVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedSystemVoice, setSelectedSystemVoice] = useState('');
  const [rate, setRate] = useState(1);
  const [speaking, setSpeaking] = useState(false);
  const [studioVoice, setStudioVoice] = useState<string>(STUDIO_VOICES[0].id);
  const [exportingMp3, setExportingMp3] = useState(false);
  const [ttsError, setTtsError] = useState('');

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [audioUrl]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setSystemVoices(list);
      if (!selectedSystemVoice && list.length > 0) {
        const preferred = list.find((v) => v.lang.startsWith('en-IN')) || list.find((v) => v.lang.startsWith('en')) || list[0];
        setSelectedSystemVoice(preferred.name);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [selectedSystemVoice]);

  const selectFile = (file: File | undefined) => {
    if (!file) return;
    setSttError('');
    if (file.size > 3_500_000) {
      setSttError('Please choose an audio clip up to 3.5 MB.');
      return;
    }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioFile(file);
    setAudioUrl(URL.createObjectURL(file));
    setTranscript('');
    setSummary(null);
    setActionItems([]);
  };

  const clearAudio = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioFile(null);
    setAudioUrl('');
    setTranscript('');
    setSummary(null);
    setActionItems([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const toggleRecording = async () => {
    setSttError('');
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setSttError('Microphone recording is not supported in this browser. Upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const file = new File([blob], 'mic-recording.webm', { type: blob.type });
        selectFile(file);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      setSttError('Microphone permission was denied. Please allow access or upload a file.');
    }
  };

  const handleTranscribe = async () => {
    setSttError('');
    if (!audioFile) {
      setSttError('Upload or record an audio clip first.');
      return;
    }
    if (!profile) {
      setSttError('Sign in to your Astras AI account to transcribe audio.');
      return;
    }
    if (!consent) {
      setSttError('Please confirm audio processing consent before continuing.');
      return;
    }
    setTranscribing(true);
    try {
      const form = new FormData();
      form.append('audio', audioFile);
      form.append('consent', 'true');
      form.append('includeSummary', includeSummary ? 'true' : 'false');
      const res = await fetch('/api/tools/voice-transcribe', { method: 'POST', body: form });
      const data = (await res.json().catch(() => null)) as {
        transcript?: string;
        summary?: string | null;
        actionItems?: string[];
        error?: string;
      } | null;
      if (!res.ok || !data?.transcript) {
        setSttError(data?.error || 'Could not transcribe that clip.');
        return;
      }
      setTranscript(data.transcript);
      setSummary(data.summary ?? null);
      setActionItems(Array.isArray(data.actionItems) ? data.actionItems : []);
    } catch {
      setSttError('Connection error while transcribing audio.');
    } finally {
      setTranscribing(false);
    }
  };

  const copyTranscript = async () => {
    if (!transcript) return;
    await navigator.clipboard.writeText(transcript);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const downloadTranscript = () => {
    if (!transcript) return;
    const blob = new Blob([transcript], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'astras-transcript.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleBrowserSpeak = () => {
    setTtsError('');
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTtsError('Instant browser speech playback is not supported here.');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    if (!ttsText.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(ttsText.trim());
    const chosen = systemVoices.find((v) => v.name === selectedSystemVoice);
    if (chosen) utterance.voice = chosen;
    utterance.rate = rate;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleExportMp3 = async () => {
    setTtsError('');
    if (!ttsText.trim()) {
      setTtsError('Enter a script to generate an MP3.');
      return;
    }
    if (!profile) {
      setTtsError('Sign in to export studio MP3 files. Instant browser playback works right away.');
      return;
    }
    setExportingMp3(true);
    try {
      const res = await fetch('/api/tools/voice-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: ttsText.trim(), voice: studioVoice }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setTtsError(data?.error || 'MP3 export failed. Try browser playback above.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'astras-voice.mp3';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setTtsError('Connection error during MP3 generation.');
    } finally {
      setExportingMp3(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Studio Mode Switcher */}
      <div className="inline-flex p-1.5 rounded-2xl border border-white/[0.1] bg-[#0B101C]">
        <button
          type="button"
          onClick={() => setTab('stt')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
            tab === 'stt'
              ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white shadow-[0_6px_20px_rgba(99,102,241,0.3)]'
              : 'text-[#94A3B8] hover:text-[#F5F7FB]'
          }`}
        >
          <Mic className="w-4 h-4" />
          Speech to Text
        </button>
        <button
          type="button"
          onClick={() => setTab('tts')}
          className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
            tab === 'tts'
              ? 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500 text-white shadow-[0_6px_20px_rgba(99,102,241,0.3)]'
              : 'text-[#94A3B8] hover:text-[#F5F7FB]'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          Text to Speech
        </button>
      </div>

      {tab === 'stt' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Audio Input */}
          <section className="lg:col-span-5 rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-300 mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Private Audio Workspace
              </span>
              <h2 className="text-xl font-bold text-[#F5F7FB]">Audio Input</h2>
              <p className="text-xs text-[#94A3B8] mt-1">
                Record directly from your microphone or upload a short clip for transcription and
                optional action items.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/mpeg,audio/mp3,audio/wav,audio/webm,audio/mp4,audio/m4a,audio/ogg,.mp3,.wav,.m4a,.webm,.ogg"
              className="sr-only"
              onChange={(e) => selectFile(e.target.files?.[0])}
            />

            {audioFile && audioUrl ? (
              <div className="rounded-2xl border border-white/[0.12] bg-[#05070E] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F5F7FB] truncate">{audioFile.name}</p>
                    <p className="text-[11px] font-mono text-[#94A3B8]">
                      {formatBytes(audioFile.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove audio"
                    onClick={clearAudio}
                    className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <audio controls src={audioUrl} className="w-full h-9" />
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  selectFile(e.dataTransfer.files?.[0]);
                }}
                className={`rounded-2xl border border-dashed p-7 text-center cursor-pointer transition-all ${
                  isDragging
                    ? 'border-cyan-400 bg-cyan-500/10'
                    : 'border-white/[0.16] bg-[#05070E] hover:border-cyan-400/50'
                }`}
              >
                <div className="w-11 h-11 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-5 h-5 text-cyan-300" />
                </div>
                <p className="text-sm font-semibold text-[#F5F7FB]">Drop audio or click to browse</p>
                <p className="text-xs text-[#94A3B8] mt-1">MP3, WAV, M4A, WebM, or OGG (up to 3.5 MB)</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void toggleRecording()}
              className={`w-full px-4 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                isRecording
                  ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                  : 'border-white/[0.12] bg-[#05070E] text-[#E2E8F0] hover:border-cyan-400/45'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop Recording · {formatSeconds(recordSeconds)}
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-rose-400" />
                  Record from Microphone
                </>
              )}
            </button>

            <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={includeSummary}
                onChange={(e) => setIncludeSummary(e.target.checked)}
                className="rounded border-white/20 bg-[#05070E] text-blue-500"
              />
              <span>Include executive summary &amp; action items</span>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-white/[0.08] bg-[#05070E] text-[11px] text-[#CBD5E1] cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 rounded border-white/20 bg-[#0B101C] text-blue-500"
              />
              <span>
                I agree to send this audio clip to Groq (and Google Gemini if summarizing). Standard
                provider terms apply — avoid sensitive personal recordings.
              </span>
            </label>

            {sttError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{sttError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={transcribing || !audioFile}
              onClick={() => void handleTranscribe()}
              className="aurora-btn w-full px-5 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
            >
              {transcribing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <AudioWaveform className="w-4 h-4" />
              )}
              {transcribing ? 'Transcribing…' : 'Transcribe Audio'}
            </button>
          </section>

          {/* Right: Transcript & Summary */}
          <section className="lg:col-span-7 rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-7 space-y-5 min-h-[460px] flex flex-col">
            {!transcript ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 space-y-3">
                <div className="w-14 h-14 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 flex items-center justify-center">
                  <AudioWaveform className="w-7 h-7 text-indigo-300" />
                </div>
                <h3 className="text-lg font-bold text-[#F5F7FB]">Transcript &amp; Notes</h3>
                <p className="text-xs text-[#94A3B8] max-w-sm leading-relaxed">
                  Your verbatim transcript, key takeaways, and action items will appear here once
                  processed. Audio files are never saved to our database.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <h3 className="text-lg font-bold text-[#F5F7FB]">Transcript</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void copyTranscript()}
                      className="px-3 py-1.5 rounded-xl border border-white/[0.12] bg-[#05070E] text-xs font-medium text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={downloadTranscript}
                      className="px-3 py-1.5 rounded-xl border border-white/[0.12] bg-[#05070E] text-xs font-medium text-[#CBD5E1] hover:text-white inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-cyan-300" />
                      .TXT
                    </button>
                  </div>
                </div>

                {summary && (
                  <div className="p-4 rounded-2xl border border-indigo-400/25 bg-indigo-500/10 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-indigo-300">
                      Executive Summary
                    </p>
                    <p className="text-sm text-[#E2E8F0] leading-relaxed">{summary}</p>
                    {actionItems.length > 0 && (
                      <ul className="list-disc pl-5 text-xs text-[#CBD5E1] space-y-1 pt-1">
                        {actionItems.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="p-4 rounded-2xl border border-white/[0.08] bg-[#05070E] text-sm text-[#CBD5E1] whitespace-pre-wrap leading-relaxed flex-1 max-h-[360px] overflow-y-auto">
                  {transcript}
                </div>

                <Link
                  href="/tools/doc-studio"
                  className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 self-end"
                >
                  Format into PDF or Word in Document Studio <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </section>
        </div>
      ) : (
        <section className="rounded-[26px] border border-white/[0.1] bg-[#0B101C] p-6 sm:p-8 space-y-6 shadow-[0_24px_80px_rgba(0,0,0,0.45)] max-w-4xl">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold text-[#F5F7FB]">Natural Text to Speech</h2>
              <p className="text-sm text-[#94A3B8] mt-1">
                Preview scripts instantly in your browser or export downloadable neural voice MP3s.
              </p>
            </div>
            <span className="text-xs font-mono text-[#94A3B8]">{ttsText.length} / 1,500</span>
          </div>

          <textarea
            rows={6}
            maxLength={1500}
            placeholder="Type or paste your narration script here..."
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            className="w-full px-4 py-3.5 rounded-2xl bg-[#05070E] border border-white/[0.12] text-sm text-[#F5F7FB] placeholder-[#94A3B8]/60 focus:outline-none focus:border-[#3B82F6] leading-relaxed"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Browser Instant Playback */}
            <div className="p-4 rounded-2xl border border-white/[0.08] bg-[#05070E] space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-cyan-300">
                Instant Browser Preview
              </p>
              <select
                value={selectedSystemVoice}
                onChange={(e) => setSelectedSystemVoice(e.target.value)}
                aria-label="Browser voice"
                className="w-full px-3 py-2 rounded-xl bg-[#0B101C] border border-white/[0.12] text-xs text-[#F5F7FB]"
              >
                {systemVoices.length === 0 ? (
                  <option value="">Default System Voice</option>
                ) : (
                  systemVoices.map((v) => (
                    <option key={`${v.name}-${v.lang}`} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))
                )}
              </select>
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <label htmlFor="tts-rate">Speed</label>
                <span className="font-mono text-[#E2E8F0]">{rate.toFixed(2)}×</span>
              </div>
              <input
                id="tts-rate"
                type="range"
                min={0.75}
                max={1.5}
                step={0.05}
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
              <button
                type="button"
                disabled={!ttsText.trim()}
                onClick={handleBrowserSpeak}
                className="aurora-btn w-full px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
              >
                {speaking ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                {speaking ? 'Stop Playback' : 'Play Preview'}
              </button>
            </div>

            {/* Studio Neural MP3 Export */}
            <div className="p-4 rounded-2xl border border-white/[0.08] bg-[#05070E] space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-indigo-300">
                  Studio MP3 Export
                </p>
                <select
                  value={studioVoice}
                  onChange={(e) => setStudioVoice(e.target.value)}
                  aria-label="Studio MP3 voice"
                  className="w-full px-3 py-2 rounded-xl bg-[#0B101C] border border-white/[0.12] text-xs text-[#F5F7FB]"
                >
                  {STUDIO_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                  Synthesizes a crisp, downloadable MP3 file using neural voices (up to 1,500
                  characters per clip).
                </p>
              </div>
              <button
                type="button"
                disabled={exportingMp3 || !ttsText.trim()}
                onClick={() => void handleExportMp3()}
                className="w-full px-4 py-2.5 rounded-xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-100 hover:bg-indigo-500/25 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
              >
                {exportingMp3 ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {exportingMp3 ? 'Generating MP3…' : 'Download MP3'}
              </button>
            </div>
          </div>

          {ttsError && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{ttsError}</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
