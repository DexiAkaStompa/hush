import { avatarStyle } from "../lib/avatar-style";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CallDock } from "./CallDock";
import { createPeerNegotiator } from "../lib/peer-negotiation";
import { monitorPeerRecovery } from "../lib/peer-recovery";
import { DEFAULT_ICE_SERVERS, loadCallIceConfig } from "../lib/call-ice";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Maximize2, Mic, MicOff, Minimize2, MonitorUp, Music2, PhoneOff, Video, VideoOff, Volume2, VolumeX } from "lucide-react";
import { callTopic, type WebRtcSignal } from "../lib/realtime";
import { supabase } from "../lib/supabase";
import { RoomMusic } from "./RoomMusic";
import { playCallSound } from "../lib/interaction-sound";
import { cameraConstraints, routeAudio, screenConstraints, useMediaSettings } from "../lib/media-settings";
import { applyTrackBitrate, optimizeSdpQuality } from "../lib/webrtc-quality";
import { openMicrophone, type MicrophoneCapture } from "../lib/microphone";
import { ProfileImage } from "./ProfileImage";
import { useSpeakingDetector } from "../lib/speaking-detection";
import { setStreamMuted, setUserMuted, useUserAudioPrefs } from "../lib/user-audio";
import type { Profile } from "../lib/workspace";

type MediaStageProps = {
  open: boolean;
  expanded: boolean;
  startWithVideo: boolean;
  conversationId: string | null;
  roomName: string;
  userId: string;
  displayName: string;
  memberNames: Record<string, string>;
  selfProfile?: Profile | null;
  memberProfiles?: Record<string, Profile>;
  onUserContextMenu?: (
    event: React.MouseEvent,
    user: Profile,
    inCall: boolean,
    meta?: { isStream?: boolean; isScreenShare?: boolean }
  ) => void;
  onMinimize: () => void;
  onClose: () => void;
  dockTarget?: HTMLElement | null;
  stageTarget?: HTMLElement | null;
  compactMusic?: boolean;
  onExpand?: () => void;
};

type CallSignal = {
  senderId?: string;
  targetId?: string;
  signal?: WebRtcSignal;
};

function initialsFor(value: string) {
  return value.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "TU";
}

type PeerStreamState = {
  screenStreamId: string | null;
  voiceStream: MediaStream;
  screenStream: MediaStream;
};

function StreamTile({
  stream,
  voiceStream,
  audioStream,
  label,
  profile,
  muted = false,
  deafened = false,
  isLocalMicMuted = false,
  focused = false,
  onFocus,
  onContextMenu,
}: {
  stream: MediaStream | null;
  voiceStream?: MediaStream | null;
  audioStream?: MediaStream | null;
  label: string;
  profile?: Pick<Profile, "id" | "display_name" | "avatar_color" | "avatar_path" | "banner_path"> | null;
  muted?: boolean;
  deafened?: boolean;
  isLocalMicMuted?: boolean;
  focused?: boolean;
  onFocus?: () => void;
  onContextMenu?: (event: React.MouseEvent) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const voiceAudio = useRef<HTMLAudioElement>(null);
  const settings = useMediaSettings();
  const [outputError, setOutputError] = useState("");
  const userPrefs = useUserAudioPrefs(profile?.id ?? "");

  const hasVideo = Boolean(stream && stream.getVideoTracks().length > 0 && !userPrefs.videoDisabled);

  // Fallback voice stream: if voiceStream is provided use it, otherwise if tile has no video use stream audio
  const effectiveVoiceStream = voiceStream && voiceStream.getAudioTracks().length > 0
    ? voiceStream
    : (!hasVideo && stream && stream.getAudioTracks().length > 0 ? stream : (audioStream ?? null));

  // Microphone Voice controls
  const isVoiceMuted = muted || deafened || userPrefs.muted;
  const effectiveVoiceVolume = isVoiceMuted ? 0 : Math.max(0, Math.min(1, (userPrefs.volume / 100) * (settings.outputVolume / 100)));

  // Stream (game / desktop audio) controls
  const isStreamMuted = muted || deafened || userPrefs.streamMuted;
  const effectiveStreamVolume = isStreamMuted ? 0 : Math.max(0, Math.min(1, (userPrefs.streamVolume / 100) * (settings.outputVolume / 100)));

  // Speaking indicator listens to voice microphone
  const isSpeaking = useSpeakingDetector(effectiveVoiceStream, !isLocalMicMuted);

  // 1. Play Stream video & desktop audio in <video>
  useEffect(() => {
    if (video.current) {
      video.current.srcObject = stream;
      if (stream && !isStreamMuted) {
        void video.current.play().catch(() => undefined);
      }
    }
  }, [stream]);

  useEffect(() => {
    if (video.current) {
      video.current.muted = isStreamMuted;
      video.current.volume = effectiveStreamVolume;
    }
  }, [isStreamMuted, effectiveStreamVolume]);

  useEffect(() => {
    if (!video.current) return;
    let active = true;
    void routeAudio(video.current, settings, effectiveStreamVolume)
      .then(() => { if (active) setOutputError(""); })
      .catch(() => { if (active) setOutputError("Uscita audio non disponibile: scegline un’altra nelle impostazioni."); });
    return () => { active = false; };
  }, [settings.outputId, settings.outputVolume, effectiveStreamVolume]);

  // 2. Play Microphone voice in dedicated <audio> element (isolated from stream audio)
  useEffect(() => {
    if (voiceAudio.current) {
      voiceAudio.current.srcObject = effectiveVoiceStream;
      if (effectiveVoiceStream && !isVoiceMuted) {
        void voiceAudio.current.play().catch(() => undefined);
      }
    }
  }, [effectiveVoiceStream]);

  useEffect(() => {
    if (voiceAudio.current) {
      voiceAudio.current.muted = isVoiceMuted;
      voiceAudio.current.volume = effectiveVoiceVolume;
    }
  }, [isVoiceMuted, effectiveVoiceVolume]);

  useEffect(() => {
    if (!voiceAudio.current || !effectiveVoiceStream) return;
    let active = true;
    void routeAudio(voiceAudio.current, settings, effectiveVoiceVolume)
      .then(() => { if (active) setOutputError(""); })
      .catch(() => {});
    return () => { active = false; };
  }, [settings.outputId, settings.outputVolume, effectiveVoiceVolume, effectiveVoiceStream]);

  const toggleFullscreen = () => {
    const element = video.current;
    if (!element) return;
    if (document.fullscreenElement === element) void document.exitFullscreen();
    else void element.requestFullscreen?.();
  };

  const cleanName = (profile?.display_name || label).replace(/\s*\([^)]*\)/g, "").trim();
  const avatarColor = profile?.avatar_color || "#73b7ff";

  return (
    <div
      className={`video-tile ${focused ? "video-tile-focused" : ""} ${isSpeaking ? "video-tile-speaking" : ""}`}
      onContextMenu={(e) => {
        if (onContextMenu) {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e);
        }
      }}
    >
      {/* Voice audio stream played separately so muting the stream never cuts off user voice */}
      {effectiveVoiceStream && effectiveVoiceStream !== stream ? (
        <audio
          ref={voiceAudio}
          autoPlay
          playsInline
          muted={isVoiceMuted}
        />
      ) : null}

      <video
        ref={video}
        autoPlay
        playsInline
        muted={isStreamMuted}
        onContextMenu={(e) => {
          if (onContextMenu) {
            e.preventDefault();
            e.stopPropagation();
            onContextMenu(e);
          }
        }}
        style={{ display: hasVideo ? "block" : "none" }}
      />
      {!hasVideo ? (
        <>
          <div
            className="tile-backdrop"
            style={{ backgroundColor: avatarColor }}
          >
            {profile?.banner_path ? (
              <ProfileImage
                path={profile.banner_path}
                alt=""
                className="tile-backdrop-banner"
              />
            ) : null}
            <div className="tile-backdrop-dim" />
          </div>
          <div
            className={`big-avatar ${isSpeaking ? "speaking" : ""}`}
            style={avatarStyle(avatarColor)}
          >
            <span className="big-avatar-initials">{initialsFor(cleanName)}</span>
            {profile?.avatar_path ? (
              <ProfileImage
                path={profile.avatar_path}
                alt={cleanName}
                className="big-avatar-img"
              />
            ) : null}
          </div>
        </>
      ) : null}
      <span className="tile-label">
        {isSpeaking ? <span className="tile-speaking-indicator" /> : null}
        {label}
        {outputError ? <small role="alert"> · {outputError}</small> : null}
      </span>
      {hasVideo ? (
        <div className="tile-actions">
          {onFocus ? <button onClick={onFocus} aria-label={focused ? "Riduci condivisione" : "Ingrandisci condivisione"}>{focused ? <Minimize2 size={15} /> : <MonitorUp size={15} />}</button> : null}
          <button onClick={toggleFullscreen} aria-label="Apri a schermo intero"><Maximize2 size={15} /></button>
          {!muted && profile?.id ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setStreamMuted(profile.id, !userPrefs.streamMuted);
              }}
              title={userPrefs.streamMuted ? "Riattiva audio stream" : "Muta audio stream"}
              aria-label={userPrefs.streamMuted ? "Riattiva audio dello stream" : "Muta audio dello stream"}
            >
              {userPrefs.streamMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function MediaStage({
  open,
  expanded,
  startWithVideo,
  conversationId,
  roomName,
  userId,
  displayName,
  memberNames,
  selfProfile,
  memberProfiles,
  onUserContextMenu,
  onMinimize,
  onClose,
  dockTarget,
  stageTarget,
  compactMusic = false,
  onExpand,
}: MediaStageProps) {
  const settings = useMediaSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const micEnabled = useRef(true);
  const callGeneration = useRef(0);
  const [micRetry, setMicRetry] = useState(0);
  const [mic, setMic] = useState(false);
  const [camera, setCamera] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const deafenedRef = useRef(false);
  const [connected, setConnected] = useState(false);
  const [transportReady, setTransportReady] = useState(true);
  const [latency, setLatency] = useState<number | null>(null);
  const [relayAvailable, setRelayAvailable] = useState(false);
  const [connectionPath, setConnectionPath] = useState<"direct" | "relay" | null>(null);
  const [notice, setNotice] = useState("Connessione diretta in preparazione…");
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteVoiceStreams, setRemoteVoiceStreams] = useState<Record<string, MediaStream>>({});
  const [participants, setParticipants] = useState<string[]>([]);
  const [streamingPeers, setStreamingPeers] = useState<Set<string>>(new Set());
  const [focusedTile, setFocusedTile] = useState<string | null>(null);
  const [showStageMusic, setShowStageMusic] = useState(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const microphoneRef = useRef<MicrophoneCapture | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peerStreamMap = useRef(new Map<string, PeerStreamState>());
  const screenAudioSendersRef = useRef(new Map<string, RTCRtpSender>());
  const peersRef = useRef(new Map<string, RTCPeerConnection>());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const negotiationsRef = useRef(new Map<string, ReturnType<typeof createPeerNegotiator>>());
  const recoveriesRef = useRef(new Map<string, () => void>());

  useEffect(() => {
    if (!open || !conversationId || !supabase) return;
    let active = true;
    callGeneration.current++;
    micEnabled.current = true;
    setConnected(false);
    setLatency(null);
    setRelayAvailable(false);
    setConnectionPath(null);
    let channel: RealtimeChannel | null = null;
    const peers = peersRef.current;
    const client = supabase;
    const credentialsController = new AbortController();
    let iceServers = DEFAULT_ICE_SERVERS;
    let credentialsExpireAt = 0;
    let refreshingCredentials = false;
    const updateTransport = () => {
      if (active) setTransportReady([...peers.values()].every(peer => peer.connectionState === "connected"));
    };

    const reportCallError = (message: string) => {
      if (active) setNotice(message);
    };

    const sendSignal = async (targetId: string, signal: WebRtcSignal) => {
      if (!channel) throw new Error("Canale di signaling non pronto");
      const response = await channel.send({
        type: "broadcast",
        event: "webrtc.call.signal",
        payload: { senderId: userId, targetId, signal },
      });
      if (response !== "ok") throw new Error("Signaling WebRTC non consegnato");
    };

    const negotiate = (peerId: string, _peer: RTCPeerConnection) => negotiationsRef.current.get(peerId)?.negotiate() ?? Promise.resolve();

    const ensurePeer = (peerId: string) => {
      const existing = peers.get(peerId);
      if (existing) return existing;
      const peer = new RTCPeerConnection({
        iceServers,
      });
      localStreamRef.current?.getTracks().forEach((track) => {
        const sender = peer.addTrack(track, localStreamRef.current!);
        const kind = track.kind === "audio" ? "audio" : "camera";
        void applyTrackBitrate(sender, kind, settingsRef.current);
      });
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((track) => {
          const sender = peer.addTrack(track, screenStreamRef.current!);
          const kind = track.kind === "video" ? "screen" : "audio";
          if (track.kind === "audio") {
            screenAudioSendersRef.current.set(peerId, sender);
          }
          void applyTrackBitrate(sender, kind, settingsRef.current);
        });
      }
      peer.onicecandidate = (event) => {
        if (!event.candidate) return;
        void sendSignal(peerId, {
          kind: "ice",
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
        }).catch(() => reportCallError("Connessione diretta interrotta durante la negoziazione."));
      };
      peer.ontrack = (event) => {
        const track = event.track;
        const incomingStream = event.streams[0];
        const streamId = incomingStream?.id;

        let peerEntry = peerStreamMap.current.get(peerId);
        if (!peerEntry) {
          peerEntry = {
            screenStreamId: null,
            voiceStream: new MediaStream(),
            screenStream: new MediaStream(),
          };
          peerStreamMap.current.set(peerId, peerEntry);
        }

        if (track.kind === "video") {
          if (streamId) peerEntry.screenStreamId = streamId;
          if (!peerEntry.screenStream.getTrackById(track.id)) {
            peerEntry.screenStream.addTrack(track);
          }
          // If incomingStream has audio tracks (system/game sound), assign them to screenStream
          if (incomingStream) {
            incomingStream.getAudioTracks().forEach((audioTrack) => {
              if (!peerEntry!.screenStream.getTrackById(audioTrack.id)) {
                peerEntry!.screenStream.addTrack(audioTrack);
              }
              if (peerEntry!.voiceStream.getTrackById(audioTrack.id)) {
                peerEntry!.voiceStream.removeTrack(audioTrack);
              }
            });
          }
        } else if (track.kind === "audio") {
          const hasExistingVoiceTrack = peerEntry.voiceStream.getAudioTracks().some(
            (t) => t.readyState === "live" && t.id !== track.id
          );
          const isScreenAudio =
            (streamId && peerEntry.screenStreamId === streamId) ||
            Boolean(incomingStream && incomingStream.getVideoTracks().length > 0) ||
            hasExistingVoiceTrack;

          if (isScreenAudio) {
            if (!peerEntry.screenStream.getTrackById(track.id)) {
              peerEntry.screenStream.addTrack(track);
            }
          } else {
            if (!peerEntry.voiceStream.getTrackById(track.id)) {
              peerEntry.voiceStream.addTrack(track);
            }
          }
        }

        const handleEnded = () => {
          peerEntry?.voiceStream.removeTrack(track);
          peerEntry?.screenStream.removeTrack(track);
          setRemoteStreams((current) => ({
            ...current,
            [peerId]: new MediaStream(peerEntry?.screenStream.getTracks() ?? []),
          }));
          setRemoteVoiceStreams((current) => ({
            ...current,
            [peerId]: new MediaStream(peerEntry?.voiceStream.getTracks() ?? []),
          }));
        };
        track.addEventListener("ended", handleEnded, { once: true });

        setRemoteStreams((current) => ({
          ...current,
          [peerId]: new MediaStream(peerEntry!.screenStream.getTracks()),
        }));
        setRemoteVoiceStreams((current) => ({
          ...current,
          [peerId]: new MediaStream(peerEntry!.voiceStream.getTracks()),
        }));
      };
      peers.set(peerId, peer);
      const negotiator = createPeerNegotiator(peer, {
        polite: userId.localeCompare(peerId) > 0,
        send: signal => sendSignal(peerId, signal),
        prepareSdp: sdp => optimizeSdpQuality(sdp, settingsRef.current),
        onError: () => reportCallError("Ricollegamento audio in corso…"),
      });
      negotiationsRef.current.set(peerId, negotiator);
      recoveriesRef.current.set(peerId, monitorPeerRecovery(peer, {
        restart: async () => { peer.restartIce(); await negotiator.negotiate(); },
        onState: state => {
          updateTransport();
          if (state === "disconnected" || state === "failed") reportCallError("Connessione audio interrotta. Ricollegamento automatico in corso…");
          else if (state === "connected") reportCallError("Collegamento audio attivo.");
        },
        onClosed: () => {
          if (!active) return;
          peerStreamMap.current.delete(peerId);
          screenAudioSendersRef.current.delete(peerId);
          setRemoteStreams(current => { const next = {...current}; delete next[peerId]; return next; });
          setRemoteVoiceStreams(current => { const next = {...current}; delete next[peerId]; return next; });
        },
        onExhausted: () => reportCallError("Non riesco a ristabilire il collegamento audio. Controlla la connessione e rientra nella chiamata."),
      }));
      updateTransport();
      return peer;
    };

    const handleSignal = async (payload: CallSignal) => {
      if (payload.targetId !== userId || !payload.senderId || !payload.signal) return;
      ensurePeer(payload.senderId);
      await negotiationsRef.current.get(payload.senderId)?.receive(payload.signal);
    };

    const syncPresence = () => {
      if (!channel) return;
      const state = channel.presenceState() as Record<string, Array<{ userId?: string; inCall?: boolean; sharing?: boolean }>>;
      const entries = Object.values(state).flat();
      const peerIds = [...new Set(entries
        .filter((entry) => entry.inCall && entry.userId && entry.userId !== userId)
        .map((entry) => entry.userId!))];
      const streamingIds = new Set(
        entries
          .filter((entry) => entry.inCall && entry.userId && entry.sharing)
          .map((entry) => entry.userId!)
      );
      setStreamingPeers(streamingIds);
      const activePeerIds = new Set(peerIds);
      for (const [peerId, peer] of peers) {
        if (activePeerIds.has(peerId)) continue;
        recoveriesRef.current.get(peerId)?.();
        recoveriesRef.current.delete(peerId);
        negotiationsRef.current.get(peerId)?.dispose();
        negotiationsRef.current.delete(peerId);
        peer.close();
        peers.delete(peerId);
        peerStreamMap.current.delete(peerId);
        screenAudioSendersRef.current.delete(peerId);
        setRemoteStreams((current) => {
          const next = { ...current };
          delete next[peerId];
          return next;
        });
        setRemoteVoiceStreams((current) => {
          const next = { ...current };
          delete next[peerId];
          return next;
        });
      }
      setParticipants(peerIds);
      updateTransport();
      for (const peerId of peerIds) {
        const peer = ensurePeer(peerId);
        if (userId.localeCompare(peerId) < 0 && !peer.remoteDescription) {
          void negotiate(peerId, peer).catch(() => reportCallError("Impossibile contattare un partecipante."));
        }
      }
    };

    const startSignaling = async () => {
      const config = await loadCallIceConfig(conversationId, credentialsController.signal);
      if (!active) return;
      iceServers = config.iceServers;
      credentialsExpireAt = config.expiresAt;
      setRelayAvailable(config.relayAvailable);
      await client.realtime.setAuth();
      if (!active) return;
      const topic = callTopic(conversationId);
      const staleChannels = client.getChannels().filter((candidate) => candidate.topic === `realtime:${topic}`);
      await Promise.all(staleChannels.map((candidate) => client.removeChannel(candidate)));
      if (!active) return;

      channel = client.channel(topic, {
        config: { private: true, broadcast: { self: false, ack: true }, presence: { key: userId } },
      });
      channelRef.current = channel;
      channel
        .on("broadcast", { event: "webrtc.call.signal" }, (event) => {
          void handleSignal(event.payload as CallSignal)
            .catch(() => reportCallError("Negoziazione della chiamata non riuscita. Riprova."));
        })
        .on("presence", { event: "sync" }, syncPresence)
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            void channel?.track({ userId, inCall: true, sharing: false, joinedAt: new Date().toISOString() })
              .then(() => { if (active) { setConnected(true); setNotice("Chiamata WebRTC cifrata. In attesa degli altri membri…"); } })
              .catch(() => reportCallError("Presence non disponibile per questa chiamata."));
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            if (active) setConnected(false);
            reportCallError("Realtime non raggiungibile: controlla la migrazione dei canali vocali.");
          }
        });
    };

    void startSignaling().catch(() => {
      reportCallError("Impossibile aprire il canale della chiamata. Controlla la configurazione Supabase.");
    });

    const refreshCredentials = window.setInterval(() => {
      if (!active || refreshingCredentials || credentialsExpireAt > Date.now() + 15 * 60000) return;
      refreshingCredentials = true;
      void loadCallIceConfig(conversationId, credentialsController.signal, true).then(async config => {
        if (!active || !config.relayAvailable) return;
        const renewAllocations = config.expiresAt !== credentialsExpireAt;
        credentialsExpireAt = config.expiresAt;
        iceServers = config.iceServers;
        setRelayAvailable(true);
        for (const [id, peer] of peers) {
          if (peer.signalingState === "closed") continue;
          peer.setConfiguration({ ...peer.getConfiguration(), iceServers });
          if (renewAllocations) { peer.restartIce(); await negotiationsRef.current.get(id)?.negotiate(); }
        }
      }).catch(() => reportCallError("Rinnovo della connessione alternativa in corso…")).finally(() => { refreshingCredentials = false; });
    }, 60000);

    if (startWithVideo) void navigator.mediaDevices.getUserMedia({ video: cameraConstraints(settingsRef.current) })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        const local = localStreamRef.current ?? new MediaStream();
        stream.getTracks().forEach((track) => local.addTrack(track));
        localStreamRef.current = local;
        setLocalStream(new MediaStream(local.getTracks()));
        setCamera(true);
        peers.forEach((peer, peerId) => {
          stream.getTracks().forEach((track) => {
            const sender = peer.addTrack(track, local);
            void applyTrackBitrate(sender, "camera", settingsRef.current);
          });
          void negotiate(peerId, peer).catch(() => reportCallError("Impossibile collegare la videocamera."));
        });
      }).catch(() => reportCallError("Videocamera non disponibile. Controlla dispositivo e permessi nelle impostazioni."));

    return () => {
      active = false;
      credentialsController.abort();
      window.clearInterval(refreshCredentials);
      callGeneration.current++;
      if (channel) {
        void channel.untrack();
        void client.removeChannel(channel);
      }
      channelRef.current = null;
      screenAudioSendersRef.current.clear();
      peerStreamMap.current.clear();
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      screenStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      screenStreamRef.current = null;
      recoveriesRef.current.forEach(stop => stop());
      recoveriesRef.current.clear();
      negotiationsRef.current.forEach(negotiator => negotiator.dispose());
      negotiationsRef.current.clear();
      peers.forEach((peer) => peer.close());
      peers.clear();
      setTransportReady(true);
      setRemoteStreams({});
      setRemoteVoiceStreams({});
      setParticipants([]);
      setLocalStream(null);
      setMic(false);
      setCamera(false);
      setSharing(false);
      setDeafened(false);
      deafenedRef.current = false;
      setConnected(false);
      setLatency(null);
      setRelayAvailable(false);
      setConnectionPath(null);
      setFocusedTile(null);
    };
  }, [conversationId, open, startWithVideo, userId]);

  useEffect(() => {
    if (!open || !conversationId) return;
    let active = true;
    let capture: MicrophoneCapture | undefined;
    void openMicrophone(settingsRef.current).then(async (opened) => {
      capture = opened;
      if (!active) { opened.close(); return; }
      microphoneRef.current = opened;
      opened.setVolume(settingsRef.current.inputVolume);
      const local = localStreamRef.current ?? new MediaStream();
      const previous = local.getAudioTracks();
      previous.forEach((track) => local.removeTrack(track));
      const track = opened.stream.getAudioTracks()[0];
      track.enabled = micEnabled.current && !deafenedRef.current;
      local.addTrack(track);
      localStreamRef.current = local;
      setMic(track.enabled);
      if (!screenStreamRef.current) setLocalStream(new MediaStream(local.getTracks()));
      await Promise.all([...peersRef.current.values()].map(async (peer) => {
        const sender = peer.getSenders().find((candidate) => candidate.track?.kind === "audio" && !screenStreamRef.current?.getTrackById(candidate.track.id));
        if (sender) {
          await sender.replaceTrack(track);
          void applyTrackBitrate(sender, "audio", settingsRef.current);
        } else {
          const newSender = peer.addTrack(track, local);
          void applyTrackBitrate(newSender, "audio", settingsRef.current);
        }
      }));
      if (!active) return;
      void renegotiatePeers().catch(() => { if (active) setNotice("Ricollegamento audio in corso…"); });
      setNotice("Microfono pronto · " + (settingsRef.current.noise === "rnnoise" ? "riduzione del rumore RNNoise" : settingsRef.current.noise === "standard" ? "riduzione standard" : "riduzione disattivata"));
    }).catch(() => {
      capture?.close();
      if (active) { setMic(false); setNotice("Microfono o filtro non disponibile. Controlla i permessi, scegli un dispositivo collegato o prova la riduzione standard nelle impostazioni, poi riattiva il microfono."); }
    });
    return () => { active = false; capture?.close(); if (microphoneRef.current === capture) microphoneRef.current = null; };
  }, [open, conversationId, startWithVideo, userId, settings.inputId, settings.noise, settings.echoCancellation, settings.autoGainControl, micRetry]);

  useEffect(() => { microphoneRef.current?.setVolume(settings.inputVolume); }, [settings.inputVolume]);

  useEffect(() => {
    if (!open) return;
    let active = true, pending = false;
    const sample = async () => {
      if (pending) return;
      pending = true;
      try {
        const values = await Promise.all([...peersRef.current.values()].filter(peer => peer.connectionState === "connected").map(async (peer): Promise<{ rtt: number | null; relay: boolean }> => {
          const stats = await peer.getStats();
          let rtt: number | null = null;
          let relay = false;
          stats.forEach(report => { if (report.type === "candidate-pair" && report.state === "succeeded" && (report.nominated || report.selected)) {
            if (typeof report.currentRoundTripTime === "number") rtt = Math.round(report.currentRoundTripTime * 1000);
            relay ||= stats.get(report.localCandidateId)?.candidateType === "relay" || stats.get(report.remoteCandidateId)?.candidateType === "relay";
          } });
          return { rtt, relay };
        }));
        const valid = values.map(value => value.rtt).filter((value): value is number => value !== null);
        if (active) { setLatency(valid.length ? Math.max(...valid) : null); setConnectionPath(values.length ? values.some(value => value.relay) ? "relay" : "direct" : null); }
      } catch { if (active) { setLatency(null); setConnectionPath(null); } }
      finally { pending = false; }
    };
    void sample();
    const timer = window.setInterval(() => { void sample(); }, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [open, conversationId]);

  if (!open || !conversationId) return null;

  const renegotiatePeers = async () => {
    await Promise.all([...negotiationsRef.current.values()].map(negotiator => negotiator.negotiate()));
  };

  const toggleMic = async () => {
    if (deafenedRef.current) { deafenedRef.current = false; setDeafened(false); }
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track || track.readyState === "ended") { micEnabled.current = true; setMicRetry((value) => value + 1); return; }
    track.enabled = !track.enabled;
    micEnabled.current = track.enabled;
    setMic(track.enabled);
    void playCallSound(track.enabled ? "enabled" : "disabled");
  };

  const toggleDeafen = () => {
    const next = !deafenedRef.current;
    deafenedRef.current = next;
    setDeafened(next);
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (track) { track.enabled = !next && micEnabled.current; setMic(track.enabled); }
    void playCallSound(next ? "deafen" : "undeafen");
  };

  const toggleCamera = async () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (sharing) return;
    if (videoTrack?.enabled && videoTrack.readyState === "live") {
      videoTrack.enabled = !videoTrack.enabled;
      setCamera(videoTrack.enabled);
      void playCallSound(videoTrack.enabled ? "cameraOn" : "cameraOff");
      return;
    }
    try {
      const generation = callGeneration.current;
      const stream = await navigator.mediaDevices.getUserMedia({ video: cameraConstraints(settings) });
      if (generation !== callGeneration.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      const track = stream.getVideoTracks()[0];
      if (!track) return;
      const nextStream = localStreamRef.current ?? new MediaStream();
      const old = nextStream.getVideoTracks();
      old.forEach((previous) => { previous.stop(); nextStream.removeTrack(previous); });
      nextStream.addTrack(track);
      localStreamRef.current = nextStream;
      await Promise.all([...peersRef.current.values()].map(async (peer) => {
        const sender = peer.getSenders().find((candidate) => candidate.track?.kind === "video");
        if (sender) {
          await sender.replaceTrack(track);
          void applyTrackBitrate(sender, "camera", settingsRef.current);
        } else {
          const newSender = peer.addTrack(track, nextStream);
          void applyTrackBitrate(newSender, "camera", settingsRef.current);
        }
      }));
      setLocalStream(new MediaStream(nextStream.getTracks()));
      setCamera(true);
      await renegotiatePeers();
      void playCallSound("cameraOn");
    } catch {
      setNotice("Permesso videocamera non concesso.");
    }
  };

  const toggleShare = async () => {
    if (sharing) {
      screenAudioSendersRef.current.forEach((sender, peerId) => {
        const peer = peersRef.current.get(peerId);
        if (peer && sender) {
          try { peer.removeTrack(sender); } catch {}
        }
      });
      screenAudioSendersRef.current.clear();

      const screenStream = screenStreamRef.current;
      screenStream?.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
      const cameraTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
      peersRef.current.forEach((peer) => {
        const videoSender = peer.getSenders().find((candidate) => candidate.track?.kind === "video");
        if (videoSender) {
          if (cameraTrack) {
            void videoSender.replaceTrack(cameraTrack);
            void applyTrackBitrate(videoSender, "camera", settingsRef.current);
          } else {
            try { peer.removeTrack(videoSender); } catch {}
          }
        }
      });
      setSharing(false);
      setFocusedTile(null);
      void channelRef.current?.track({ userId, inCall: true, sharing: false, joinedAt: new Date().toISOString() });
      setLocalStream(localStreamRef.current ? new MediaStream(localStreamRef.current.getTracks()) : null);
      await renegotiatePeers();
      void playCallSound("shareEnd");
      return;
    }
    try {
      const generation = callGeneration.current;
      const stream = await navigator.mediaDevices.getDisplayMedia(screenConstraints(settingsRef.current));
      if (generation !== callGeneration.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      screenStreamRef.current = stream;
      const screenTrack = stream.getVideoTracks()[0];
      const screenAudioTrack = stream.getAudioTracks()[0];

      peersRef.current.forEach((peer, peerId) => {
        const videoSender = peer.getSenders().find((candidate) => candidate.track?.kind === "video");
        if (videoSender) {
          void videoSender.replaceTrack(screenTrack);
          void applyTrackBitrate(videoSender, "screen", settingsRef.current);
        } else {
          const newSender = peer.addTrack(screenTrack, stream);
          void applyTrackBitrate(newSender, "screen", settingsRef.current);
        }

        if (screenAudioTrack) {
          const audioSender = peer.addTrack(screenAudioTrack, stream);
          screenAudioSendersRef.current.set(peerId, audioSender);
          void applyTrackBitrate(audioSender, "audio", settingsRef.current);
        }
      });

      setLocalStream(stream);
      setSharing(true);
      setFocusedTile("local");
      void channelRef.current?.track({ userId, inCall: true, sharing: true, joinedAt: new Date().toISOString() });
      setNotice(screenAudioTrack
        ? "Schermo condiviso in alta risoluzione a 60 FPS con audio di sistema e microfono."
        : "Schermo condiviso in alta risoluzione a 60 FPS.");

      screenTrack.addEventListener("ended", () => {
        if (screenStreamRef.current !== stream) return;
        screenAudioSendersRef.current.forEach((sender, peerId) => {
          const peer = peersRef.current.get(peerId);
          if (peer && sender) {
            try { peer.removeTrack(sender); } catch {}
          }
        });
        screenAudioSendersRef.current.clear();

        stream.getTracks().forEach((track) => track.stop());
        screenStreamRef.current = null;
        const cameraTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
        peersRef.current.forEach((peer) => {
          const videoSender = peer.getSenders().find((candidate) => candidate.track?.kind === "video");
          if (videoSender) {
            if (cameraTrack) {
              void videoSender.replaceTrack(cameraTrack);
              void applyTrackBitrate(videoSender, "camera", settingsRef.current);
            } else {
              try { peer.removeTrack(videoSender); } catch {}
            }
          }
        });
        setSharing(false);
        setFocusedTile(null);
        void channelRef.current?.track({ userId, inCall: true, sharing: false, joinedAt: new Date().toISOString() });
        setLocalStream(localStreamRef.current ? new MediaStream(localStreamRef.current.getTracks()) : null);
        void renegotiatePeers();
        void playCallSound("shareEnd");
      }, { once: true });

      await renegotiatePeers();
      void playCallSound("share");
    } catch {
      setNotice("Condivisione schermo annullata.");
    }
  };

  const stage = (
    <section className={`media-stage ${expanded ? "stage-expanded" : "stage-minimized"}`} aria-label="Chiamata in corso" aria-hidden={!expanded}>
      <header className="stage-header">
        <div><span className="eyebrow"><span className="live-dot" /> {roomName}</span><h2>{participants.length ? `${participants.length + 1} partecipanti` : "1 partecipante"}</h2></div>
        <div className="stage-header-actions">
          {(stageTarget || compactMusic) && <button type="button" className="icon-button" onClick={() => setShowStageMusic(open => !open)} aria-label="Musica condivisa" aria-expanded={showStageMusic} title="Musica condivisa"><Music2 size={16} /></button>}
          <button className="icon-button" onClick={onMinimize} aria-label="Riduci chiamata"><Minimize2 size={18} /></button>
        </div>
      </header>
      <div className="stage-music" hidden={(Boolean(stageTarget) || compactMusic) && !showStageMusic}><RoomMusic conversationId={conversationId} /></div>
      <div className="stage-grid call-grid">
        <StreamTile
          stream={localStream}
          voiceStream={localStreamRef.current ?? localStream}
          audioStream={localStreamRef.current ?? localStream}
          isLocalMicMuted={!mic}
          label={`${displayName} (tu)${sharing ? " · schermo" : ""}`}
          profile={selfProfile}
          muted
          focused={focusedTile === "local"}
          onFocus={sharing ? () => setFocusedTile((value) => value === "local" ? null : "local") : undefined}
          onContextMenu={(e) => selfProfile && onUserContextMenu?.(e, selfProfile, true, { isStream: sharing, isScreenShare: sharing })}
        />
        {participants.map((participantId) => {
          const user = memberProfiles?.[participantId] ?? {
            id: participantId,
            username: memberNames[participantId] ?? "membro",
            display_name: memberNames[participantId] ?? "Membro",
            avatar_color: "#73b7ff",
          };
          const isScreenShare = streamingPeers.has(participantId);
          const hasStreamVideo = Boolean(remoteStreams[participantId]?.getVideoTracks().length);
          const isStream = isScreenShare || hasStreamVideo;
          return (
            <StreamTile
              key={participantId}
              stream={remoteStreams[participantId] ?? null}
              voiceStream={remoteVoiceStreams[participantId] ?? null}
              label={`${memberNames[participantId] ?? user.display_name ?? "Membro"}${isScreenShare ? " · schermo" : ""}`}
              profile={user}
              deafened={deafened}
              focused={focusedTile === participantId}
              onFocus={() => setFocusedTile((value) => value === participantId ? null : participantId)}
              onContextMenu={(e) => onUserContextMenu?.(e, user, true, { isStream, isScreenShare })}
            />
          );
        })}
      </div>
      <p className="media-notice" role="status">{notice}</p>
      <div className="call-controls">
        <button className={mic ? "control mic active" : "control mic"} onClick={() => { void toggleMic(); }} aria-pressed={mic} aria-label={mic ? "Disattiva microfono" : "Attiva microfono"}>{mic ? <Mic size={19} /> : <MicOff size={19} />}</button>
        <button className={camera ? "control camera active" : "control camera"} onClick={() => { void toggleCamera(); }} disabled={sharing} aria-pressed={camera} aria-label={camera ? "Disattiva videocamera" : "Attiva videocamera"}>{camera ? <Video size={19} /> : <VideoOff size={19} />}</button>
        {typeof navigator.mediaDevices?.getDisplayMedia === 'function' && <button className={sharing ? "control share active" : "control share"} onClick={() => { void toggleShare(); }} aria-pressed={sharing} aria-label={sharing ? "Interrompi condivisione" : "Condividi schermo"}><MonitorUp size={19} /><span>{sharing ? "Interrompi" : "Condividi"}</span></button>}
        <button className="control hangup" onClick={onClose} aria-label="Lascia chiamata"><PhoneOff size={19} /></button>
      </div>
    </section>
  );
  return (<>
    {dockTarget && onExpand && createPortal(<CallDock roomName={roomName} connected={connected && transportReady} notice={notice} latency={latency} relayAvailable={relayAvailable} connectionPath={connectionPath} mic={mic} deafened={deafened} camera={camera} sharing={sharing} canShare={typeof navigator.mediaDevices?.getDisplayMedia === "function"} onExpand={onExpand} onLeave={onClose} onMic={toggleMic} onDeafen={toggleDeafen} onCamera={toggleCamera} onShare={toggleShare} />, dockTarget)}
    {stageTarget ? createPortal(stage, stageTarget) : stage}
  </>);
}
