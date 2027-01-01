import React, { useEffect, useMemo, useState } from "react";
import { format, isThisYear, isToday, isYesterday } from "date-fns";
import { CircleAlert, PhoneMissed, Search, SearchX, Video, X } from "lucide-react";
import { createSelector } from "reselect";

import { useProfile, useRedux } from "../../../hooks";
import AppSimpleBar from "../../../components/AppSimpleBar";
import StatusBot, { statusLook } from "../../../components/StatusBot";
import VideoCallModal from "../../../components/VideoCallModal";
import Call, { CallRow, describeCall, isMissedCall, nameOf } from "./Call";
import { subscribeVideoCallHistory } from "../../../helpers/webrtc_video_call";
import { STATUS_TYPES, TABS } from "../../../constants";
import {
  changeSelectedChat,
  changeTab,
  getChatUserConversations,
  getChatUserDetails,
  readConversation,
} from "../../../redux/actions";
import { CallItem } from "../../../data/calls";

type Filter = "all" | "missed" | "incoming" | "outgoing";

const FILTERS: { key: Filter; label: string; test: (call: CallItem) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "missed", label: "Missed", test: isMissedCall },
  { key: "incoming", label: "Incoming", test: call => call.isIncomming },
  { key: "outgoing", label: "Outgoing", test: call => !call.isIncomming },
];

const EMPTY_TEXT: Record<Filter, { title: string; body: string }> = {
  all: { title: "No calls yet", body: "Search for a friend above to start one." },
  missed: { title: "No missed calls", body: "You've answered everything." },
  incoming: { title: "No incoming calls", body: "Calls from friends show up here." },
  outgoing: { title: "No outgoing calls", body: "Calls you make show up here." },
};

const selectFriends = createSelector(
  (state: any) => state.Chats.favourites,
  (state: any) => state.Chats.directMessages,
  (state: any) => state.Chats.archiveContacts,
  (favourites, directMessages, archived): any[] =>
    Array.from(
      new Map(
        [...(favourites || []), ...(directMessages || []), ...(archived || [])].map((friend: any) => [
          String(friend.id),
          friend,
        ]),
      ).values(),
    ),
);

const dayLabel = (time: string) => {
  const date = new Date(time);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, isThisYear(date) ? "EEEE, MMM d" : "MMM d, yyyy");
};

const Index = () => {
  const { dispatch, useAppSelector } = useRedux();
  const friends = useAppSelector(selectFriends);
  const { userProfile } = useProfile();
  const currentUserId = userProfile?.id || userProfile?.uid || "";

  const [callsList, setCallsList] = useState<CallItem[]>([]);
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [callingUser, setCallingUser] = useState<any>(null);

  useEffect(() => {
    if (!currentUserId) {
      setCallsList([]);
      setIsLoading(false);
      return undefined;
    }
    setIsLoading(true);
    setHasError(false);
    return subscribeVideoCallHistory(
      currentUserId,
      calls => {
        setCallsList(calls);
        setIsLoading(false);
      },
      message => {
        // The cause, such as a missing Firestore index, is for the developer's console.
        // eslint-disable-next-line no-console
        console.error("[Calls] Could not load call history:", message);
        setHasError(true);
        setIsLoading(false);
      },
    );
  }, [currentUserId]);

  const missedCount = callsList.filter(isMissedCall).length;
  const search = query.trim().toLowerCase();
  const days = useMemo(() => {
    const { test } = FILTERS.find(item => item.key === filter)!;
    const byDay: { label: string; rows: CallItem[][] }[] = [];
    callsList
      .filter(call => test(call) && nameOf(call).toLowerCase().includes(search))
      .sort((a, b) => new Date(b.callDate).getTime() - new Date(a.callDate).getTime())
      .forEach(call => {
        const label = dayLabel(call.callDate);
        let day = byDay[byDay.length - 1];
        if (day?.label !== label) {
          day = { label, rows: [] };
          byDay.push(day);
        }
        // Calls in a row with the same person that went the same way share a line.
        const last = day.rows[day.rows.length - 1];
        const isRepeat =
          last &&
          !!call.peerUserId &&
          last[0].peerUserId === call.peerUserId &&
          describeCall(last[0]).label === describeCall(call).label;
        if (isRepeat) last.push(call);
        else day.rows.push([call]);
      });
    return byDay;
  }, [callsList, filter, search]);

  const statusById = new Map(friends.map(friend => [String(friend.id), friend.status as string | undefined]));
  const available = friends.filter(friend => friend.status === STATUS_TYPES.ACTIVE);
  const people = search ? friends.filter(friend => nameOf(friend).toLowerCase().includes(search)) : [];

  const openChat = (id?: string | number) => {
    if (!id) return;
    dispatch(changeTab(TABS.CHAT));
    dispatch(getChatUserDetails(id));
    dispatch(readConversation(id));
    dispatch(getChatUserConversations(id));
    dispatch(changeSelectedChat(Number(id) || id));
  };

  const startCall = (
    id: string | number | undefined,
    person: { firstName: string; lastName: string; profileImage?: string },
  ) => {
    if (!id) return;
    setCallingUser({
      id,
      firstName: person.firstName,
      lastName: person.lastName,
      displayName: nameOf(person) || "User",
      profileImage: person.profileImage,
    });
  };

  return (
    <div className="om-calls">
      <header className="om-panel-head">
        <h2 className="om-panel-head__title">Calls</h2>
      </header>
      <div className="om-chats__tools">
        <label className="om-chats__search">
          <Search size={14} aria-hidden />
          <span className="visually-hidden">Search calls and friends</span>
          <input
            type="search"
            placeholder="Search or call a friend…"
            value={query}
            onChange={event => setQuery(event.target.value)}
            autoComplete="off"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
        </label>
      </div>
      <div className="om-chats__bar">
        <div className="om-chats__tabs" role="group" aria-label="Show calls">
          {FILTERS.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
              {key === "missed" && missedCount > 0 && <span>{missedCount}</span>}
            </button>
          ))}
        </div>
      </div>

      <AppSimpleBar className="om-chats__scroll">
        {!search && filter === "all" && available.length > 0 && (
          <section className="om-calls__now" aria-label="Available now">
            <h5 className="om-chats__label">Available now</h5>
            <ul>
              {available.map(friend => (
                <li key={friend.id}>
                  <button
                    type="button"
                    className="om-calls__face"
                    aria-label={`Video call ${nameOf(friend)}`}
                    title={`Video call ${nameOf(friend)}`}
                    onClick={() => startCall(friend.id, friend)}
                  >
                    <span className="om-calls__photo">
                      {friend.profileImage ? (
                        <img src={friend.profileImage} alt="" referrerPolicy="no-referrer" />
                      ) : (
                        nameOf(friend).charAt(0).toUpperCase()
                      )}
                      <span className="om-calls__cam" aria-hidden>
                        <Video size={18} />
                      </span>
                      <StatusBot status={friend.status} isDecorative />
                    </span>
                    <span className="om-calls__first">{friend.firstName}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {people.length > 0 && (
          <section className="om-chats__section">
            <h5 className="om-chats__label">Friends</h5>
            <ul className="om-chats__list">
              {people.map(friend => (
                <CallRow
                  key={friend.id}
                  person={friend}
                  status={friend.status}
                  canCall
                  onOpenChat={() => openChat(friend.id)}
                  onCall={() => startCall(friend.id, friend)}
                >
                  {statusLook(friend.status).label}
                </CallRow>
              ))}
            </ul>
          </section>
        )}

        {isLoading && (
          <div aria-label="Loading call history" role="status">
            {[0, 1, 2, 3].map(key => (
              <div key={key} className="om-calls__skeleton">
                <i />
                <span>
                  <b />
                  <b />
                </span>
              </div>
            ))}
          </div>
        )}
        {!isLoading && hasError && (
          <div className="om-calls__empty is-error" role="alert">
            <CircleAlert size={22} strokeWidth={1.5} aria-hidden />
            <strong>Could not load your calls</strong>
            Please try again in a little while.
          </div>
        )}
        {!isLoading && !hasError && days.length === 0 && !people.length && (
          <div className="om-calls__empty">
            {search ? (
              <>
                <SearchX size={22} strokeWidth={1.5} aria-hidden />
                <strong>No results</strong>
                No calls or friends match “{query.trim()}”.
              </>
            ) : (
              <>
                {filter === "missed" ? (
                  <PhoneMissed size={22} strokeWidth={1.5} aria-hidden />
                ) : (
                  <Video size={22} strokeWidth={1.5} aria-hidden />
                )}
                <strong>{EMPTY_TEXT[filter].title}</strong>
                {EMPTY_TEXT[filter].body}
              </>
            )}
          </div>
        )}
        {!isLoading &&
          !hasError &&
          days.map(day => (
            <section key={day.label} className="om-chats__section">
              <h5 className="om-chats__label">{day.label}</h5>
              <ul className="om-chats__list">
                {day.rows.map(calls => (
                  <Call
                    key={String(calls[0].callId)}
                    calls={calls}
                    status={statusById.get(String(calls[0].peerUserId))}
                    onOpenChat={call => openChat(call.peerUserId)}
                    onCall={call => startCall(call.peerUserId, call)}
                  />
                ))}
              </ul>
            </section>
          ))}
      </AppSimpleBar>

      {callingUser && (
        <VideoCallModal
          isOpen
          onClose={() => setCallingUser(null)}
          user={callingUser}
          currentUser={userProfile}
          direction="outgoing"
        />
      )}
    </div>
  );
};

export default Index;
