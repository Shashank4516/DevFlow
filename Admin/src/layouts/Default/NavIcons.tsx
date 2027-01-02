import React from "react";

/*
 * The icons of the desktop rail and the phone's tab bar: 1.5px lines at 20px. Chats, People, Projects
 * and Calls are from Omega - HR Chat Dashboard (228:4257); GitHub is Lucide's. Their parts carry
 * class names so that each icon can act out what it stands for (see _nav-icons.scss).
 */

const PLAY_MS = 1000;
const timers = new WeakMap<Element, number>();

/** Plays a button's icon once, to the end, even if the mouse has left by then. */
const playIcon = (button: HTMLElement) => {
  if (button.dataset.playing) return;
  button.dataset.playing = "true";
  window.clearTimeout(timers.get(button));
  timers.set(
    button,
    window.setTimeout(() => delete button.dataset.playing, PLAY_MS),
  );
};

/** For a button with one of these icons: plays it on hover, and on tap where there is no hover. */
export const iconPlayer = {
  onPointerEnter: (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse") playIcon(event.currentTarget);
  },
  onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") playIcon(event.currentTarget);
  },
};

const Lines = ({ size, box, children }: { size: number; box: number; children: React.ReactNode }) => (
  <svg
    className="om-icon"
    width={size}
    height={size}
    viewBox={`0 0 ${box} ${box}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {children}
  </svg>
);

/** Someone types: the two lines of the message write themselves. */
export const ChatsIcon = () => (
  <Lines size={20} box={24}>
    <path d="M8.5 19H8c-4 0-6-1-6-6V8c0-4 2-6 6-6h8c4 0 6 2 6 6v5c0 4-2 6-6 6h-.5c-.31 0-.61.15-.8.4l-1.5 2c-.66.88-1.74.88-2.4 0l-1.5-2c-.16-.22-.53-.4-.8-.4Z" />
    <path className="om-icon__line" pathLength={1} d="M7 8h10" />
    <path className="om-icon__line is-second" pathLength={1} d="M7 13h6" />
  </Lines>
);

/** The magnifier looks around. */
export const PeopleIcon = () => (
  <Lines size={20} box={20}>
    <path d="M14.1667 5.83333C14.1667 8.13452 12.3012 10 10 10C7.69881 10 5.83333 8.13452 5.83333 5.83333C5.83333 3.53215 7.69881 1.66667 10 1.66667C12.3012 1.66667 14.1667 3.53215 14.1667 5.83333Z" />
    <path d="M2.84164 18.3333C2.84164 15.1083 6.05 12.5 10 12.5" />
    <g className="om-icon__lens">
      <path d="M17.8334 15.1667C17.8334 16.6394 16.6394 17.8334 15.1667 17.8334C13.6939 17.8334 12.5 16.6394 12.5 15.1667C12.5 13.6939 13.6939 12.5 15.1667 12.5C16.6394 12.5 17.8334 13.6939 17.8334 15.1667Z" />
      <path d="M18.3333 18.3333L17.5 17.5" />
    </g>
  </Lines>
);

/** The cards of a board are picked up one after the other. */
export const ProjectsIcon = () => (
  <Lines size={20} box={20}>
    <path className="om-icon__card" d="M8.75 16.5833V3.41667C8.75 2.16667 8.21667 1.66667 6.89167 1.66667H3.525C2.2 1.66667 1.66667 2.16667 1.66667 3.41667V16.5833C1.66667 17.8333 2.2 18.3333 3.525 18.3333H6.89167C8.21667 18.3333 8.75 17.8333 8.75 16.5833Z" />
    <path className="om-icon__card is-second" d="M18.3333 7.1V3.31667C18.3333 2.14167 17.8 1.66667 16.475 1.66667H13.1083C11.7833 1.66667 11.25 2.14167 11.25 3.31667V7.09167C11.25 8.275 11.7833 8.74167 13.1083 8.74167H16.475C17.8 8.75 18.3333 8.275 18.3333 7.1Z" />
    <path className="om-icon__card is-third" d="M18.3333 16.475V13.1083C18.3333 11.7833 17.8 11.25 16.475 11.25H13.1083C11.7833 11.25 11.25 11.7833 11.25 13.1083V16.475C11.25 17.8 11.7833 18.3333 13.1083 18.3333H16.475C17.8 18.3333 18.3333 17.8 18.3333 16.475Z" />
  </Lines>
);

/** The phone rings. */
export const CallsIcon = () => (
  <Lines size={20} box={24}>
    <path className="om-icon__phone" d="M21.97 18.33c0 .36-.08.73-.25 1.09-.17.36-.39.7-.68 1.02-.49.54-1.03.93-1.64 1.18-.6.25-1.25.38-1.95.38-1.02 0-2.11-.24-3.26-.73s-2.3-1.15-3.44-1.98a28.75 28.75 0 0 1-3.28-2.8 28.42 28.42 0 0 1-2.79-3.27c-.82-1.14-1.48-2.28-1.96-3.41C2.24 8.67 2 7.58 2 6.54c0-.68.12-1.33.36-1.93.24-.61.62-1.17 1.15-1.67C4.15 2.31 4.85 2 5.59 2c.28 0 .56.06.81.18.26.12.49.3.67.56l2.32 3.27c.18.25.31.48.4.7.09.21.14.42.14.61 0 .24-.07.48-.21.71-.13.23-.32.47-.56.71l-.76.79c-.11.11-.16.24-.16.4 0 .08.01.15.03.23.03.08.06.14.08.2.18.33.49.76.93 1.28.45.52.93 1.05 1.45 1.58.54.53 1.06 1.02 1.59 1.47.52.44.95.74 1.29.92.05.02.11.05.18.08.08.03.16.04.25.04.17 0 .3-.06.41-.17l.76-.75c.25-.25.49-.44.72-.56.23-.14.46-.21.71-.21.19 0 .39.04.61.13.22.09.45.22.7.39l3.31 2.35c.26.18.44.39.55.64.1.25.16.5.16.78Z" />
    <path className="om-icon__wave" d="M14.5 6.5a4 4 0 0 1 3 3" />
    <path className="om-icon__wave is-second" d="M14.5 2.5a8 8 0 0 1 7 7" />
  </Lines>
);

/** The cat wags its tail. */
export const GithubIcon = () => (
  <Lines size={20} box={24}>
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path className="om-icon__tail" d="M9 18c-4.51 2-5-2-7-2" />
  </Lines>
);
