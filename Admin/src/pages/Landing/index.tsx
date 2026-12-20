import React, { useLayoutEffect, useRef } from "react";
import { Link, Navigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/merriweather/400.css";
import "@fontsource/merriweather/700.css";
import "@fontsource/inter/600.css";
import "@fontsource/archivo/500.css";
import "./landing.scss";

import { useProfile } from "../../hooks";
import logo from "../../assets/login-icons/Devflow-Logo.png";
import avatar1 from "../../assets/images/users/avatar-1.jpg";
import avatar2 from "../../assets/images/users/avatar-2.jpg";
import avatar3 from "../../assets/images/users/avatar-3.jpg";
import avatar4 from "../../assets/images/users/avatar-4.jpg";

import heroBg from "../../assets/images/landing/hero-bg.svg";
import heroApp from "../../assets/images/landing/hero-app.jpg";
import chevronDown from "../../assets/images/landing/chevron-down.svg";
import ruleStats from "../../assets/images/landing/rule-stats.svg";
import ruleServices from "../../assets/images/landing/rule-services.svg";
import livePhoto from "../../assets/images/landing/live-photo.svg";
import featuresLine from "../../assets/images/landing/features-line.svg";
import fileText from "../../assets/images/landing/file-text.svg";
import metaDot from "../../assets/images/landing/meta-dot.svg";
import dotsY from "../../assets/images/landing/dots-y.svg";
import dotsY2 from "../../assets/images/landing/dots-y-2.svg";
import dotsY3 from "../../assets/images/landing/dots-y-3.svg";
import doubleCheck from "../../assets/images/landing/double-check.svg";
import pause from "../../assets/images/landing/pause.svg";
import storyAvatar from "../../assets/images/landing/story-avatar.svg";
import storyBars from "../../assets/images/landing/story-bars.svg";
import storyContent from "../../assets/images/landing/story-content.svg";
import iconKey from "../../assets/images/landing/icon-key.svg";
import iconDevice from "../../assets/images/landing/icon-device.svg";
import iconChat from "../../assets/images/landing/icon-chat.svg";
import artLine from "../../assets/images/landing/art-line.svg";
import arrowRight from "../../assets/images/landing/arrow-right.svg";
import quoteAvatar1 from "../../assets/images/landing/quote-avatar-1.svg";
import quoteAvatar2 from "../../assets/images/landing/quote-avatar-2.svg";
import quoteAvatar3 from "../../assets/images/landing/quote-avatar-3.svg";
import quoteAvatar4 from "../../assets/images/landing/quote-avatar-4.svg";
import quoteAvatar5 from "../../assets/images/landing/quote-avatar-5.svg";
import ctaBg from "../../assets/images/landing/cta-bg.svg";
import pinned from "../../assets/images/landing/pinned.svg";
import ctaCheck1 from "../../assets/images/landing/cta-double-check.svg";
import ctaCheck2 from "../../assets/images/landing/cta-double-check-2.svg";
import ctaCheck3 from "../../assets/images/landing/cta-double-check-3.svg";
import ctaCheck4 from "../../assets/images/landing/cta-double-check-4.svg";
import check1 from "../../assets/images/landing/check.svg";
import check2 from "../../assets/images/landing/check-2.svg";
import badge from "../../assets/images/landing/badge.svg";
import onlineDot from "../../assets/images/landing/online-dot.svg";
import ctaAvatar1 from "../../assets/images/landing/cta-avatar-1.svg";
import ctaAvatar2 from "../../assets/images/landing/cta-avatar-2.svg";
import ctaAvatar3 from "../../assets/images/landing/cta-avatar-3.svg";
import ctaAvatar4 from "../../assets/images/landing/cta-avatar-4.svg";
import ctaAvatar5 from "../../assets/images/landing/cta-avatar-5.svg";

gsap.registerPlugin(ScrollTrigger, SplitText);

const Logo = ({ small = false }: { small?: boolean }) => (
  <span className={small ? "lp-logo lp-logo--sm" : "lp-logo"}>
    <img src={logo} alt="" />
    DevFlow
  </span>
);

/** The logo pill sitting on a thin rule, used between sections. */
const LogoRule = ({ rule, variant }: { rule: string; variant: "center" | "start" }) => (
  <div className={`lp-rule lp-rule--${variant}`} aria-hidden="true">
    <img className="lp-rule__line" src={rule} alt="" />
    <span className="lp-rule__pill">
      <Logo small />
    </span>
  </div>
);

const Tag = () => <span className="lp-tag">Features</span>;

/* ── Content ─────────────────────────────────────────────────────── */

const STATS = [
  { value: 3, suffix: "", label: "Ways to sign in" },
  { value: 4, suffix: "", label: "Board stages" },
  { value: 1, suffix: "-click", label: "Voice & video calls" },
];

const SERVICES = [
  {
    icon: iconKey,
    art: artLine,
    title: "Sign in your way 🔐",
    text: "Use Google, GitHub or your email and password, and pick up right where you left off.",
  },
  {
    icon: iconDevice,
    art: artLine,
    title: "Works on every screen ⚙️",
    text: "The same chats and board on your laptop and your phone, in light or dark mode.",
  },
  {
    icon: iconChat,
    art: artLine,
    title: "A simple messaging system ✨",
    text: "Direct messages, group chats, @mentions and typing indicators, all in real time.",
  },
];

/** Who DevFlow is for. These describe use cases; they are not quotes from people. */
const USE_CASES = [
  {
    avatar: quoteAvatar1,
    text: "Mention a task key like DF-104 in a commit and its card moves to In progress. Open the pull request and it moves to Review.",
    who: "Developers",
    what: "GitHub sync",
  },
  {
    avatar: quoteAvatar2,
    text: "Drop the latest mockups into the project chat and collect feedback in one thread, without another tool ✨.",
    who: "Designers",
    what: "Files and media",
  },
  {
    avatar: quoteAvatar3,
    text: "See what is in review and what is done at a glance, and start a call when something is stuck.",
    who: "Project leads",
    what: "Live Kanban board",
  },
  {
    avatar: quoteAvatar4,
    text: "Ask a question in the group chat and the right person gets an @mention and a notification, even when they are away.",
    who: "New teammates",
    what: "Group chats",
  },
  {
    avatar: quoteAvatar5,
    text: "When a thread gets long, jump on a video call from the same chat, then get straight back to the work ✨.",
    who: "Remote teams",
    what: "Voice and video calls",
  },
];

type Avatar = { src?: string; color?: string; online?: boolean };
type ChatCard = {
  avatar: Avatar;
  name: string;
  text: string;
  time: string;
  pinned?: boolean;
  unread?: number;
  tick?: string;
  shadow?: "sm" | "lg";
};

const CTA_ROWS: ChatCard[][] = [
  [
    { avatar: { color: "#ffd8b4", online: true }, name: "Aarav Sharma", text: "Pushed the fix for DF-104", time: "09:12 AM", pinned: true, tick: ctaCheck1, shadow: "sm" },
    { avatar: { src: ctaAvatar1 }, name: "Priya Nair", text: "Mockups are in the chat", time: "10:11 AM", tick: ctaCheck2 },
    { avatar: { color: "#ffe5bb", online: true }, name: "frontend-team", text: "Sidebar counts are done", time: "10:11 AM", tick: ctaCheck3 },
  ],
  [
    { avatar: { src: ctaAvatar2 }, name: "Rohan Gupta", text: "Review is done, merging!", time: "08:19 AM", tick: check1, shadow: "sm" },
    { avatar: { src: ctaAvatar4 }, name: "Neha Kapoor", text: "Standup at 10 today?", time: "03:11 AM", pinned: true, unread: 2 },
    { avatar: { color: "#a5a7ff", online: true }, name: "Vikram Singh", text: "The CI pipeline is green", time: "08:19 AM", tick: check2, shadow: "sm" },
  ],
  [
    { avatar: { src: ctaAvatar5 }, name: "backend-api", text: "Can I take DF-110?", time: "09:12 AM", unread: 1, shadow: "lg" },
    { avatar: { src: ctaAvatar3 }, name: "Ananya Iyer", text: "Thanks, moving it to Done 😌", time: "11:34 AM", tick: ctaCheck4 },
    { avatar: { color: "#ffd8b4" }, name: "announcements", text: "Demo is on Thursday", time: "09:12 AM", unread: 1, shadow: "lg" },
  ],
];

const FOOTER = [
  { title: "Product", links: [["Features", "#features"], ["Services", "#services"], ["Use cases", "#use-cases"]] },
  { title: "Account", links: [["Sign in", "/auth-login"], ["Create account", "/auth-register"], ["Reset password", "/auth-recoverpw"], ["Dashboard", "/dashboard"]] },
  { title: "Workspace", links: [["Chats", ""], ["Kanban board", ""], ["Calls", ""], ["Notifications", ""]] },
  { title: "Integrations", links: [["GitHub", ""], ["Google sign-in", ""], ["Email sign-in", ""], ["Webhooks", ""]] },
  { title: "Platforms", links: [["Web app", ""], ["Desktop browsers", ""], ["Phone browsers", ""], ["Light mode", ""], ["Dark mode", ""]] },
];

/* Audio waveform from the design: 8 groups of 5 bars, heights in % of a 35.855px box. */
const WAVE: Array<Array<[number, boolean]>> = [
  [[18.75, true], [27.53, true], [33.33, true], [18.75, true], [18.75, true]],
  [[18.75, true], [37.5, true], [18.84, true], [18.84, true], [18.75, true]],
  [[18.75, true], [18.84, true], [62.5, true], [45.21, true], [42.03, true]],
  [[42.03, true], [45.21, true], [62.5, true], [47.94, true], [72.6, true]],
  [[72.6, true], [83.56, true], [72.6, true], [61.64, true], [42.03, true]],
  [[42.02, true], [61.64, true], [72.6, false], [83.56, false], [72.6, false]],
  [[18.75, false], [27.53, false], [33.33, false], [18.75, false], [18.75, false]],
  [[18.75, false], [18.84, false], [62.5, false], [71.02, false], [42.03, false]],
];

/* ── Small pieces of the product pictures ────────────────────────── */

const Meta = ({ name, time, tick }: { name: string; time: string; tick?: boolean }) => (
  <div className="lp-msg__meta">
    <span className="lp-msg__name">{name}</span>
    <img className="lp-msg__dot" src={metaDot} alt="" />
    <span className="lp-msg__time">{time}</span>
    {tick && <img className="lp-msg__tick" src={doubleCheck} alt="" />}
  </div>
);

const Bubble = ({ color, name, time, text, dots, cls = "" }: { color: string; name: string; time: string; text: string; dots: string; cls?: string }) => (
  <div className={`lp-msg ${cls}`}>
    <span className="lp-msg__avatar" style={{ background: color }} />
    <div className="lp-msg__body">
      <Meta name={name} time={time} />
      <div className="lp-msg__row">
        <p className="lp-msg__bubble">{text}</p>
        <img className="lp-msg__dots" src={dots} alt="" />
      </div>
    </div>
  </div>
);

const Pinned = () => (
  <div className="lp-pinned js-msg">
    <span className="lp-pinned__left">
      <span className="lp-pinned__icon">
        <img src={fileText} alt="" />
      </span>
      # Sprint goals for this week 📌
    </span>
    <span className="lp-pinned__btn">Jump In</span>
  </div>
);

const AudioBubble = () => (
  <div className="lp-msg js-msg">
    <span className="lp-msg__avatar" style={{ background: "#d9d9d9" }} />
    <div className="lp-msg__body">
      <Meta name="Rohan Gupta" time="08:34 AM" />
      <div className="lp-msg__row lp-msg__row--fit">
        <div className="lp-audio">
          <span className="lp-audio__play">
            <img src={pause} alt="" />
          </span>
          <span className="lp-audio__wave">
            {WAVE.map((group, gi) => (
              <span className="lp-audio__group" key={gi}>
                {group.map(([h, on], bi) => (
                  <span key={bi} className={on ? "lp-audio__bar is-on" : "lp-audio__bar"} style={{ height: `${h}%` }} />
                ))}
              </span>
            ))}
          </span>
        </div>
        <img className="lp-msg__dots" src={dotsY3} alt="" />
      </div>
    </div>
  </div>
);

const ChatRow = ({ c }: { c: ChatCard }) => (
  <div className={`lp-chat${c.shadow ? ` lp-chat--${c.shadow}` : ""}`}>
    <div className="lp-chat__left">
      <span className="lp-chat__avatar">
        {c.avatar.src ? <img src={c.avatar.src} alt="" /> : <span className="lp-chat__circle" style={{ background: c.avatar.color }} />}
        {c.avatar.online && <img className="lp-chat__online" src={onlineDot} alt="" />}
      </span>
      <span className="lp-chat__text">
        <span className="lp-chat__name">{c.name}</span>
        <span className={c.unread ? "lp-chat__msg is-unread" : "lp-chat__msg"}>{c.text}</span>
      </span>
    </div>
    <div className={c.unread || c.pinned ? "lp-chat__right lp-chat__right--wide" : "lp-chat__right"}>
      <span className="lp-chat__time">
        {c.pinned && <img src={pinned} alt="" />}
        {c.time}
      </span>
      {c.unread ? (
        <span className="lp-chat__badge">
          <img src={badge} alt="" />
          <span>{c.unread}</span>
        </span>
      ) : (
        c.tick && <img className="lp-chat__tick" src={c.tick} alt="" />
      )}
    </div>
  </div>
);

/* ── Page ─────────────────────────────────────────────────────────── */

const Landing = () => {
  const { userProfile } = useProfile();
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (userProfile || !root.current) return undefined;
    document.documentElement.classList.add("lp-page");
    const mm = gsap.matchMedia(root);

    mm.add(
      { motion: "(prefers-reduced-motion: no-preference)", desktop: "(min-width: 992px)" },
      context => {
        const { motion, desktop } = context.conditions as { motion: boolean; desktop: boolean };
        if (!motion) return;
        const q = gsap.utils.selector(root);

        // ── Hero entrance ───────────────────────────────────────────
        const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
        intro
          .from(q(".lp-hero__bg"), { autoAlpha: 0, y: -24, duration: 1.1 }, 0)
          .from(q(".lp-nav"), { y: -20, autoAlpha: 0, duration: 0.7 }, 0.1)
          .from(q(".lp-hero__pill"), { y: 14, autoAlpha: 0, duration: 0.6 }, 0.3);

        SplitText.create(q(".lp-hero__title")[0], {
          type: "lines,words",
          mask: "lines",
          autoSplit: true,
          onSplit: self => gsap.from(self.words, { yPercent: 110, duration: 1, stagger: 0.06, ease: "power4.out", delay: 0.35 }),
        });

        intro
          .from(q(".lp-hero .lp-hero__sub, .lp-hero .lp-hero__actions"), { y: 18, autoAlpha: 0, duration: 0.7, stagger: 0.1 }, 0.75)
          .from(q(".lp-shot"), { y: 80, autoAlpha: 0, duration: 1.2, ease: "power4.out" }, 0.9);

        // The app picture tilts up into place as you scroll past it.
        if (desktop) {
          gsap.fromTo(
            q(".lp-shot__win"),
            { rotateX: 8, transformPerspective: 1400, transformOrigin: "50% 0%" },
            { rotateX: 0, ease: "none", scrollTrigger: { trigger: q(".lp-hero")[0], start: "top top", end: "40% top", scrub: true } },
          );
        }

        // ── Generic section reveals ─────────────────────────────────
        q(".js-reveal").forEach(el => {
          gsap.from(el, { y: 36, autoAlpha: 0, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%" } });
        });

        q(".js-split").forEach(el => {
          SplitText.create(el, {
            type: "lines",
            mask: "lines",
            autoSplit: true,
            onSplit: self =>
              gsap.from(self.lines, { yPercent: 105, duration: 0.95, stagger: 0.1, ease: "power4.out", scrollTrigger: { trigger: el, start: "top 85%" } }),
          });
        });

        // ── Stats ───────────────────────────────────────────────────
        gsap.from(q(".lp-dots__dot"), {
          scale: 0,
          duration: 0.8,
          stagger: 0.12,
          ease: "back.out(2)",
          scrollTrigger: { trigger: q(".lp-dots")[0], start: "top 85%" },
        });
        gsap.to(q(".lp-dots__dot"), { y: -6, duration: 1.6, ease: "sine.inOut", yoyo: true, repeat: -1, stagger: { each: 0.3, from: "center" } });

        q(".lp-rule__line").forEach(line => {
          gsap.from(line, { scaleX: 0, duration: 1.2, ease: "power3.out", scrollTrigger: { trigger: line, start: "top 90%" } });
        });

        q(".js-count").forEach(el => {
          const end = Number(el.dataset.count || 0);
          const suffix = el.dataset.suffix || "";
          const counter = { v: 0 };
          gsap.to(counter, {
            v: end,
            duration: 1.4,
            ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 90%" },
            onUpdate: () => {
              el.textContent = `${Math.round(counter.v)}${suffix}`;
            },
          });
        });

        // ── Features ────────────────────────────────────────────────
        gsap.from(q(".lp-features__icon"), { rotate: -180, scale: 0.4, autoAlpha: 0, duration: 1, ease: "back.out(1.6)", scrollTrigger: { trigger: q(".lp-features")[0], start: "top 80%" } });
        gsap.to(q(".lp-features__line img"), { rotate: 3, duration: 14, ease: "sine.inOut", yoyo: true, repeat: -1 });

        gsap.from(q(".lp-fcard"), {
          y: 60,
          autoAlpha: 0,
          duration: 1,
          stagger: 0.15,
          ease: "power3.out",
          scrollTrigger: { trigger: q(".lp-fgrid")[0], start: "top 85%" },
        });

        gsap.from(q(".lp-fcard--group .js-msg"), {
          y: 28,
          autoAlpha: 0,
          duration: 0.7,
          stagger: 0.35,
          ease: "power3.out",
          scrollTrigger: { trigger: q(".lp-fcard--group")[0], start: "top 55%" },
        });

        // The group chat slowly scrolls to show the newer messages, then back.
        const chat = q(".lp-panel--group .lp-panel__scroll")[0];
        const chatBox = q(".lp-panel--group")[0];
        if (chat && chatBox) {
          gsap.timeline({ repeat: -1, repeatDelay: 1.5, delay: 2, scrollTrigger: { trigger: chatBox, start: "top 60%" } })
            .to(chat, { y: () => -Math.max(0, chat.scrollHeight - chatBox.clientHeight + 32), duration: 3, ease: "power2.inOut" })
            .to(chat, { y: 0, duration: 3, ease: "power2.inOut" }, "+=3");
        }

        gsap.to(q(".lp-audio__bar.is-on"), {
          scaleY: 0.45,
          duration: 0.45,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
          stagger: { each: 0.04, from: "random" },
        });

        gsap.from(q(".lp-call__tile"), {
          scale: 0.85,
          autoAlpha: 0,
          duration: 0.7,
          stagger: 0.12,
          ease: "back.out(1.6)",
          scrollTrigger: { trigger: q(".lp-call")[0], start: "top 75%" },
        });
        gsap.to(q(".lp-call__live"), { scale: 1.6, autoAlpha: 0, duration: 1.2, ease: "power1.out", repeat: -1 });

        gsap.fromTo(q(".lp-story__progress"), { scaleX: 0 }, { scaleX: 1, duration: 5, ease: "none", repeat: -1 });
        gsap.from(q(".lp-story__card"), { y: 60, autoAlpha: 0, duration: 1, ease: "power3.out", scrollTrigger: { trigger: q(".lp-story")[0], start: "top 70%" } });

        // ── Services ────────────────────────────────────────────────
        gsap.from(q(".lp-scard"), {
          y: 60,
          autoAlpha: 0,
          duration: 0.9,
          stagger: 0.15,
          ease: "power3.out",
          scrollTrigger: { trigger: q(".lp-sgrid")[0], start: "top 85%" },
        });
        gsap.to(q(".lp-scard__icon"), { y: -10, duration: 1.8, ease: "sine.inOut", yoyo: true, repeat: -1, stagger: 0.4 });
        q(".lp-scard__art img").forEach((art, i) => {
          gsap.to(art, { rotate: i % 2 ? -6 : 6, duration: 10 + i * 2, ease: "sine.inOut", yoyo: true, repeat: -1 });
        });

        // ── Use cases: endless vertical scroll ──────────────────────
        const track = q(".lp-quotes__track")[0];
        if (track) {
          gsap.to(track, { yPercent: -50, duration: 40, ease: "none", repeat: -1 });
        }

        // ── CTA: chat rows drift sideways with the scroll ───────────
        q(".lp-cta__row").forEach((row, i) => {
          gsap.fromTo(
            row,
            { x: i % 2 ? -60 : 60 },
            { x: i % 2 ? 60 : -60, ease: "none", scrollTrigger: { trigger: q(".lp-cta")[0], start: "top bottom", end: "bottom top", scrub: true } },
          );
        });
        gsap.from(q(".lp-chat"), { autoAlpha: 0, y: 24, duration: 0.6, stagger: 0.06, ease: "power2.out", scrollTrigger: { trigger: q(".lp-cta")[0], start: "top 75%" } });
        gsap.to(q(".lp-cta__bg"), { rotate: 360, duration: 120, ease: "none", repeat: -1 });
      },
    );

    // Nav gets a firmer background once the page scrolls.
    const navEl = root.current.querySelector(".lp-nav");
    const nav = ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: self => navEl?.classList.toggle("is-scrolled", self.scroll() > 24),
    });

    // Fonts change line lengths, so measure again once they are in.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());

    return () => {
      nav.kill();
      mm.revert();
      document.documentElement.classList.remove("lp-page");
    };
  }, [userProfile]);

  // Signed in already: go straight to the app, as "/" always has.
  if (userProfile) return <Navigate to="/dashboard" replace />;

  const year = new Date().getFullYear();

  return (
    <div className="lp" ref={root}>
      <a className="lp-skip" href="#main">
        Skip to content
      </a>

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <header className="lp-hero">
        <img className="lp-hero__bg" src={heroBg} alt="" aria-hidden="true" />

        <nav className="lp-nav" aria-label="Main">
          <Link to="/" className="lp-nav__brand" aria-label="DevFlow home">
            <Logo />
          </Link>
          <ul className="lp-nav__menu">
            <li>
              <a href="#features">
                Features <img src={chevronDown} alt="" />
              </a>
            </li>
            <li>
              <a href="#services">
                Services <img src={chevronDown} alt="" />
              </a>
            </li>
            <li>
              <a href="#use-cases" className="lp-nav__plain">
                Use cases
              </a>
            </li>
          </ul>
          <div className="lp-nav__actions">
            <Link to="/auth-login" className="lp-btn lp-btn--ghost-sm">
              Sign In
            </Link>
            <Link to="/auth-register" className="lp-btn lp-btn--dark">
              Join Today
            </Link>
          </div>
        </nav>

        <div className="lp-hero__text" id="main">
          <span className="lp-hero__pill">Chat, plan and ship in one place 🚀</span>
          <h1 className="lp-hero__title">
            Discover a new way to ship as a team
          </h1>
          <p className="lp-hero__sub">
            Chats, calls and a live Kanban board for every project, kept in step with GitHub as your team works.
          </p>
          <div className="lp-hero__actions">
            <a href="#features" className="lp-btn lp-btn--light">
              Learn more
            </a>
            <Link to="/auth-register" className="lp-btn lp-btn--blue">
              Get started
            </Link>
          </div>
        </div>

        <div className="lp-shot">
          <div className="lp-shot__win">
            <div className="lp-shot__bar" aria-hidden="true">
              <span className="lp-shot__lights">
                <i />
                <i />
                <i />
              </span>
              <i className="bx bx-sidebar" />
              <i className="bx bx-chevron-left" />
              <i className="bx bx-chevron-right lp-shot__dim" />
              <span className="lp-shot__url">
                <i className="bx bx-shield-quarter lp-shot__shield" />
                <span>
                  <i className="bx bxs-lock-alt" /> devflow-eta-sable.vercel.app
                </span>
                <i className="bx bx-revision" />
              </span>
              <span className="lp-shot__tools">
                <i className="bx bx-download" />
                <i className="bx bx-share" />
                <i className="bx bx-plus" />
                <i className="bx bx-copy" />
              </span>
            </div>
            <img className="lp-shot__img" src={heroApp} alt="The DevFlow app: a team chat with the conversation list on the left and group details on the right." />
          </div>
        </div>
      </header>

      <main>
        {/* ── Stats ────────────────────────────────────────────────── */}
        <section className="lp-stats">
          <div className="lp-dots" aria-hidden="true">
            <span className="lp-dots__dot lp-dots__dot--a" />
            <span className="lp-dots__dot lp-dots__dot--b" />
            <span className="lp-dots__dot lp-dots__dot--c" />
          </div>
          <div className="lp-stats__text">
            <h2 className="lp-h2 lp-h2--40 js-split">
              One Workspace for Your Team's <br />
              Conversations and Code
            </h2>
            <p className="lp-lead js-reveal">
              DevFlow puts your project's chats, calls and tasks side by side, so everyone knows what is happening.
            </p>
          </div>
          <LogoRule rule={ruleStats} variant="center" />
          <dl className="lp-stats__row">
            {STATS.map(s => (
              <div className="lp-stat js-reveal" key={s.label}>
                <dt className="lp-stat__num js-count" data-count={s.value} data-suffix={s.suffix}>
                  {s.value}
                  {s.suffix}
                </dt>
                <dd className="lp-stat__label">{s.label}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ── Features ─────────────────────────────────────────────── */}
        <section className="lp-features" id="features">
          <div className="lp-features__lineWrap" aria-hidden="true">
            <div className="lp-features__line">
              <img src={featuresLine} alt="" />
            </div>
          </div>

          <div className="lp-features__head">
            <img className="lp-features__icon" src={livePhoto} alt="" />
            <h2 className="lp-h2 js-split">Offering comprehensive features tailored to your team's needs</h2>
            <p className="lp-lead lp-lead--543 js-reveal">
              Experience a DevFlow workspace packed with the tools your team needs to talk, plan and ship together
            </p>
          </div>

          <div className="lp-fgrid">
            <article className="lp-fcard lp-fcard--group">
              <div className="lp-fcard__text">
                <Tag />
                <h3 className="lp-h3 lp-h3--441">The ability to collaborate with groups seamlessly</h3>
                <p className="lp-fcard__body">
                  Give every project its own group chat, with pinned messages, files and voice notes the whole team can see.
                </p>
              </div>
              <div className="lp-panel lp-panel--group" aria-hidden="true">
                <div className="lp-panel__scroll">
                <Pinned />
                <Bubble
                  cls="js-msg"
                  color="#ffd8b4"
                  name="Aarav Sharma"
                  time="08:34 AM"
                  text="Pushed the login fix. Can someone review DF-104 before lunch today 🙂?"
                  dots={dotsY}
                />
                <Bubble
                  cls="js-msg"
                  color="#d9d9d9"
                  name="Priya Nair"
                  time="08:36 AM"
                  text="On it 👍🏻. I will check the mobile layout too, and leave my notes on the pull request in a bit."
                  dots={dotsY2}
                />
                <div className="lp-sent js-msg">
                  <div className="lp-sent__meta">
                    <Meta name="You" time="08:40 AM" tick />
                  </div>
                  <div className="lp-sent__row">
                    <img className="lp-msg__dots" src={dotsY3} alt="" />
                    <p className="lp-sent__bubble">Thanks! Let's merge it before Thursday's demo.</p>
                  </div>
                </div>
                <AudioBubble />
                </div>
              </div>
            </article>

            <article className="lp-fcard lp-fcard--call">
              <div className="lp-panel lp-panel--call" aria-hidden="true">
                <div className="lp-call">
                  <p className="lp-call__title">
                    <span className="lp-call__dot">
                      <span className="lp-call__live" />
                    </span>
                    Video call · frontend-team
                  </p>
                  <div className="lp-call__main lp-call__tile">
                    <img src={avatar2} alt="" />
                    <span className="lp-call__name">Priya</span>
                  </div>
                  <div className="lp-call__members">
                    {[avatar1, avatar3, avatar4].map(a => (
                      <span className="lp-call__small lp-call__tile" key={a}>
                        <img src={a} alt="" />
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="lp-fcard__text lp-fcard__text--call">
                <Tag />
                <h3 className="lp-h3 lp-h3--494">Get Face-to-Face with Video Calls &amp; stay connected</h3>
                <p className="lp-fcard__body">
                  Start a voice or video call from any chat, <br />
                  with no meeting links to send around.
                </p>
              </div>
            </article>

            <article className="lp-fcard lp-fcard--wide">
              <div className="lp-fcard__text lp-fcard__text--wide">
                <Tag />
                <h3 className="lp-h3 lp-h3--441">Share screenshots, files and voice notes</h3>
                <p className="lp-fcard__body">
                  Drop an image or a design file into the chat and everyone sees it at once, with a media tab to find it later.
                </p>
              </div>
              <div className="lp-panel lp-panel--story lp-story" aria-hidden="true">
                <div className="lp-story__head">
                  <div className="lp-story__who">
                    <img src={storyAvatar} alt="" width={56} height={56} />
                    <span>
                      <span className="lp-msg__name">Neha Kapoor</span>
                      <span className="lp-msg__time">08:34 AM</span>
                    </span>
                  </div>
                  <div className="lp-story__bars">
                    <img src={storyBars} alt="" />
                    <span className="lp-story__progress" />
                  </div>
                </div>
                <div className="lp-story__card">
                  <img src={storyContent} alt="" width={470} height={540} />
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* ── Services ─────────────────────────────────────────────── */}
        <section className="lp-services" id="services">
          <div className="lp-services__head">
            <h2 className="lp-h2 lp-h2--928 js-split">Providing everything your team needs to work together</h2>
            <p className="lp-lead lp-lead--568 js-reveal">
              At DevFlow, our focus is on bringing your conversations, tasks and code activity together in one place
            </p>
          </div>
          <div className="lp-sgrid">
            {SERVICES.map((s, i) => (
              <article className={`lp-scard lp-scard--${i + 1}`} key={s.title}>
                <div className="lp-scard__artWrap" aria-hidden="true">
                  <div className="lp-scard__art">
                    <img src={s.art} alt="" />
                  </div>
                </div>
                <img className="lp-scard__icon" src={s.icon} alt="" />
                <div className="lp-scard__text">
                  <h3 className="lp-scard__title">{s.title}</h3>
                  <p className="lp-scard__body">{s.text}</p>
                </div>
              </article>
            ))}
          </div>
          <LogoRule rule={ruleServices} variant="start" />
        </section>

        {/* ── Use cases ────────────────────────────────────────────── */}
        <section className="lp-quotes" id="use-cases">
          <div className="lp-quotes__col">
            <div className="lp-quotes__track">
              {[...USE_CASES, ...USE_CASES].map((u, i) => (
                <figure className="lp-quote" key={i} aria-hidden={i >= USE_CASES.length}>
                  <p className={i % 2 ? "lp-quote__text lp-quote__text--alt" : "lp-quote__text"}>{u.text}</p>
                  <figcaption className="lp-quote__who">
                    <img src={u.avatar} alt="" width={48} height={48} />
                    <span>
                      <span className="lp-quote__name">{u.who}</span>
                      <span className="lp-quote__role">{u.what}</span>
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
          <div className="lp-quotes__side">
            <div className="lp-quotes__text">
              <h2 className="lp-h2 js-split">Made for everyone who works on the project</h2>
              <p className="lp-lead js-reveal">
                A shared hub for your team's messages and tasks, so nobody misses a beat when the work moves.
              </p>
            </div>
            <a href="#features" className="lp-explore js-reveal">
              Explore Features
              <img src={arrowRight} alt="" />
            </a>
          </div>
        </section>

        {/* ── Call to action ───────────────────────────────────────── */}
        <section className="lp-ctaWrap">
          <div className="lp-cta">
            <img className="lp-cta__bg" src={ctaBg} alt="" aria-hidden="true" />
            <div className="lp-cta__text">
              <div className="lp-cta__copy">
                <h2 className="lp-h2 lp-h2--724 js-split">Experience Seamless Teamwork Today!</h2>
                <p className="lp-lead lp-lead--417 js-reveal">
                  Create a project, invite your team and connect GitHub in a few minutes.
                </p>
              </div>
              <div className="lp-hero__actions lp-hero__actions--start js-reveal">
                <a href="#features" className="lp-btn lp-btn--light">
                  Learn more
                </a>
                <Link to="/auth-register" className="lp-btn lp-btn--blue">
                  Get started
                </Link>
              </div>
            </div>
            <div className="lp-cta__group" aria-hidden="true">
              {CTA_ROWS.map((row, i) => (
                <div className={`lp-cta__row lp-cta__row--${i + 1}`} key={i}>
                  {row.map(c => (
                    <ChatRow c={c} key={c.name} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ─────────────────────────────────────────────────── */}
      <footer className="lp-footer">
        <div className="lp-footer__top">
          <div className="lp-footer__brand">
            <Logo />
            <p>Connecting Conversations, Shipping Together</p>
          </div>
          <Link to="/auth-register" className="lp-btn lp-btn--blue lp-btn--h46">
            Create your workspace
          </Link>
        </div>
        <div className="lp-footer__cols">
          {FOOTER.map(col => (
            <div className="lp-footer__col" key={col.title}>
              <h3 className={col.title === "Platforms" ? "lp-footer__title lp-footer__title--regular" : "lp-footer__title"}>{col.title}</h3>
              <ul className={col.title === "Platforms" ? "lp-footer__list lp-footer__list--archivo" : "lp-footer__list"}>
                {col.links.map(([label, href]) => (
                  <li key={label}>
                    {!href ? (
                      <span>{label}</span>
                    ) : href.startsWith("#") ? (
                      <a href={href}>{label}</a>
                    ) : (
                      <Link to={href}>{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="lp-footer__bottom">DevFlow {year}. All rights reserved</div>
      </footer>
    </div>
  );
};

export default Landing;
