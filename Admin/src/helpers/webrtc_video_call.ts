import firebase from "firebase/compat/app";
import "firebase/compat/auth";
import "firebase/compat/firestore";
import { DEMO_CALLS_DISABLED_MESSAGE, isDemoMode } from "../demo";
import { firebaseConfig } from "../config/firebase";
import type { CallItem } from "../data/calls";

export type VideoCallStatus =
  | "idle"
  | "ringing"
  | "connecting"
  | "connected"
  | "failed"
  | "declined"
  | "ended";

export type VideoCallParticipant = {
  id: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  profileImage?: string;
};

export type IncomingVideoCall = {
  id: string;
  callerId: string;
  receiverId: string;
  caller: VideoCallParticipant;
  receiver?: VideoCallParticipant;
  status: VideoCallStatus;
};

export type IncomingGroupVideoCall = {
  id: string;
  channelId: string;
  channelName?: string;
  callerId: string;
  caller: VideoCallParticipant;
  participants: string[];
  status: VideoCallStatus;
};

type SessionRole = "caller" | "receiver";

/** How long the caller rings before giving up. */
const RING_TIMEOUT_MS = 45_000;
/** How long the receiver waits for the caller's offer after tapping Accept. */
const OFFER_WAIT_MS = 30_000;
/** How long a dropped or stuck connection may try to recover before the call fails. */
const RECOVER_GIVE_UP_MS = 45_000;
const MAX_ICE_RESTARTS = 3;
type Unsubscribe = () => void;

/** Fallback when Twilio ICE API is unavailable (no session / no backend / misconfigured). */
function buildFallbackIceServers(): RTCIceServer[] {
  const iceServers: RTCIceServer[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];
  const turnUrl = (import.meta.env.VITE_TURN_URL || "").trim();
  const turnUsername = (import.meta.env.VITE_TURN_USERNAME || "").trim();
  const turnCredential = (import.meta.env.VITE_TURN_CREDENTIAL || "").trim();

  if (turnUrl && turnUsername && turnCredential) {
    iceServers.push({
      urls: turnUrl,
      username: turnUsername,
      credential: turnCredential,
    });
  } else {
    // STUN alone can't relay: calls between some networks (mobile data, office Wi-Fi) fail.
    // eslint-disable-next-line no-console
    console.warn(
      "[VideoCall] No TURN relay server: set TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN on the API, or VITE_TURN_* for the app.",
    );
  }

  return iceServers;
}

async function fetchTwilioIceFromBackend(): Promise<RTCIceServer[]> {
  const base = (import.meta.env.VITE_BACKEND_URL || "").trim().replace(/\/+$/, "");
  if (!base) return [];
  try {
    const res = await fetch(`${base}/api/webrtc/twilio-ice.php`, {
      method: "GET",
      credentials: "include",
    });
    const data = (await res.json().catch(() => null)) as {
      ice_servers?: RTCIceServer[];
      error?: string;
    } | null;
    if (!res.ok) {
      // eslint-disable-next-line no-console
      console.warn("[VideoCall] TURN servers unavailable:", res.status, data?.error ?? data);
      return [];
    }
    if (!data?.ice_servers || !Array.isArray(data.ice_servers) || data.ice_servers.length === 0) {
      return [];
    }
    return data.ice_servers as RTCIceServer[];
  } catch {
    return [];
  }
}

async function resolveRtcConfiguration(): Promise<RTCConfiguration> {
  const twilioServers = await fetchTwilioIceFromBackend();
  const iceServers = twilioServers.length > 0 ? twilioServers : buildFallbackIceServers();
  return { iceServers, iceTransportPolicy: "all" };
}

/**
 * 1:1 calls send at most 640x360 at 24 fps, so they stay smooth on slow networks.
 * `max` lets the browser scale the camera down rather than reject it.
 */
const ONE_TO_ONE_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: "user",
  width: { ideal: 640, max: 640 },
  height: { ideal: 360, max: 360 },
  frameRate: { ideal: 24, max: 24 },
};

/** Upper limit for outgoing video in 1:1 calls, in bits per second. */
const MAX_VIDEO_BITRATE = 600_000;

/**
 * Caps the bitrate of a video sender and asks the browser to lower resolution
 * rather than frame rate when bandwidth drops. Safe to call more than once.
 * Call it again after any future `replaceTrack` (for example a camera switch).
 */
async function capVideoSender(sender: RTCRtpSender) {
  if (sender.track?.kind !== "video") return;
  try {
    const params = sender.getParameters();
    if (!params.encodings || !params.encodings.length) params.encodings = [{}];
    params.encodings[0].maxBitrate = MAX_VIDEO_BITRATE;
    params.degradationPreference = "maintain-framerate";
    await sender.setParameters(params);
  } catch (error) {
    // Some browsers refuse these parameters; the call still works without the cap.
    // eslint-disable-next-line no-console
    console.warn("[VideoCall] Could not cap video bitrate", error);
  }
}

function normalizeId(id: string | number) {
  return String(id);
}

function serializeParticipant(user: any): VideoCallParticipant {
  return {
    id: normalizeId(user?.id || user?.uid || ""),
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    displayName:
      user?.displayName ||
      [user?.firstName, user?.lastName].filter(Boolean).join(" "),
    profileImage: user?.profileImage || user?.photoURL || "",
  };
}

function ensureFirebaseApp() {
  if (!firebase.apps || firebase.apps.length === 0) {
    firebase.initializeApp(firebaseConfig as any);
  }
}

let authReady: Promise<void> | null = null;

/**
 * Signs in to Firebase (anonymously) once, and resolves when Firestore can be used. Waits for
 * Firebase to restore a saved session first: `currentUser` is null until then, even when the
 * user signed in on an earlier visit. Every caller shares the same sign-in.
 */
export function ensureVideoCallAuth(): Promise<void> {
  ensureFirebaseApp();
  if (!authReady) {
    authReady = (async () => {
      const auth = firebase.auth();
      await new Promise<void>(resolve => {
        const unsubscribe = auth.onAuthStateChanged(() => {
          unsubscribe();
          resolve();
        });
      });
      if (!auth.currentUser) await auth.signInAnonymously();
    })().catch(error => {
      authReady = null; // Try again next time (a slow network may have timed out).
      // eslint-disable-next-line no-console
      console.warn("[VideoCall] Firebase anonymous auth failed", error);
    });
  }
  return authReady;
}

/**
 * Starts a Firestore listener after sign-in and starts it again if it fails. A failed
 * onSnapshot never recovers by itself, so without this one early permission error (such as
 * listening before sign-in finished on a slow network) meant no incoming calls until a refresh.
 */
function listenWithRetry(
  start: (onOk: () => void, onFail: (error: any) => void) => Unsubscribe,
  onError?: (message: string) => void,
): Unsubscribe {
  let unsubscribe: Unsubscribe | null = null;
  let stopped = false;
  let timer: number | undefined;
  let delay = 2000;

  const run = async () => {
    await ensureVideoCallAuth();
    if (stopped) return;
    unsubscribe = start(
      () => {
        delay = 2000;
      },
      error => {
        unsubscribe = null;
        onError?.(error?.message || "Listener failed");
        if (stopped) return;
        if (error?.code === "permission-denied") authReady = null; // Sign in again.
        timer = window.setTimeout(run, delay);
        delay = Math.min(delay * 2, 30_000);
      },
    );
  };
  void run();

  return () => {
    stopped = true;
    window.clearTimeout(timer);
    unsubscribe?.();
  };
}

function callsCollection() {
  ensureFirebaseApp();
  return firebase.firestore().collection("webrtcCalls");
}

function groupCallsCollection() {
  ensureFirebaseApp();
  return firebase.firestore().collection("webrtcGroupCalls");
}

export function makeVideoCallId(myId: string | number, peerId: string | number) {
  const pair = [normalizeId(myId), normalizeId(peerId)].sort().join("__");
  return `call_${pair}_${Date.now()}`;
}

export function makeGroupVideoCallId(channelId: string | number) {
  const chan = normalizeId(channelId);
  return `groupcall_${chan}_${Date.now()}`;
}

export async function createOutgoingVideoCall(opts: {
  caller: any;
  receiver: any;
}) {
  if (isDemoMode) throw new Error(DEMO_CALLS_DISABLED_MESSAGE);
  await ensureVideoCallAuth();
  const caller = serializeParticipant(opts.caller);
  const receiver = serializeParticipant(opts.receiver);
  const callId = makeVideoCallId(caller.id, receiver.id);

  if (!caller.id || !receiver.id) {
    throw new Error("Missing caller or receiver id for video call");
  }

  await callsCollection()
    .doc(callId)
    .set({
      caller,
      receiver,
      callerId: caller.id,
      receiverId: receiver.id,
      participants: [caller.id, receiver.id],
      type: "video",
      status: "ringing",
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

  return { callId, caller, receiver };
}

export async function createOutgoingGroupVideoCall(opts: {
  channelId: string | number;
  channelName?: string;
  caller: any;
  participants: Array<any | string | number>;
}) {
  if (isDemoMode) throw new Error(DEMO_CALLS_DISABLED_MESSAGE);
  await ensureVideoCallAuth();
  const caller = serializeParticipant(opts.caller);
  const channelId = normalizeId(opts.channelId);
  const callId = makeGroupVideoCallId(channelId);

  if (!caller.id || !channelId) {
    throw new Error("Missing caller id or channel id for group video call");
  }

  const participantIds = Array.from(
    new Set(
      (opts.participants || [])
        .map((p: any) => (typeof p === "object" ? normalizeId(p?.id || p?.uid || "") : normalizeId(p)))
        .filter(Boolean),
    ),
  );

  if (!participantIds.includes(caller.id)) participantIds.push(caller.id);

  await groupCallsCollection()
    .doc(callId)
    .set({
      caller,
      callerId: caller.id,
      channelId,
      channelName: String(opts.channelName || "").trim(),
      participants: participantIds,
      type: "video",
      status: "ringing",
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

  // Mark caller as joined immediately.
  await groupCallsCollection()
    .doc(callId)
    .collection("members")
    .doc(caller.id)
    .set(
      {
        state: "joined",
        joinedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    )
    .catch(() => {});

  return { callId, caller, participants: participantIds, channelId };
}

/** The demo has no live calls; it makes its own (demo/incomingCalls.ts, loaded only there). */
function listenForDemoCalls(
  kind: "onDemoCall" | "onDemoGroupCall",
  onIncoming: (call: any) => void,
): Unsubscribe {
  let stop: Unsubscribe | null = null;
  let stopped = false;
  void import("../demo/incomingCalls").then(demo => {
    if (!stopped) stop = demo[kind](onIncoming);
  });
  return () => {
    stopped = true;
    stop?.();
  };
}

export function subscribeToIncomingVideoCalls(
  myId: string | number,
  onIncoming: (call: IncomingVideoCall) => void,
  onError?: (message: string) => void,
) {
  if (isDemoMode) return listenForDemoCalls("onDemoCall", onIncoming);
  const userId = normalizeId(myId);
  if (!userId) return () => {};

  return listenWithRetry((onOk, onFail) =>
    callsCollection()
    .where("receiverId", "==", userId)
    .where("status", "==", "ringing")
    .onSnapshot(
      snapshot => {
        onOk();
        snapshot.docChanges().forEach(change => {
          if (change.type === "removed") return;
          const data: any = change.doc.data();
          if (!data || data.type !== "video") return;
          if (isAbandonedRing(data)) return;
          onIncoming({
            id: change.doc.id,
            callerId: data.callerId,
            receiverId: data.receiverId,
            caller: data.caller || { id: data.callerId },
            receiver: data.receiver,
            status: data.status,
          });
        });
      },
      error => {
        // eslint-disable-next-line no-console
        console.error("[VideoCall] incoming listener failed; retrying", error);
        onFail(error);
      },
    ), onError);
}

export function subscribeToIncomingGroupVideoCalls(
  myId: string | number,
  onIncoming: (call: IncomingGroupVideoCall) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (isDemoMode) return listenForDemoCalls("onDemoGroupCall", onIncoming);
  const userId = normalizeId(myId);
  if (!userId) return () => {};

  return listenWithRetry((onOk, onFail) =>
    groupCallsCollection()
    .where("participants", "array-contains", userId)
    .where("status", "==", "ringing")
    .onSnapshot(
      snapshot => {
        onOk();
        snapshot.docChanges().forEach(change => {
          if (change.type === "removed") return;
          const data: any = change.doc.data();
          if (!data || data.type !== "video") return;
          if (isAbandonedRing(data)) return;
          if (normalizeId(data.callerId) === userId) return; // don't ring caller
          onIncoming({
            id: change.doc.id,
            channelId: normalizeId(data.channelId),
            channelName: String(data.channelName || "").trim() || undefined,
            callerId: normalizeId(data.callerId),
            caller: data.caller || { id: normalizeId(data.callerId) },
            participants: Array.isArray(data.participants) ? data.participants.map(String) : [],
            status: data.status,
          });
        });
      },
      error => {
        // eslint-disable-next-line no-console
        console.error("[GroupVideoCall] incoming listener failed; retrying", error);
        onFail(error);
      },
    ), onError);
}

function formatCallDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function splitDisplayName(displayName: string): { firstName: string; lastName: string } {
  const parts = (displayName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "User", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

/** A call that has said "ringing" for longer than this was abandoned, such as by a closed tab. */
const UNANSWERED_AFTER_MS = 2 * 60 * 1000;

/** A "ringing" call whose caller gave up long ago (closed tab): don't pop it up. */
function isAbandonedRing(data: any) {
  const created = data?.createdAt;
  if (!created || typeof created.toDate !== "function") return false;
  return Date.now() - created.toDate().getTime() > UNANSWERED_AFTER_MS;
}

export function firestoreDocToCallItem(docId: string, data: any, myUserId: string): CallItem | null {
  if (!data) return null;
  if (data.type && data.type !== "video") return null;
  const callerId = normalizeId(data.callerId);
  const receiverId = normalizeId(data.receiverId);
  const isIncoming = receiverId === myUserId;
  const peerId = isIncoming ? callerId : receiverId;
  const peerRaw = isIncoming ? data.caller : data.receiver;
  const peer = peerRaw && typeof peerRaw === "object" ? peerRaw : {};

  let firstName = String((peer as any).firstName || "").trim();
  let lastName = String((peer as any).lastName || "").trim();
  const displayName = String((peer as any).displayName || "").trim();
  if (!firstName && !lastName && displayName) {
    const split = splitDisplayName(displayName);
    firstName = split.firstName;
    lastName = split.lastName;
  }
  if (!firstName && !lastName) {
    firstName = "User";
  }

  const profileImage = String((peer as any).profileImage || (peer as any).photoURL || "").trim();
  const updatedAt = data.updatedAt;
  const createdAt = data.createdAt;
  const ts =
    updatedAt && typeof updatedAt.toDate === "function"
      ? updatedAt.toDate()
      : createdAt && typeof createdAt.toDate === "function"
        ? createdAt.toDate()
        : null;
  const callDate = ts ? ts.toISOString() : new Date().toISOString();

  // Calls store when they connected, and their last update is when they ended.
  const connectedAt =
    data.connectedAt && typeof data.connectedAt.toDate === "function"
      ? data.connectedAt.toDate()
      : null;
  let durationSeconds: number | null =
    typeof data.durationSeconds === "number" && Number.isFinite(data.durationSeconds)
      ? data.durationSeconds
      : null;
  if (durationSeconds === null && connectedAt && ts && data.status === "ended") {
    durationSeconds = Math.max(0, (ts.getTime() - connectedAt.getTime()) / 1000);
  }
  const mayStillConnect =
    !connectedAt &&
    ["ringing", "accepted", "active"].includes(data.status) &&
    (!ts || Date.now() - ts.getTime() < UNANSWERED_AFTER_MS);

  return {
    callId: docId,
    firstName,
    lastName,
    profileImage: profileImage || undefined,
    callDuration: formatCallDuration(durationSeconds),
    isIncomming: isIncoming,
    callDate,
    isGrouped: false,
    hasVideoCall: true,
    peoplesAvailableOnCall: 2,
    peerUserId: peerId,
    wasConnected: mayStillConnect ? undefined : !!connectedAt,
    wasDeclined: data.status === "declined",
  };
}

/**
 * Live list of past video calls for the Calls sidebar (Firestore webrtcCalls).
 * Requires a composite index: participants (array-contains) + updatedAt (desc).
 */
export function subscribeVideoCallHistory(
  myId: string | number,
  onCalls: (calls: CallItem[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (isDemoMode) {
    import("../demo/demoData").then(({ demoCalls }) => onCalls(demoCalls()));
    return () => {};
  }
  const userId = normalizeId(myId);
  if (!userId) return () => {};

  return listenWithRetry((onOk, onFail) =>
    callsCollection()
    .where("participants", "array-contains", userId)
    .orderBy("updatedAt", "desc")
    .limit(50)
    .onSnapshot(
      snapshot => {
        onOk();
        const items: CallItem[] = [];
        snapshot.forEach(doc => {
          const row = firestoreDocToCallItem(doc.id, doc.data(), userId);
          if (row) items.push(row);
        });
        onCalls(items);
      },
      error => {
        // eslint-disable-next-line no-console
        console.error("[VideoCall] history listener failed; retrying", error);
        onFail(error);
      },
    ), onError);
}

/**
 * Someone hung up or declined. `endedBy` counts too: an "accepted" sent at the same moment
 * can replace the status, but never that.
 */
function isCallOver(data: any) {
  return !!data && (["ended", "declined"].includes(data.status) || !!data.endedBy);
}

/**
 * Watches a call that is ringing here, and says when there is nothing left to answer: the
 * caller hung up, or you answered on another device. A group call stays open to join until
 * it ends, because it counts as active from the moment its caller is in it.
 */
export function watchRingingCall(callId: string, isGroup: boolean, onOver: () => void): Unsubscribe {
  if (isDemoMode || !callId) return () => {};
  const calls = isGroup ? groupCallsCollection() : callsCollection();
  return listenWithRetry((onOk, onFail) =>
    calls.doc(callId).onSnapshot(snapshot => {
      onOk();
      const data = snapshot.data();
      if (isCallOver(data) || (!isGroup && !!data?.status && data.status !== "ringing")) onOver();
    }, onFail),
  );
}

export async function declineVideoCall(callId: string, userId?: string | number) {
  if (isDemoMode || !callId) return;
  await ensureVideoCallAuth();
  await callsCollection()
    .doc(callId)
    .set(
      {
        status: "declined",
        endedBy: userId ? normalizeId(userId) : null,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
}

export async function declineGroupVideoCall(callId: string, userId?: string | number) {
  const me = userId ? normalizeId(userId) : "";
  if (isDemoMode || !callId || !me) return;
  await ensureVideoCallAuth();
  await groupCallsCollection()
    .doc(callId)
    .collection("members")
    .doc(me)
    .set(
      {
        state: "declined",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    )
    .catch(() => {});
}

/** Thrown when you hang up while the call is still starting, so the rest of the setup stops. */
class CallClosedError extends Error {}

type GroupMemberState = "ringing" | "joined" | "declined" | "left";

type RemoteStreamUpdate = {
  peerId: string;
  stream: MediaStream;
};

export class WebRtcGroupVideoCallSession {
  private callId: string;
  private myId: string;
  private channelId: string;
  private localVideo: HTMLVideoElement;
  private pcs = new Map<string, RTCPeerConnection>();
  private remoteStreams = new Map<string, MediaStream>();
  private localStream: MediaStream | null = null;
  private unsubscribers: Unsubscribe[] = [];
  private pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
  private closed = false;
  private isCaller = false;

  onStatusChange?: (status: VideoCallStatus) => void;
  onError?: (message: string) => void;
  /** Someone else ended the call for everyone, so its window should close here too. */
  onRemoteEnd?: () => void;
  onRemoteStream?: (update: RemoteStreamUpdate) => void;
  onPeerLeft?: (peerId: string) => void;

  constructor(opts: {
    callId: string;
    myId: string | number;
    channelId: string | number;
    localVideo: HTMLVideoElement;
    onStatusChange?: (status: VideoCallStatus) => void;
    onError?: (message: string) => void;
    onRemoteEnd?: () => void;
    onRemoteStream?: (update: RemoteStreamUpdate) => void;
    onPeerLeft?: (peerId: string) => void;
    isCaller?: boolean;
  }) {
    this.callId = opts.callId;
    this.myId = normalizeId(opts.myId);
    this.channelId = normalizeId(opts.channelId);
    this.localVideo = opts.localVideo;
    this.onStatusChange = opts.onStatusChange;
    this.onError = opts.onError;
    this.onRemoteEnd = opts.onRemoteEnd;
    this.onRemoteStream = opts.onRemoteStream;
    this.onPeerLeft = opts.onPeerLeft;
    this.isCaller = !!opts.isCaller;
  }

  private get callRef() {
    return groupCallsCollection().doc(this.callId);
  }

  private setStatus(status: VideoCallStatus) {
    this.onStatusChange?.(status);
  }

  private setError(message: string) {
    this.setStatus("failed");
    this.onError?.(message);
  }

  private throwIfClosed() {
    if (this.closed) throw new CallClosedError("The call has ended.");
  }

  private async createLocalStream() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera and microphone are not available in this browser");
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
    if (this.closed) {
      stream.getTracks().forEach(track => track.stop());
      this.throwIfClosed();
    }
    this.localStream = stream;
    this.localVideo.srcObject = stream;
    this.localVideo.muted = true;
    await this.localVideo.play().catch(() => {});
    return stream;
  }

  private pairId(peerId: string) {
    const a = [this.myId, peerId].sort()[0];
    const b = [this.myId, peerId].sort()[1];
    return `${a}__${b}`;
  }

  private roleForPeer(peerId: string): { a: string; b: string; iAmA: boolean } {
    const [a, b] = [this.myId, peerId].sort();
    return { a, b, iAmA: this.myId === a };
  }

  private async createPeerConnection(peerId: string) {
    const rtcConfig = await resolveRtcConfiguration();
    this.throwIfClosed();
    const pc = new RTCPeerConnection(rtcConfig);
    const remoteStream = new MediaStream();
    this.remoteStreams.set(peerId, remoteStream);
    this.onRemoteStream?.({ peerId, stream: remoteStream });

    pc.ontrack = event => {
      event.streams[0]?.getTracks().forEach(track => {
        remoteStream.addTrack(track);
      });
    };

    pc.onicecandidate = event => {
      if (!event.candidate) return;
      const { iAmA } = this.roleForPeer(peerId);
      const myCol = iAmA ? "aCandidates" : "bCandidates";
      this.callRef
        .collection("connections")
        .doc(this.pairId(peerId))
        .collection(myCol)
        .add({
          from: this.myId,
          candidate: event.candidate.toJSON(),
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        })
        .catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        this.setStatus("connected");
      }
      if (pc.connectionState === "failed") {
        this.setError("WebRTC connection failed. A TURN server may be required for this network.");
      }
    };

    if (this.localStream) {
      this.localStream.getTracks().forEach(track => pc.addTrack(track, this.localStream!));
    }

    this.pcs.set(peerId, pc);
    return pc;
  }

  private async flushPending(peerId: string) {
    const pc = this.pcs.get(peerId);
    if (!pc?.remoteDescription) return;
    const queued = this.pendingCandidates.get(peerId) || [];
    this.pendingCandidates.set(peerId, []);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn("[GroupVideoCall] failed to add queued ICE candidate", e);
      }
    }
  }

  private listenForPeerCandidates(peerId: string) {
    const { iAmA } = this.roleForPeer(peerId);
    const peerCol = iAmA ? "bCandidates" : "aCandidates";
    const unsubscribe = this.callRef
      .collection("connections")
      .doc(this.pairId(peerId))
      .collection(peerCol)
      .onSnapshot(snapshot => {
        snapshot.docChanges().forEach(async change => {
          if (change.type !== "added") return;
          const data: any = change.doc.data();
          if (!data?.candidate || data.from === this.myId) return;
          const pc = this.pcs.get(peerId);
          if (!pc) return;
          if (!pc.remoteDescription) {
            const existing = this.pendingCandidates.get(peerId) || [];
            existing.push(data.candidate);
            this.pendingCandidates.set(peerId, existing);
            return;
          }
          try {
            await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
          } catch (e) {
            // eslint-disable-next-line no-console
            console.warn("[GroupVideoCall] failed to add ICE candidate", e);
          }
        });
      });
    this.unsubscribers.push(unsubscribe);
  }

  private listenForOfferAnswer(peerId: string) {
    const pairId = this.pairId(peerId);
    const connRef = this.callRef.collection("connections").doc(pairId);
    const { iAmA, a, b } = this.roleForPeer(peerId);
    const isInitiator = iAmA; // "a" initiates to prevent glare

    const unsubscribe = connRef.onSnapshot(async snap => {
      const data: any = snap.data();
      const pc = this.pcs.get(peerId);
      if (!pc) return;

      // Non-initiator waits for offer
      if (!isInitiator && data?.offer && !pc.currentRemoteDescription) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        await this.flushPending(peerId);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await connRef.set(
          {
            a,
            b,
            answer: { type: answer.type, sdp: answer.sdp },
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }

      // Initiator waits for answer after sending offer
      if (isInitiator && data?.answer && !pc.currentRemoteDescription) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
        await this.flushPending(peerId);
      }
    });
    this.unsubscribers.push(unsubscribe);
  }

  private async ensureConnection(peerId: string) {
    if (peerId === this.myId) return;
    if (this.pcs.has(peerId)) return;
    if (!this.localStream) await this.createLocalStream();
    const pc = await this.createPeerConnection(peerId);
    this.listenForPeerCandidates(peerId);
    this.listenForOfferAnswer(peerId);

    const connRef = this.callRef.collection("connections").doc(this.pairId(peerId));
    const { iAmA, a, b } = this.roleForPeer(peerId);
    const isInitiator = iAmA;

    if (isInitiator) {
      const snap = await connRef.get();
      const data: any = snap.data();
      if (!data?.offer) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await connRef.set(
          {
            a,
            b,
            offer: { type: offer.type, sdp: offer.sdp },
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      }
    }
  }

  /** Someone left a call that goes on without them: drop their picture. */
  private removePeer(peerId: string) {
    const pc = this.pcs.get(peerId);
    if (!pc) return;
    this.pcs.delete(peerId);
    pc.close();
    this.remoteStreams.delete(peerId);
    this.pendingCandidates.delete(peerId);
    this.onPeerLeft?.(peerId);
  }

  private listenForMembers() {
    const unsubscribe = this.callRef.collection("members").onSnapshot(snapshot => {
      snapshot.forEach(doc => {
        const peerId = doc.id;
        const data: any = doc.data();
        if (!data || peerId === this.myId) return;
        if (data.state === "left") this.removePeer(peerId);
        if (data.state !== "joined") return;
        this.ensureConnection(peerId).catch(error => {
          // eslint-disable-next-line no-console
          if (!this.closed) console.warn("[GroupVideoCall] could not connect to a member", error);
        });
      });
    });
    this.unsubscribers.push(unsubscribe);
  }

  private endedByOther() {
    if (this.closed) return;
    this.cleanup(true);
    this.onRemoteEnd?.();
  }

  private listenForCallEnd() {
    this.unsubscribers.push(
      listenWithRetry((onOk, onFail) =>
        this.callRef.onSnapshot(snapshot => {
          onOk();
          if (isCallOver(snapshot.data())) this.endedByOther();
        }, onFail),
      ),
    );
  }

  async join() {
    await ensureVideoCallAuth();
    if (!this.myId || !this.callId || !this.channelId) {
      throw new Error("Missing call metadata for group call");
    }
    this.throwIfClosed();
    this.setStatus("connecting");
    this.listenForCallEnd();

    await this.callRef.collection("members").doc(this.myId).set(
      {
        state: "joined" as GroupMemberState,
        joinedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    this.throwIfClosed();
    await this.callRef.set(
      { status: "active", updatedAt: firebase.firestore.FieldValue.serverTimestamp() },
      { merge: true },
    );

    await this.createLocalStream();
    this.listenForMembers();
  }

  setMicrophoneEnabled(enabled: boolean) {
    this.localStream?.getAudioTracks().forEach(track => (track.enabled = enabled));
  }

  setCameraEnabled(enabled: boolean) {
    this.localStream?.getVideoTracks().forEach(track => (track.enabled = enabled));
  }

  async end() {
    if (this.closed) return;
    // Hang up here first; telling the others can take a moment on a slow network.
    this.cleanup(true);
    await ensureVideoCallAuth();
    if (this.isCaller) {
      await this.callRef
        .set(
          { status: "ended", endedBy: this.myId, updatedAt: firebase.firestore.FieldValue.serverTimestamp() },
          { merge: true },
        )
        .catch(() => {});
    }
    await this.callRef
      .collection("members")
      .doc(this.myId)
      .set(
        {
          state: "left",
          leftAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      )
      .catch(() => {});
  }

  cleanup(updateStatus: boolean) {
    this.closed = true;
    this.unsubscribers.forEach(unsub => {
      try {
        unsub();
      } catch {
        // ignore
      }
    });
    this.unsubscribers = [];
    this.pendingCandidates.clear();
    this.pcs.forEach(pc => {
      try {
        pc.close();
      } catch {
        // ignore
      }
    });
    this.pcs.clear();
    this.remoteStreams.forEach(stream => stream.getTracks().forEach(t => t.stop()));
    this.remoteStreams.clear();
    this.localStream?.getTracks().forEach(t => t.stop());
    this.localStream = null;
    this.localVideo.srcObject = null;
    if (updateStatus) this.setStatus("ended");
  }
}

export class WebRtcVideoCallSession {
  private callId: string;
  private myId: string;
  private peerId: string;
  private role: SessionRole;
  private localVideo: HTMLVideoElement;
  private remoteVideo: HTMLVideoElement;
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private unsubscribers: Unsubscribe[] = [];
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private closed = false;
  /** Wall-clock ms when WebRTC reached "connected" (for duration on hangup). */
  private connectedAtMs: number | null = null;
  /** ICE restarts the caller has sent; each offer and answer carries its number. */
  private restartCount = 0;
  private handledOfferRestart = 0;
  private restarting = false;
  private disconnectTimer: number | undefined;
  private giveUpTimer: number | undefined;
  private ringTimer: number | undefined;

  onStatusChange?: (status: VideoCallStatus) => void;
  onError?: (message: string) => void;
  /** The other side hung up or declined, so the window should close here too. */
  onRemoteEnd?: () => void;

  constructor(opts: {
    callId: string;
    myId: string | number;
    peerId: string | number;
    role: SessionRole;
    localVideo: HTMLVideoElement;
    remoteVideo: HTMLVideoElement;
    onStatusChange?: (status: VideoCallStatus) => void;
    onError?: (message: string) => void;
    onRemoteEnd?: () => void;
  }) {
    this.callId = opts.callId;
    this.myId = normalizeId(opts.myId);
    this.peerId = normalizeId(opts.peerId);
    this.role = opts.role;
    this.localVideo = opts.localVideo;
    this.remoteVideo = opts.remoteVideo;
    this.onStatusChange = opts.onStatusChange;
    this.onError = opts.onError;
    this.onRemoteEnd = opts.onRemoteEnd;
  }

  private get callRef() {
    return callsCollection().doc(this.callId);
  }

  private setStatus(status: VideoCallStatus) {
    this.onStatusChange?.(status);
  }

  private setError(message: string) {
    this.setStatus("failed");
    this.onError?.(message);
  }

  private ownCandidatesCollection() {
    return this.role === "caller" ? "callerCandidates" : "receiverCandidates";
  }

  private peerCandidatesCollection() {
    return this.role === "caller" ? "receiverCandidates" : "callerCandidates";
  }

  private throwIfClosed() {
    if (this.closed) throw new CallClosedError("The call has ended.");
  }

  private async createLocalStream() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera and microphone are not available in this browser");
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: ONE_TO_ONE_VIDEO_CONSTRAINTS,
      });
    } catch (error) {
      if ((error as DOMException)?.name !== "OverconstrainedError") throw error;
      // A camera that can't meet the limits: ask for the same size without hard caps.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 360 },
          frameRate: { ideal: 24 },
        },
      });
    }

    if (this.closed) {
      stream.getTracks().forEach(track => track.stop());
      this.throwIfClosed();
    }
    this.localStream = stream;
    this.localVideo.srcObject = stream;
    this.localVideo.muted = true;
    await this.localVideo.play().catch(() => {});
    return stream;
  }

  private async createPeerConnection() {
    const rtcConfig = await resolveRtcConfiguration();
    this.throwIfClosed();
    const pc = new RTCPeerConnection(rtcConfig);
    this.remoteStream = new MediaStream();
    this.remoteVideo.srcObject = this.remoteStream;

    pc.ontrack = event => {
      event.streams[0]?.getTracks().forEach(track => {
        this.remoteStream?.addTrack(track);
      });
      this.remoteVideo.play().catch(() => {});
    };

    pc.onicecandidate = event => {
      if (!event.candidate) return;
      this.callRef.collection(this.ownCandidatesCollection()).add({
        from: this.myId,
        candidate: event.candidate.toJSON(),
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        this.clearRecoveryTimers();
        this.setStatus("connected");
        // Chrome can ignore sender parameters set before negotiation; apply the cap again.
        pc.getSenders().forEach(sender => void capVideoSender(sender));
        if (this.connectedAtMs === null) {
          this.connectedAtMs = Date.now();
          void this.callRef.set(
            {
              connectedAt: firebase.firestore.FieldValue.serverTimestamp(),
              updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
        }
      }
      if (pc.connectionState === "failed") this.recover();
      if (pc.connectionState === "closed" && !this.closed) this.setStatus("ended");
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (state === "connected" || state === "completed") this.clearRecoveryTimers();
      if (state === "disconnected") {
        // Often a short network blip that heals by itself; restart ICE if it doesn't.
        this.setStatus("connecting");
        window.clearTimeout(this.disconnectTimer);
        this.disconnectTimer = window.setTimeout(() => this.recover(), 5000);
      }
      if (state === "failed") this.recover();
    };

    this.pc = pc;
    return pc;
  }

  private async setupPeerConnection() {
    await ensureVideoCallAuth();
    this.throwIfClosed();
    this.setStatus("connecting");
    this.listenForCallEnd();
    const localStream = await this.createLocalStream();
    const pc = await this.createPeerConnection();
    for (const track of localStream.getTracks()) {
      const sender = pc.addTrack(track, localStream);
      if (track.kind === "video") await capVideoSender(sender);
    }
    this.throwIfClosed();
    this.listenForPeerCandidates();
    return pc;
  }

  private async flushPendingCandidates() {
    if (!this.pc?.remoteDescription) return;
    const candidates = [...this.pendingCandidates];
    this.pendingCandidates = [];
    for (const candidate of candidates) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn("[VideoCall] failed to add queued ICE candidate", error);
      }
    }
  }

  private listenForPeerCandidates() {
    const unsubscribe = this.callRef
      .collection(this.peerCandidatesCollection())
      .onSnapshot(snapshot => {
        snapshot.docChanges().forEach(async change => {
          if (change.type !== "added") return;
          const data: any = change.doc.data();
          if (!data?.candidate || data.from === this.myId) return;

          if (!this.pc?.remoteDescription) {
            this.pendingCandidates.push(data.candidate);
            return;
          }

          try {
            await this.pc.addIceCandidate(new RTCIceCandidate(data.candidate));
          } catch {
            // After an ICE restart, a new candidate can arrive before the new description.
            // Keep it and add it once that description is set.
            this.pendingCandidates.push(data.candidate);
          }
        });
      });
    this.unsubscribers.push(unsubscribe);
  }

  private endedByOther() {
    if (this.closed) return;
    this.cleanup(true);
    this.onRemoteEnd?.();
  }

  private listenForCallEnd() {
    this.unsubscribers.push(
      listenWithRetry((onOk, onFail) =>
        this.callRef.onSnapshot(snapshot => {
          onOk();
          if (isCallOver(snapshot.data())) this.endedByOther();
        }, onFail),
      ),
    );
  }

  async startOutgoing() {
    try {
      const pc = await this.setupPeerConnection();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.throwIfClosed();
      await this.callRef.set(
        {
          offer: {
            type: offer.type,
            sdp: offer.sdp,
          },
          // No status here: it already says "ringing", and may say "declined" by now.
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      this.throwIfClosed();
      this.setStatus("ringing");

      // Nobody answered: stop ringing instead of waiting forever.
      this.ringTimer = window.setTimeout(() => {
        if (this.closed || this.pc?.remoteDescription) return;
        this.setError("No answer. They may be offline or on a slow connection.");
        void this.end();
      }, RING_TIMEOUT_MS);

      const unsubscribe = this.callRef.onSnapshot(async snapshot => {
        const data: any = snapshot.data();
        if (!data?.answer) return;
        // Only the answer to the newest offer (first offer, or the latest ICE restart).
        if (Number(data.answerRestart || 0) !== this.restartCount) return;
        if (pc.signalingState !== "have-local-offer") return;
        window.clearTimeout(this.ringTimer);
        if (pc.connectionState !== "connected") this.setStatus("connecting");
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
          await this.flushPendingCandidates();
        } catch (error) {
          // eslint-disable-next-line no-console
          console.warn("[VideoCall] could not apply answer", error);
        }
      });
      this.unsubscribers.push(unsubscribe);
    } catch (error: any) {
      if (this.closed) return; // Hung up while it was starting.
      this.setError(error?.message || "Unable to start video call");
      await this.end();
    }
  }

  async acceptIncoming() {
    try {
      const pc = await this.setupPeerConnection();
      // The popup can show before the caller's offer is written (their camera is still
      // starting, or their network is slow), so wait for it rather than failing.
      const data = await this.waitForOffer();
      this.throwIfClosed();
      this.handledOfferRestart = Number(data.offerRestart || 0);

      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      await this.flushPendingCandidates();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.throwIfClosed();
      await this.callRef.set(
        {
          answer: {
            type: answer.type,
            sdp: answer.sdp,
          },
          answerRestart: this.handledOfferRestart,
          status: "accepted",
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      this.throwIfClosed();
      this.listenForRestartOffers();
    } catch (error: any) {
      if (this.closed) return; // Hung up while it was starting.
      this.setError(error?.message || "Unable to accept video call");
      await this.end();
    }
  }

  /** Resolves with the call document once it has an offer; rejects if the call ends first. */
  private waitForOffer(): Promise<any> {
    return new Promise((resolve, reject) => {
      let unsubscribe: Unsubscribe = () => {};
      const timer = window.setTimeout(() => {
        unsubscribe();
        reject(new Error("The caller's connection is too slow. Please try again."));
      }, OFFER_WAIT_MS);
      unsubscribe = this.callRef.onSnapshot(
        snapshot => {
          const data: any = snapshot.data();
          if (data?.offer && !isCallOver(data)) {
            window.clearTimeout(timer);
            unsubscribe();
            resolve(data);
          } else if (!data || isCallOver(data)) {
            window.clearTimeout(timer);
            unsubscribe();
            this.endedByOther(); // May hear about it before listenForCallEnd does.
            reject(new CallClosedError("The call has ended."));
          }
        },
        error => {
          window.clearTimeout(timer);
          reject(error);
        },
      );
    });
  }

  /** Receiver: answers each new offer the caller sends when it restarts ICE. */
  private listenForRestartOffers() {
    const unsubscribe = this.callRef.onSnapshot(async snapshot => {
      const data: any = snapshot.data();
      const pc = this.pc;
      const restart = Number(data?.offerRestart || 0);
      if (!pc || !data?.offer || restart <= this.handledOfferRestart) return;
      this.handledOfferRestart = restart;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        await this.flushPendingCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.callRef.set(
          {
            answer: { type: answer.type, sdp: answer.sdp },
            answerRestart: restart,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn("[VideoCall] could not answer ICE restart", error);
      }
    });
    this.unsubscribers.push(unsubscribe);
  }

  /**
   * The connection dropped or never got through. The caller restarts ICE (new network
   * paths, e.g. after switching Wi-Fi to mobile data) a few times; the receiver waits for
   * that. The call only fails if nothing works.
   */
  private recover() {
    if (this.closed || !this.pc) return;
    this.setStatus("connecting");
    if (!this.giveUpTimer) {
      this.giveUpTimer = window.setTimeout(() => {
        if (this.closed || this.pc?.connectionState === "connected") return;
        this.setError(
          "Could not connect. The network may be too slow, or block direct calls (a TURN relay server is needed).",
        );
        void this.end();
      }, RECOVER_GIVE_UP_MS);
    }
    if (this.role === "caller" && this.restartCount < MAX_ICE_RESTARTS) void this.restartIce();
  }

  private async restartIce() {
    const pc = this.pc;
    if (!pc || this.closed || this.restarting) return;
    if (pc.signalingState !== "stable") return; // Still waiting for an answer.
    this.restarting = true;
    try {
      this.restartCount += 1;
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      this.throwIfClosed();
      await this.callRef.set(
        {
          offer: { type: offer.type, sdp: offer.sdp },
          offerRestart: this.restartCount,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("[VideoCall] ICE restart failed", error);
    } finally {
      this.restarting = false;
    }
  }

  private clearRecoveryTimers() {
    window.clearTimeout(this.disconnectTimer);
    window.clearTimeout(this.giveUpTimer);
    this.disconnectTimer = undefined;
    this.giveUpTimer = undefined;
  }

  setMicrophoneEnabled(enabled: boolean) {
    this.localStream
      ?.getAudioTracks()
      .forEach(track => {
        track.enabled = enabled;
      });
  }

  setCameraEnabled(enabled: boolean) {
    this.localStream
      ?.getVideoTracks()
      .forEach(track => {
        track.enabled = enabled;
      });
  }

  async end() {
    if (this.closed) return;
    const durationSeconds =
      this.connectedAtMs !== null
        ? Math.max(0, Math.floor((Date.now() - this.connectedAtMs) / 1000))
        : undefined;
    // Hang up here first; telling the other side can take a moment on a slow network.
    this.cleanup(true);
    await this.callRef
      .set(
        {
          status: "ended",
          endedBy: this.myId,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          ...(durationSeconds !== undefined ? { durationSeconds } : {}),
        },
        { merge: true },
      )
      .catch(() => {});
  }

  cleanup(updateStatus: boolean) {
    this.closed = true;
    this.unsubscribers.forEach(unsubscribe => {
      try {
        unsubscribe();
      } catch {
        // ignore cleanup failures
      }
    });
    this.unsubscribers = [];
    this.pendingCandidates = [];
    this.clearRecoveryTimers();
    window.clearTimeout(this.ringTimer);
    this.localStream?.getTracks().forEach(track => track.stop());
    this.remoteStream?.getTracks().forEach(track => track.stop());
    this.localVideo.srcObject = null;
    this.remoteVideo.srcObject = null;
    this.pc?.close();
    this.pc = null;
    this.localStream = null;
    this.remoteStream = null;
    if (updateStatus) this.setStatus("ended");
  }
}
