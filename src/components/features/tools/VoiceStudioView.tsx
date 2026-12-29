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
import { AuthStatusNotice } from '@/components/ui/WorkspaceSurface';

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
  const { profile, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<'stt' | 'tts'>('stt');

  // Speech-to-Text state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingRequest = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [requestingMicrophone, setRequestingMicrophone] = useState(false);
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
    };
  }, [audioUrl]);

  useEffect(() => {
    return () => {
      recordingRequest.current?.abort();
      if (timerRef.current) window.clearInterval(timerRef.current);
      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (recorder) {
        recorder.onstop = null;
        recorder.onerror = null;
        recorder.stream.getTracks().forEach((track) => track.stop());
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setSystemVoices(list);
      if (!selectedSystemVoice && list.length > 0) {
        const preferred =
          list.find((v) => v.lang.startsWith('en-IN')) ||
          list.find((v) => v.lang.startsWith('en')) ||
          list[0];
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
    const activeRecorder = mediaRecorderRef.current;
    if (activeRecorder) {
      if (activeRecorder.state !== 'inactive') activeRecorder.stop();
      return;
    }
    if (recordingRequest.current) return;
    setSttError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setSttError(
        'Microphone recording is not supported in this browser. Upload an audio file instead.'
      );
      return;
    }

    const permission = new AbortController();
    recordingRequest.current = permission;
    setRequestingMicrophone(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (permission.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const finish = () => {
        if (mediaRecorderRef.current !== recorder) return false;
        mediaRecorderRef.current = null;
        recorder.stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
        setIsRecording(false);
        return true;
      };

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        if (!finish()) return;
        const mimeType = recorder.mimeType || 'audio/webm';
        const suffix = mimeType.startsWith('audio/mp4')
          ? 'm4a'
          : mimeType.startsWith('audio/ogg')
            ? 'ogg'
            : 'webm';
        selectFile(new File(chunks, `mic-recording.${suffix}`, { type: mimeType }));
      };
      recorder.onerror = () => {
        if (finish())
          setSttError('Recording stopped unexpectedly. Try again or upload an audio file.');
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (!permission.signal.aborted) {
        setSttError('Could not record from the microphone. Check access or upload an audio file.');
      }
    } finally {
      recordingRequest.current = null;
      if (!permission.signal.aborted) setRequestingMicrophone(false);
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

  const buildTranscriptExport = (): string => {
    const sections: string[] = [];
    if (summary?.trim()) {
      sections.push(`EXECUTIVE SUMMARY\n${summary.trim()}`);
    }
    if (actionItems.length > 0) {
      sections.push(`ACTION ITEMS\n${actionItems.map((item) => `- ${item}`).join('\n')}`);
    }
    if (transcript.trim()) {
      sections.push(`TRANSCRIPT\n${transcript.trim()}`);
    }
    return sections.join('\n\n');
  };

  const copyTranscript = async () => {
    if (!transcript) return;
    setSttError('');
    try {
      await navigator.clipboard.writeText(buildTranscriptExport());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setSttError('Could not copy transcript to clipboard. Please copy it manually.');
    }
  };

  const downloadTranscript = () => {
    if (!transcript) return;
    const blob = new Blob([buildTranscriptExport()], { type: 'text/plain;charset=utf-8' });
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
      <AuthStatusNotice
        loading={authLoading}
        signedIn={Boolean(profile)}
        nextHref="/tools/voice-studio"
        description="Sign in to transcribe audio or generate neural narration."
      />
      {/* Studio Mode Switcher */}
      <div className="inline-flex p-1 rounded-xl border border-[#07212B]/10 bg-white">
        <button
          type="button"
          onClick={() => setTab('stt')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-all ${
            tab === 'stt'
              ? 'bg-[#07212B] text-white shadow-sm'
              : 'text-[#385763] hover:text-[#07212B]'
          }`}
        >
          <Mic className="w-4 h-4" />
          Speech to Text
        </button>
        <button
          type="button"
          onClick={() => setTab('tts')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-all ${
            tab === 'tts'
              ? 'bg-[#07212B] text-white shadow-sm'
              : 'text-[#385763] hover:text-[#07212B]'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          Text to Speech
        </button>
      </div>

      {tab === 'stt' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Audio Input */}
          <section className="lg:col-span-5 rounded-xl border border-[#07212B]/10 bg-white p-5 space-y-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-cyan-700 mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Private Audio Workspace
              </span>
              <h2 className="text-xl font-bold text-[#0F172A]">Audio Input</h2>
              <p className="text-xs text-[#475569] mt-1">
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
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F172A] truncate">
                      {audioFile.name}
                    </p>
                    <p className="text-[11px] font-mono text-[#475569]">
                      {formatBytes(audioFile.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove audio"
                    onClick={clearAudio}
                    className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-50"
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
                    ? 'border-cyan-400 bg-cyan-50'
                    : 'border-slate-200 bg-slate-50 hover:border-cyan-400/50'
                }`}
              >
                <div className="w-11 h-11 rounded-2xl border border-cyan-200 bg-cyan-50 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-5 h-5 text-cyan-700" />
                </div>
                <p className="text-sm font-semibold text-[#0F172A]">
                  Drop audio or click to browse
                </p>
                <p className="text-xs text-[#475569] mt-1">
                  MP3, WAV, M4A, WebM, or OGG (up to 3.5 MB)
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void toggleRecording()}
              disabled={requestingMicrophone}
              className={`w-full px-4 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                isRecording
                  ? 'border-rose-400/50 bg-rose-50 text-rose-800'
                  : 'border-slate-200 bg-slate-50 text-[#1E293B] hover:border-cyan-400/45'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop Recording · {formatSeconds(recordSeconds)}
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-rose-600" />
                  Record from Microphone
                </>
              )}
            </button>

            <label className="flex items-center gap-2.5 text-xs text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={includeSummary}
                onChange={(e) => setIncludeSummary(e.target.checked)}
                className="rounded border-slate-300 bg-slate-50 text-blue-500"
              />
              <span>Include executive summary &amp; action items</span>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 text-[11px] text-[#334155] cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 bg-white text-blue-500"
              />
              <span>
                I agree to secure cloud AI processing to transcribe and summarize this audio clip.
                Avoid sensitive personal recordings.
              </span>
            </label>

            {sttError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{sttError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={transcribing || !audioFile}
              onClick={() => void handleTranscribe()}
              className="w-full px-5 py-2.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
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
          <section className="lg:col-span-7 rounded-xl border border-[#07212B]/10 bg-white p-5 sm:p-6 space-y-4 min-h-[440px] flex flex-col">
            {!transcript ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 space-y-3">
                <div className="w-14 h-14 rounded-2xl border border-sky-200 bg-sky-50 flex items-center justify-center">
                  <AudioWaveform className="w-7 h-7 text-sky-700" />
                </div>
                <h3 className="text-lg font-bold text-[#0F172A]">Transcript &amp; Notes</h3>
                <p className="text-xs text-[#475569] max-w-sm leading-relaxed">
                  Your verbatim transcript, key takeaways, and action items will appear here once
                  processed. Audio files are never saved to our database.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <h3 className="text-lg font-bold text-[#0F172A]">Transcript</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void copyTranscript()}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#334155] hover:text-[#0F172A] inline-flex items-center gap-1.5"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={downloadTranscript}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-[#334155] hover:text-[#0F172A] inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-cyan-700" />
                      .TXT
                    </button>
                  </div>
                </div>

                {summary && (
                  <div className="p-4 rounded-2xl porcelain-sky space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-sky-700">
                      Executive Summary
                    </p>
                    <p className="text-sm text-[#1E293B] leading-relaxed">{summary}</p>
                    {actionItems.length > 0 && (
                      <ul className="list-disc pl-5 text-xs text-[#334155] space-y-1 pt-1">
                        {actionItems.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm text-[#334155] whitespace-pre-wrap leading-relaxed flex-1 max-h-[360px] overflow-y-auto">
                  {transcript}
                </div>

                <Link
                  href="/tools/doc-studio"
                  className="text-xs font-semibold text-cyan-700 hover:text-cyan-800 inline-flex items-center gap-1 self-end"
                >
                  Format into PDF or Word in Document Studio <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </section>
        </div>
      ) : (
        <section className="rounded-xl border border-[#07212B]/10 bg-white p-5 sm:p-6 space-y-5 max-w-4xl">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-2xl font-bold text-[#0F172A]">Natural Text to Speech</h2>
              <p className="text-sm text-[#475569] mt-1">
                Preview scripts instantly in your browser or export downloadable neural voice MP3s.
              </p>
            </div>
            <span className="text-xs font-mono text-[#475569]">{ttsText.length} / 1,500</span>
          </div>

          <textarea
            rows={6}
            maxLength={1500}
            placeholder="Type or paste your narration script here..."
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            className="w-full px-4 py-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-[#0F172A] placeholder-slate-500/60 focus:outline-none focus:border-[#3B82F6] leading-relaxed"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Browser Instant Playback */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-cyan-700">
                Instant Browser Preview
              </p>
              <select
                value={selectedSystemVoice}
                onChange={(e) => setSelectedSystemVoice(e.target.value)}
                aria-label="Browser voice"
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0F172A]"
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
              <div className="flex items-center justify-between text-xs text-[#475569]">
                <label htmlFor="tts-rate">Speed</label>
                <span className="font-mono text-[#1E293B]">{rate.toFixed(2)}×</span>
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
                className="w-full px-4 py-2.5 rounded-lg bg-[#07212B] hover:bg-[#0A3140] text-white text-xs font-medium inline-flex items-center justify-center gap-2 disabled:opacity-40 transition-colors"
              >
                {speaking ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                {speaking ? 'Stop Playback' : 'Play Preview'}
              </button>
            </div>

            {/* Studio Neural MP3 Export */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-sky-700">
                  Studio MP3 Export
                </p>
                <select
                  value={studioVoice}
                  onChange={(e) => setStudioVoice(e.target.value)}
                  aria-label="Studio MP3 voice"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-[#0F172A]"
                >
                  {STUDIO_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#475569] leading-relaxed">
                  Synthesizes a crisp, downloadable MP3 file using neural voices (up to 1,500
                  characters per clip).
                </p>
              </div>
              <button
                type="button"
                disabled={exportingMp3 || !ttsText.trim()}
                onClick={() => void handleExportMp3()}
                className="w-full px-4 py-2.5 rounded-xl border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45"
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
              className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs flex items-start gap-2"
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
