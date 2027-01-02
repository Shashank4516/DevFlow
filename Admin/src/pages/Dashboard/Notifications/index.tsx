import React, { useMemo, useState } from "react";
import classnames from "classnames";
import { isToday, isYesterday } from "date-fns";
import { Bell, Check, CheckCheck, Video } from "lucide-react";
import { useDispatch } from "react-redux";

import AppSimpleBar from "../../../components/AppSimpleBar";
import ProfileButton from "../../../components/ProfileButton";
import { SkeletonRows } from "../../../components/Skeleton";
import VideoCallModal from "../../../components/VideoCallModal";
import { TABS } from "../../../constants";
import { useFriendRequests } from "../../../contexts/FriendRequestsContext";
import {
  NotificationItem,
  useNotifications,
} from "../../../contexts/NotificationsContext";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../helpers/notifications";
import { shortTime } from "../../../helpers/shortTime";
import { useProfile } from "../../../hooks";
import {
  changeSelectedChat,
  changeTab,
  getChannelDetails,
  getChatUserConversations,
  getChatUserDetails,
  getDirectMessages,
  readConversation,
} from "../../../redux/actions";
import { setStackProjectId } from "../../../redux/layout/actions";
import { StatusIcon } from "../Stack/StatusIcon";
import { requestOpenTask } from "../Stack/stackEvents";
import { NotificationIcon } from "./NotificationIcon";

const BACKEND = (import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "");

type Filter = "all" | "unread" | "requests";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "requests", label: "Requests" },
];

const EMPTY_TEXT: Record<Filter, { title: string; body: string }> = {
  all: { title: "You're all caught up", body: "New activity will show up here." },
  unread: { title: "Nothing unread", body: "You've seen everything so far." },
  requests: { title: "No requests", body: "Friend requests will show up here." },
};

/** The API sends a task's status by name; the status circle goes by column id. */
const STATUS_IDS: Record<string, string> = {
  "To Do": "todo",
  "In Progress": "inprogress",
  Review: "review",
  Complete: "complete",
};

/** Days rather than "New" and "Earlier", so a row stays where it is once it's read. */
const dayOf = (time?: string) => {
  if (!time || isToday(new Date(time))) return "Today";
  return isYesterday(new Date(time)) ? "Yesterday" : "Earlier";
};

/** What each row says: a short title, who did what, and the words themselves if there are any. */
const describe = (item: NotificationItem, myName: string) => {
  const { actor, task, commit, quote, text } = item;
  if (!task) {
    // A mention usually opens with your own name, which says nothing new here.
    const mention = `@${myName} `;
    const detail = myName && quote?.startsWith(mention) ? quote.slice(mention.length) : quote;
    return { title: actor.name, meta: text, detail };
  }
  return {
    title: task.title,
    // First name only: the line also has to fit the task's id and status.
    meta: `${actor.name.split(" ")[0]} ${text.replace(/ a task$/, "")}`,
    // The task is already named above, so "DF-106: " isn't repeated.
    detail: commit ? commit.message.replace(new RegExp(`^${task.code}\\s*[:-]?\\s*`, "i"), "") : quote,
  };
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "?";

const Notifications = () => {
  const dispatch = useDispatch();
  const { userProfile } = useProfile();
  const { removeRequest } = useFriendRequests();
  const { items, unreadCount, isLoading, markRead, markAllRead } = useNotifications();
  const myName = `${userProfile?.firstName || ""} ${userProfile?.lastName || ""}`.trim();
  const [filter, setFilter] = useState<Filter>("all");
  const [actingId, setActingId] = useState<number | null>(null);
  const [callingUser, setCallingUser] = useState<any>(null);

  const shown = useMemo(() => {
    if (filter === "unread") return items.filter(item => !item.isRead);
    if (filter === "requests") return items.filter(item => item.type === "friend_request");
    return items;
  }, [items, filter]);
  const groups = ["Today", "Yesterday", "Earlier"]
    .map(day => ({ day, rows: shown.filter(item => dayOf(item.time) === day) }))
    .filter(group => group.rows.length > 0);
  const counts: Record<Filter, number> = {
    all: 0,
    unread: unreadCount,
    requests: items.filter(item => item.type === "friend_request").length,
  };

  const openChat = (userId: number) => {
    dispatch(changeTab(TABS.CHAT));
    dispatch(getChatUserDetails(userId));
    dispatch(readConversation(userId));
    dispatch(getChatUserConversations(userId));
    dispatch(changeSelectedChat(userId));
  };

  const openProject = (item: NotificationItem) => {
    if (item.projectId != null) {
      const taskId = item.task ? item.task.code.replace("DF-", "") : null;
      // A mention without a task was written beside the board.
      if (taskId || item.type === "mention") requestOpenTask(item.projectId, taskId, item.type === "mention");
      dispatch(setStackProjectId(item.projectId));
    }
    dispatch(changeTab(TABS.STACK));
  };

  const onOpen = (item: NotificationItem) => {
    markRead(item.id);
    switch (item.type) {
      case "missed_call":
        openChat(item.actor.id);
        break;
      case "mention":
      case "channel_added":
        if (item.channelId) {
          dispatch(changeTab(TABS.CHAT));
          dispatch(getChannelDetails(item.channelId));
          dispatch(changeSelectedChat(item.channelId));
        } else if (item.type === "mention" && item.projectId != null) {
          openProject(item); // A comment on a task or its board.
        }
        break;
      case "task_assigned":
      case "review_requested":
      case "project_added":
        openProject(item);
        break;
      case "github_push":
        dispatch(changeTab(TABS.GITHUB));
        break;
      default:
        break; // A friend request is answered with its own buttons.
    }
  };

  const respond = async (item: NotificationItem, action: "accept" | "reject") => {
    if (item.requestId == null) return;
    setActingId(item.requestId);
    try {
      const res = await fetch(`${BACKEND}/api/friends/respond.php`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: item.requestId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showErrorNotification((data as { error?: string })?.error || "Could not update the request.");
        return;
      }
      removeRequest(item.requestId);
      if (action === "accept") dispatch(getDirectMessages());
      showSuccessNotification(
        action === "accept"
          ? `You and ${item.actor.name} are friends now.`
          : "Friend request declined.",
      );
    } catch {
      showErrorNotification("Network error while updating the request.");
    } finally {
      setActingId(null);
    }
  };

  const renderItem = (item: NotificationItem) => {
    const { title, meta, detail } = describe(item, myName);
    const isRequest = item.type === "friend_request";
    const body = (
      <>
        <span className="om-notif__avatar">
          {item.actor.image ? (
            <img src={item.actor.image} alt="" referrerPolicy="no-referrer" />
          ) : (
            <span className="om-notif__initials">{initialsOf(item.actor.name)}</span>
          )}
        </span>
        <span className="om-notif__content">
          <span className="om-notif__line">
            <span className="om-notif__title">{title}</span>
            {item.time && <time dateTime={item.time}>{shortTime(item.time)}</time>}
          </span>
          <span className="om-notif__line is-centered">
            <NotificationIcon type={item.type} />
            <span className="om-notif__meta">{meta}</span>
            {item.task && (
              <span className="om-notif__task" title={item.task.status}>
                {item.task.code}
                <StatusIcon status={STATUS_IDS[item.task.status] ?? "todo"} size={16} isStill />
                <span className="visually-hidden">{item.task.status}</span>
              </span>
            )}
          </span>
          {detail && <span className="om-notif__detail">{detail}</span>}
        </span>
        {!item.isRead && <span className="visually-hidden">Unread</span>}
      </>
    );
    return (
      <li key={item.id} className={classnames("om-notif__item", { "is-unread": !item.isRead })}>
        {isRequest ? (
          <div className="om-notif__row">{body}</div>
        ) : (
          <button type="button" className="om-notif__row" onClick={() => onOpen(item)}>
            {body}
          </button>
        )}
        {!item.isRead && (
          <button
            type="button"
            className="om-notif__read"
            aria-label={`Mark as read: ${title}`}
            title="Mark as read"
            onClick={() => markRead(item.id)}
          >
            <Check size={15} aria-hidden="true" />
          </button>
        )}
        {isRequest && (
          <div className="om-notif__actions">
            <button
              type="button"
              className="is-primary"
              disabled={actingId === item.requestId}
              onClick={() => respond(item, "accept")}
            >
              Accept
            </button>
            <button
              type="button"
              disabled={actingId === item.requestId}
              onClick={() => respond(item, "reject")}
            >
              Decline
            </button>
          </div>
        )}
        {item.type === "missed_call" && (
          <div className="om-notif__actions">
            <button
              type="button"
              onClick={() => {
                markRead(item.id);
                const [firstName, ...rest] = item.actor.name.split(" ");
                setCallingUser({
                  id: item.actor.id,
                  firstName,
                  lastName: rest.join(" "),
                  profileImage: item.actor.image,
                });
              }}
            >
              <Video size={15} strokeWidth={1.75} aria-hidden="true" /> Call back
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="om-notif">
      <header className="om-panel-head">
        <h2 className="om-panel-head__title">Notifications</h2>
        <button
          type="button"
          className="om-notif__mark-all"
          disabled={unreadCount === 0}
          onClick={markAllRead}
        >
          <CheckCheck size={15} strokeWidth={1.75} aria-hidden="true" />
          Mark all read
        </button>
        <ProfileButton />
      </header>
      <div className="om-notif__filters" role="group" aria-label="Show notifications">
        {FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
            {counts[key] > 0 && <span>{counts[key]}</span>}
          </button>
        ))}
      </div>
      <AppSimpleBar className="om-notif__list">
        {isLoading && shown.length === 0 && <SkeletonRows label="Loading notifications" />}
        {!isLoading && shown.length === 0 && (
          <div className="om-notif__empty">
            <Bell size={22} strokeWidth={1.5} aria-hidden="true" />
            <strong>{EMPTY_TEXT[filter].title}</strong>
            {EMPTY_TEXT[filter].body}
          </div>
        )}
        {groups.map(({ day, rows }) => (
          <section key={day} aria-label={day}>
            <h3 className="om-notif__day">{day}</h3>
            <ul>{rows.map(renderItem)}</ul>
          </section>
        ))}
      </AppSimpleBar>
      {callingUser && (
        <VideoCallModal
          isOpen={!!callingUser}
          onClose={() => setCallingUser(null)}
          user={callingUser}
          currentUser={userProfile}
          direction="outgoing"
        />
      )}
    </div>
  );
};

export default Notifications;
