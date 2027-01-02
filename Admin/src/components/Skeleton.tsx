import React from "react";

import Logo from "./Logo";

/*
 * What a screen looks like before its data is here. The shapes use the classes of the real
 * rows, cards and headers, so nothing moves when the content takes their place.
 */

interface BoneProps {
  /** A number is in pixels. */
  w?: number | string;
  h?: number;
  /** For photos. */
  isRound?: boolean;
}

/** One grey bar or circle. */
export const Bone = ({ w = "100%", h = 10, isRound }: BoneProps) => (
  <span className="om-bone" style={{ width: w, height: h, borderRadius: isRound ? "50%" : undefined }} />
);

/** Groups bones: read out once as "Loading …", and hidden for the first moment (see _skeleton.scss). */
export const Skeleton = ({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) => (
  <div className={`om-skeleton ${className}`} role="status">
    <span className="visually-hidden">{label}</span>
    <div aria-hidden>{children}</div>
  </div>
);

const times = (count: number) => Array.from({ length: count }, (_, i) => i);
/** Uneven widths, so that the rows look like text. */
const NAMES = [46, 34, 52, 40, 30, 48, 36];
const TEXTS = [78, 62, 84, 55, 72, 66, 80];

const Rows = ({ rows }: { rows: number }) => (
  <>
    {times(rows).map(i => (
      <div key={i} className="om-chatrow">
        <div className="om-chatrow__main">
          <Bone w={34} h={34} isRound />
          <span className="om-chatrow__text">
            <span className="om-chatrow__line">
              <Bone w={`${NAMES[i % 7]}%`} />
              <span className="om-chatrow__time">
                <Bone w={36} h={8} />
              </span>
            </span>
            <span className="om-chatrow__line">
              <Bone w={`${TEXTS[i % 7]}%`} h={8} />
            </span>
          </span>
        </div>
      </div>
    ))}
  </>
);

/** A list of people, chats, calls or notifications. */
export const SkeletonRows = ({ label, rows = 6 }: { label: string; rows?: number }) => (
  <Skeleton label={label} className="om-skeleton--rows">
    <Rows rows={rows} />
  </Skeleton>
);

const MESSAGES = [[64], [38, 52], [71], [44], [58, 30], [49]];

const Messages = ({ count = MESSAGES.length }: { count?: number }) => (
  <>
    {MESSAGES.slice(0, count).map((lines, i) => (
      <div key={i} className="om-msg is-start">
        <div className="om-msg__row">
          <div className="om-msg__gutter">
            <Bone w={32} h={32} isRound />
          </div>
          <div className="om-msg__body">
            <Bone w={96 + (i % 3) * 22} />
            {lines.map(width => (
              <Bone key={width} w={`${width}%`} />
            ))}
          </div>
        </div>
      </div>
    ))}
  </>
);

/** The messages of a chat. */
export const SkeletonMessages = ({ count }: { count?: number }) => (
  <Skeleton label="Loading messages" className="om-skeleton--messages">
    <Messages count={count} />
  </Skeleton>
);

/** Who the chat is with, in its header. */
export const SkeletonWho = () => (
  <Skeleton label="Loading chat" className="om-skeleton--who">
    <Bone w={32} h={32} isRound />
    <span>
      <Bone w={124} />
      <Bone w={72} h={8} />
    </span>
  </Skeleton>
);

const Chat = () => (
  <div className="om-skeleton__chat">
    <div className="om-skeleton__head">
      <Bone w={32} h={32} isRound />
      <span>
        <Bone w={124} />
        <Bone w={72} h={8} />
      </span>
    </div>
    <div className="om-skeleton__thread">
      <Messages />
    </div>
    <div className="om-skeleton__composer" />
  </div>
);

/** A whole chat: header, messages and message box. */
export const SkeletonChat = () => (
  <Skeleton label="Loading chat" className="om-skeleton--fill">
    <Chat />
  </Skeleton>
);

/** The details panel next to a chat. It lies on top of the old details until the new ones are here. */
export const SkeletonDetails = () => (
  <Skeleton label="Loading details" className="om-skeleton--cover">
    <div className="om-panel-head" />
    <div className="om-skeleton__person">
      <Bone w={64} h={64} isRound />
      <Bone w={132} h={12} />
      <Bone w={92} h={8} />
    </div>
    {[3, 2].map(rows => (
      <div key={rows} className="om-skeleton__facts">
        <Bone w={104} />
        {times(rows).map(i => (
          <div key={i}>
            <Bone w={16} h={16} />
            <Bone w={`${TEXTS[i]}%`} h={8} />
          </div>
        ))}
      </div>
    ))}
  </Skeleton>
);

/** The profile's cards. */
export const SkeletonProfile = () => (
  <Skeleton label="Loading profile">
    <div className="om-bento">
      <div className="om-tile om-tile--me">
        <Bone w={88} h={88} isRound />
        <Bone w="62%" h={24} />
        <Bone w="38%" h={12} />
      </div>
      {["om-tile--wide", "", "", "", "", "om-tile--wide", "om-tile--wide"].map((kind, i) => (
        <div key={i} className={`om-tile ${kind}`}>
          <Bone w={84} />
          <Bone w={`${TEXTS[i]}%`} />
          <Bone w={`${NAMES[i]}%`} />
        </div>
      ))}
    </div>
  </Skeleton>
);

/** Kanban cards in one column. */
export const SkeletonCards = ({ count }: { count: number }) => (
  <Skeleton label="Loading tasks" className="om-skeleton--cards">
    {times(count).map(i => (
      <div key={i} className="tm-card">
        <div className="om-skeleton__between">
          <Bone w={44} h={8} />
          <Bone w={20} h={20} isRound />
        </div>
        <Bone w={`${TEXTS[i]}%`} />
        <Bone w={`${NAMES[i]}%`} />
        <div className="om-skeleton__chips">
          <Bone w={46} h={18} />
          <Bone w={58} h={18} />
        </div>
      </div>
    ))}
  </Skeleton>
);

/** GitHub's lists: repositories, commits and files. */
export const SkeletonTable = ({ label = "Loading", rows = 9, isRepos }: { label?: string; rows?: number; isRepos?: boolean }) => (
  <Skeleton label={label}>
    <div className="gh-group om-skeleton__group">
      <Bone w={92} />
    </div>
    {times(rows).map(i => (
      <div key={i} className={isRepos ? "gh-row gh-row--repo" : "gh-row"}>
        <div className="gh-row__main">
          <Bone w={isRepos ? 30 : 20} h={isRepos ? 30 : 20} isRound />
          <Bone w={`${TEXTS[i % 7] / 2}%`} />
          <span className="om-skeleton__end">
            <Bone w={64} h={8} />
          </span>
        </div>
      </div>
    ))}
  </Skeleton>
);

/** What a commit changed: its title, the files, and their lines. */
export const SkeletonDiff = () => (
  <Skeleton label="Loading changes" className="om-skeleton--diff">
    <div className="gh-changes__head">
      <Bone w={32} h={32} isRound />
      <div className="gh-changes__about">
        <Bone w={280} h={12} />
        <Bone w={180} h={8} />
      </div>
    </div>
    <div className="gh-changes__split">
      <div className="gh-files">
        {times(4).map(i => (
          <Bone key={i} w={`${TEXTS[i]}%`} />
        ))}
      </div>
      <div className="gh-pane">
        <div className="gh-pane__cards">
          {[7, 4].map(lines => (
            <div key={lines} className="gh-diff">
              <div className="gh-diff__head">
                <Bone w={150} />
              </div>
              <div className="om-skeleton__code">
                {times(lines).map(i => (
                  <Bone key={i} w={`${TEXTS[i % 7] - 20}%`} h={8} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </Skeleton>
);

/** Short lines of text: projects, subtasks. */
export const SkeletonLines = ({ label, rows = 3 }: { label: string; rows?: number }) => (
  <Skeleton label={label} className="om-skeleton--lines">
    {times(rows).map(i => (
      <div key={i}>
        <Bone w={16} h={16} />
        <Bone w={`${NAMES[i % 7] + 14}%`} />
      </div>
    ))}
  </Skeleton>
);

/** The whole app, while it finds out who is signed in. */
export const AppSkeleton = ({ label = "Loading DevFlow" }: { label?: string }) => (
  <div className="layout-wrapper om-shell om-skeleton-app" role="status">
    <span className="visually-hidden">{label}</span>
    <div className="om-rail" aria-hidden>
      <span className="om-brand">
        <Logo size={32} className="om-brand__logo" />
      </span>
      <div className="om-nav">
        {times(5).map(i => (
          <span key={i} className="om-nav__item">
            <span className="om-nav__icon">
              <Bone w={20} h={20} />
            </span>
            <Bone w={38} h={8} />
          </span>
        ))}
      </div>
      <div className="om-rail__foot">
        <Bone w={36} h={36} isRound />
      </div>
    </div>
    <div className="om-body" aria-hidden>
      <div className="om-card">
        <div className="chat-leftsidebar">
          <div className="om-panel-head">
            <Bone w={64} h={12} />
          </div>
          <div className="om-skeleton__tools">
            <Bone h={30} />
          </div>
          <div className="om-skeleton--rows">
            <Rows rows={9} />
          </div>
        </div>
        <div className="user-chat">
          <Chat />
        </div>
      </div>
    </div>
  </div>
);
