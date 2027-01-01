import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import classnames from "classnames";
import { ArrowUp, Image as ImageIcon, Loader2, Mic, Paperclip } from "lucide-react";
import { createSelector } from "reselect";

import { useProfile, useRedux } from "../../../../hooks";
import { TypingTarget, useTypingSender } from "../../../../hooks/useTypingSender";

// components
import InputSection from "./InputSection";

import PickedFiles from "./PickedFiles";
import VoiceRecorderBar from "./VoiceRecorderBar";
import Reply from "./Reply";

// interface
import { MessagesTypes } from "../../../../data/messages";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "";

/** Bars in the moving waveform while recording, and in the preview afterwards. */
const LIVE_BARS = 48;
const PREVIEW_BARS = 48;

/** Shrinks the loudness samples to `count` bars, keeping each group's peak. */
const summariseLevels = (levels: number[], count: number) => {
  if (levels.length === 0) return Array.from({ length: count }, () => 0.1);
  if (levels.length <= count) return levels;
  const size = levels.length / count;
  return Array.from({ length: count }, (_, i) =>
    Math.max(...levels.slice(Math.floor(i * size), Math.max(Math.floor((i + 1) * size), Math.floor(i * size) + 1))),
  );
};

interface GithubRepoSuggestion {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
}

interface MentionableMember {
  id: string | number;
  name: string;
  image?: string;
}

interface IndexProps {
  onSend: (data: any) => Promise<void> | void;
  replyData: null | MessagesTypes | undefined;
  onSetReplyData: (reply: null | MessagesTypes | undefined) => void;
  chatUserDetails: any;
  disabled?: boolean;
  disabledReason?: string;
  /** Who sees "typing…" while you type here. */
  typingTarget?: TypingTarget;
}
const Index = ({
  onSend,
  replyData,
  onSetReplyData,
  chatUserDetails,
  disabled: transportDisabled,
  disabledReason,
  typingTarget = null,
}: IndexProps) => {
  const typingSender = useTypingSender(typingTarget);
  const { useAppSelector } = useRedux();
  const { userProfile } = useProfile();
  const friendData = createSelector(
    (state: any) => state.Chats,
    chats => ({ directMessages: chats.directMessages, favourites: chats.favourites }),
  );
  const { directMessages, favourites } = useAppSelector(friendData);

  const [isSending, setIsSending] = useState<boolean>(false);

  /*
  input text
  */
  const [text, setText] = useState<null | string>("");
  const onChangeText = (value: string) => {
    setText(value);
    typingSender.onText(value);
  };

  /*
  images
  */
  const [images, setImages] = useState<File[]>([]);

  /*
  files
  */
  const [files, setFiles] = useState<File[]>([]);
  /** Adds to what is already picked. */
  const pickFiles = (setPicked: React.Dispatch<React.SetStateAction<File[]>>) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length) setPicked(current => [...current, ...picked]);
    e.target.value = "";
  };
  const [voiceMessage, setVoiceMessage] = useState<{
    blob: Blob;
    duration: number;
    url: string;
    /** Loudness bars for the preview waveform. */
    levels: number[];
  } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveLevels, setLiveLevels] = useState<number[]>([]);
  const [sendWhenReady, setSendWhenReady] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const recordingChunksRef = useRef<BlobPart[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const recordingLevelsRef = useRef<number[]>([]);
  // Set before stopping the recorder when the recording should be thrown away.
  const discardRecordingRef = useRef(false);
  // Set when Send is pressed mid-recording: the message goes as soon as the file is ready.
  const sendAfterStopRef = useRef(false);
  const [githubRepos, setGithubRepos] = useState<GithubRepoSuggestion[]>([]);

  useEffect(() => {
    if (!BACKEND_URL) return;
    fetch(`${BACKEND_URL}/api/github/repos.php`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const repos = Array.isArray(data?.repos) ? data.repos : [];
        setGithubRepos(repos);
      })
      .catch(() => setGithubRepos([]));
  }, []);

  const hasSomethingToSend = !!(text?.trim() || images.length || files.length || voiceMessage);

  // Submit Message
  const stopRecordingTimer = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const closeAudioContext = () => {
    audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      alert("Voice recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Safari records mp4 audio, not webm.
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find(type =>
        MediaRecorder.isTypeSupported?.(type),
      );
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordingChunksRef.current = [];
      recordingLevelsRef.current = [];
      discardRecordingRef.current = false;
      sendAfterStopRef.current = false;
      recordingStartedAtRef.current = Date.now();
      setRecordingSeconds(0);
      setLiveLevels([]);
      recorderRef.current = recorder;

      // Measures how loud the microphone is, for the moving waveform.
      let analyser: AnalyserNode | null = null;
      const AudioContextClass =
        window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        try {
          const context: AudioContext = new AudioContextClass();
          analyser = context.createAnalyser();
          analyser.fftSize = 512;
          context.createMediaStreamSource(stream).connect(analyser);
          audioContextRef.current = context;
        } catch {
          analyser = null;
        }
      }
      const samples = analyser ? new Uint8Array(analyser.fftSize) : null;

      recorder.ondataavailable = event => {
        if (event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        stopRecordingTimer();
        closeAudioContext();
        stream.getTracks().forEach(track => track.stop());
        setIsRecording(false);
        setLiveLevels([]);
        if (discardRecordingRef.current) {
          recordingChunksRef.current = [];
          return;
        }
        const duration = Math.max(
          1,
          Math.round((Date.now() - recordingStartedAtRef.current) / 1000),
        );
        const blob = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || mimeType || "audio/webm",
        });
        setVoiceMessage({
          blob,
          duration,
          url: URL.createObjectURL(blob),
          levels: summariseLevels(recordingLevelsRef.current, PREVIEW_BARS),
        });
        if (sendAfterStopRef.current) {
          sendAfterStopRef.current = false;
          setSendWhenReady(true);
        }
      };

      recorder.start();
      setIsRecording(true);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - recordingStartedAtRef.current) / 1000));
        let level = 0.15;
        if (analyser && samples) {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (let i = 0; i < samples.length; i += 1) {
            const value = (samples[i] - 128) / 128;
            sum += value * value;
          }
          level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
        }
        recordingLevelsRef.current.push(level);
        setLiveLevels(recordingLevelsRef.current.slice(-LIVE_BARS));
      }, 100);
    } catch (e: any) {
      closeAudioContext();
      setIsRecording(false);
      alert(
        e?.name === "NotAllowedError"
          ? "Allow microphone access in your browser to record a voice message."
          : e?.message || "Could not start voice recording.",
      );
    }
  };

  const onDiscardVoice = () => {
    if (isRecording) {
      discardRecordingRef.current = true;
      stopRecording();
      return;
    }
    if (voiceMessage?.url) URL.revokeObjectURL(voiceMessage.url);
    setVoiceMessage(null);
  };

  const onSendVoice = () => {
    if (isRecording) {
      sendAfterStopRef.current = true;
      stopRecording();
      return;
    }
    onSubmit();
  };

  useEffect(() => {
    return () => {
      stopRecordingTimer();
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        discardRecordingRef.current = true;
        recorderRef.current.stop();
      }
      closeAudioContext();
      if (voiceMessage?.url) URL.revokeObjectURL(voiceMessage.url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async () => {
    if (!hasSomethingToSend || transportDisabled || isSending) return;
    let data: any = {};
    if (text) {
      data["text"] = text;
    }
    if (images.length) {
      data["images"] = images;
    }

    if (files.length) {
      data["files"] = files;
    }

    if (voiceMessage) {
      data["voice"] = voiceMessage;
    }

    setIsSending(true);
    try {
      await onSend(data);
    } catch {
      // onSend has already reported the error. Keep the text so it can be retried.
      return;
    } finally {
      setIsSending(false);
    }
    // Emptied here, as the bubble lifts out of the box.
    typingSender.stop();
    setText("");
    setCaret(0);
    setImages([]);
    setFiles([]);
    if (voiceMessage?.url) URL.revokeObjectURL(voiceMessage.url);
    setVoiceMessage(null);
  };

  // Send was pressed while recording: send once the recording has been turned into a file.
  useEffect(() => {
    if (!sendWhenReady || !voiceMessage) return;
    setSendWhenReady(false);
    onSubmit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendWhenReady, voiceMessage]);

  const showVoiceBar = isRecording || !!voiceMessage;

  /*
  mentioning a group member
  */
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Starting a reply (swipe or menu) puts the cursor in the message box, as in WhatsApp.
  useEffect(() => {
    if (replyData) inputRef.current?.focus();
  }, [replyData]);

  // Publishes the box's real height so the message list ends exactly where it begins
  // (it grows while recording or with attachments, and differs on phones).
  const sectionRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--chat-input-h", `${el.offsetHeight}px`);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--chat-input-h");
    };
  }, []);
  const [caret, setCaret] = useState(0);
  const [activeMember, setActiveMember] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);

  const typedBeforeCaret = (text || "").slice(0, caret);
  const memberMatch = chatUserDetails?.isChannel
    ? typedBeforeCaret.match(/(^|\s)@([^@\n]{0,30})$/)
    : null;
  const mentionStart = memberMatch
    ? (memberMatch.index ?? 0) + memberMatch[1].length
    : null;
  const memberQuery = memberMatch ? memberMatch[2].toLowerCase() : "";
  const mentionableMembers = useMemo<MentionableMember[]>(() => {
    const photos = new Map<string, string>();
    [...(directMessages || []), ...(favourites || [])].forEach((friend: any) => {
      if (friend?.profileImage) photos.set(String(friend.id), friend.profileImage);
    });
    const myId = String(userProfile?.id ?? userProfile?.uid ?? "");
    return (chatUserDetails?.members || [])
      .filter((member: any) => String(member.id) !== myId)
      .map((member: any) => ({
        id: member.id,
        name: `${member.firstName || ""} ${member.lastName || ""}`.trim(),
        image: photos.get(String(member.id)),
      }))
      .filter((member: MentionableMember) => member.name);
  }, [chatUserDetails?.members, directMessages, favourites, userProfile?.id, userProfile?.uid]);
  const memberSuggestions =
    memberMatch && mentionStart !== dismissedAt
      ? mentionableMembers.filter(member => {
          const name = member.name.toLowerCase();
          return name.startsWith(memberQuery) || name.includes(` ${memberQuery}`);
        })
      : [];
  const showMemberMenu = memberSuggestions.length > 0;

  useEffect(() => {
    setActiveMember(0);
  }, [memberQuery, mentionStart]);

  useEffect(() => {
    if (mentionStart === null) setDismissedAt(null);
  }, [mentionStart]);

  // Puts the cursor straight after an inserted name as soon as the text is in the box. Waiting
  // any longer lets a quick second Enter act on the old cursor position.
  const pendingCaretRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const next = pendingCaretRef.current;
    if (next === null) return;
    pendingCaretRef.current = null;
    inputRef.current?.focus();
    inputRef.current?.setSelectionRange(next, next);
    setCaret(next);
  }, [text]);

  const onInsertMember = (member: MentionableMember) => {
    if (mentionStart === null) return;
    const current = text || "";
    const inserted = `@${member.name} `;
    const nextCaret = mentionStart + inserted.length;
    setText(current.slice(0, mentionStart) + inserted + current.slice(caret));
    pendingCaretRef.current = nextCaret;
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showMemberMenu) return;
    const count = memberSuggestions.length;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveMember(index => (index + 1) % count);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveMember(index => (index - 1 + count) % count);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      onInsertMember(memberSuggestions[Math.min(activeMember, count - 1)]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDismissedAt(mentionStart);
    }
  };

  const mentionMatch = (text || "").match(/(?:^|\s)@([a-zA-Z0-9_.-/]*)$/);
  const mentionQuery = mentionMatch ? mentionMatch[1].toLowerCase() : null;
  const showRepoMentions = !showMemberMenu && mentionQuery !== null && githubRepos.length > 0;
  const filteredRepos = showRepoMentions
    ? githubRepos
        .filter((repo) => {
          if (!mentionQuery) return true;
          return (
            repo.full_name.toLowerCase().includes(mentionQuery) ||
            repo.name.toLowerCase().includes(mentionQuery)
          );
        })
        .slice(0, 8)
    : [];

  const onInsertRepoMention = (repo: GithubRepoSuggestion) => {
    const current = text || "";
    const updated = current.replace(
      /(^|\s)@([a-zA-Z0-9_.-/]*)$/,
      `$1@${repo.full_name} `
    );
    setText(updated);
  };

  const chatName = chatUserDetails?.isChannel
    ? `#${chatUserDetails.name}`
    : chatUserDetails?.firstName || "";

  return (
    <div className="chat-input-section om-composer-wrap" ref={sectionRef}>
      {disabledReason ? (
        <p className="om-composer__error" role="alert">
          {disabledReason}
        </p>
      ) : null}
      <form
        id="chatinput-form"
        onSubmit={e => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {showVoiceBar ? (
          <VoiceRecorderBar
            mode={isRecording ? "recording" : "preview"}
            seconds={isRecording ? recordingSeconds : voiceMessage?.duration || 0}
            levels={isRecording ? liveLevels : voiceMessage?.levels || []}
            previewUrl={voiceMessage?.url}
            sending={isSending || sendWhenReady}
            sendDisabled={!!transportDisabled}
            onCancel={onDiscardVoice}
            onStop={stopRecording}
            onSend={onSendVoice}
          />
        ) : null}
        <div className={classnames("om-composer", { "d-none": showVoiceBar })}>
          <Reply reply={replyData} onSetReplyData={onSetReplyData} chatUserDetails={chatUserDetails} />
          <PickedFiles
            images={images}
            files={files}
            isSending={isSending}
            onRemoveImage={index => setImages(current => current.filter((_, i) => i !== index))}
            onRemoveFile={index => setFiles(current => current.filter((_, i) => i !== index))}
          />
          <InputSection
            value={text}
            onChange={onChangeText}
            disabled={!!transportDisabled}
            placeholder={chatName ? `Message ${chatName}` : "Write a message"}
            inputRef={inputRef}
            onKeyDown={onInputKeyDown}
            onCaretChange={setCaret}
            onSubmit={onSubmit}
          />
          {showMemberMenu && (
            <ul className="member-mention-menu" role="listbox" aria-label="Mention a member">
              <li className="member-mention-menu__title" role="presentation">
                Members
              </li>
              {memberSuggestions.map((member, index) => (
                <li key={member.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeMember}
                    className={classnames("member-mention-menu__item", {
                      "is-active": index === activeMember,
                    })}
                    // Keeps the cursor in the message box.
                    onMouseDown={event => event.preventDefault()}
                    onMouseEnter={() => setActiveMember(index)}
                    onClick={() => onInsertMember(member)}
                  >
                    {member.image ? (
                      <img src={member.image} alt="" />
                    ) : (
                      <span className="member-mention-menu__initials">
                        {member.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    {member.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {showRepoMentions && filteredRepos.length > 0 ? (
            <div className="repo-mention-menu">
              {filteredRepos.map((repo) => (
                <button
                  key={repo.id}
                  type="button"
                  className="repo-mention-item"
                  onClick={() => onInsertRepoMention(repo)}
                >
                  <span className="repo-mention-name">@{repo.full_name}</span>
                  <span className="repo-mention-meta">{repo.name}</span>
                </button>
              ))}
            </div>
          ) : null}
          <div className="om-composer__bar">
            <label className="om-composer__tool" title="Attach a file">
              <input
                type="file"
                className="visually-hidden"
                multiple
                onChange={pickFiles(setFiles)}
                disabled={!!transportDisabled}
                aria-label="Attach a file"
              />
              <Paperclip size={16} aria-hidden />
            </label>
            <label className="om-composer__tool" title="Add a photo">
              <input
                type="file"
                className="visually-hidden"
                multiple
                accept="image/png, image/jpeg, image/gif, image/webp"
                onChange={pickFiles(setImages)}
                disabled={!!transportDisabled}
                aria-label="Add a photo"
              />
              <ImageIcon size={16} aria-hidden />
            </label>
            <button
              type="button"
              className="om-composer__tool"
              onClick={startRecording}
              disabled={!!transportDisabled || isSending}
              aria-label="Record a voice message"
              title="Record a voice message"
            >
              <Mic size={16} />
            </button>
            <span className="om-composer__hint" aria-hidden>
              <kbd>Shift</kbd> <kbd>Enter</kbd> for a new line
            </span>
            <button
              type="submit"
              className="om-composer__send"
              disabled={!hasSomethingToSend || !!transportDisabled || isSending}
              aria-label="Send message"
              title="Send"
            >
              {isSending ? <Loader2 size={16} className="om-spin" /> : <ArrowUp size={16} strokeWidth={2.25} />}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default Index;
