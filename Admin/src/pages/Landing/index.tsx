import React, { useLayoutEffect, useRef } from "react";
import { Link, Navigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";

import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "./landing.scss";

import { useProfile } from "../../hooks";
import logo from "../../assets/login-icons/Devflow-Logo.png";
import avatar1 from "../../assets/images/users/avatar-1.jpg";
import avatar2 from "../../assets/images/users/avatar-2.jpg";
import avatar3 from "../../assets/images/users/avatar-3.jpg";
import avatar4 from "../../assets/images/users/avatar-4.jpg";

gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin);

const MARQUEE = [
  "Direct messages",
  "Group chats",
  "Voice notes",
  "@mentions",
  "Live Kanban",
  "GitHub sync",
  "Video calls",
  "Typing indicators",
  "Notifications",
  "Dark mode",
];

const BENTO = [
  { icon: "bx bx-video", title: "Calls in a click", text: "Start a voice or video call from any chat. No links to send around." },
  { icon: "bx bx-bell", title: "Notifications that matter", text: "Mentions, invites and board changes, in one quiet list." },
  { icon: "bx bx-radio-circle-marked", title: "Presence and typing", text: "See who is online and who is replying, as it happens." },
  { icon: "bx bx-mobile-alt", title: "Made for your phone too", text: "The same chats and board, laid out for a small screen." },
  { icon: "bx bx-moon", title: "Light and dark", text: "Easy on the eyes at 2 pm and at 2 am." },
  { icon: "bx bx-lock-alt", title: "Sign in your way", text: "Google, GitHub or email and password." },
];

const STEPS = [
  { title: "Create a project", text: "Name it, and DevFlow sets up a board with To do, In progress, Review and Done." },
  { title: "Invite your team", text: "Teammates join the project's chat and board straight away." },
  { title: "Connect GitHub", text: "Mention a task like DF-104 in a commit or pull request, and the card moves itself." },
];

const Logo = () => (
  <span className="lp-logo">
    <img src={logo} alt="" width={28} height={28} />
    DevFlow
  </span>
);

/** Small product pictures built from markup, so they stay sharp and can move. */
const HeroMock = () => (
  <div className="lp-mock" aria-hidden="true">
    <div className="lp-mock__bar">
      <span />
      <span />
      <span />
      <div className="lp-mock__url">devflow.app/dashboard</div>
    </div>
    <div className="lp-mock__body">
      <div className="lp-mock__chat">
        <div className="lp-mock__head">
          <span className="lp-mock__hash">#</span>
          <div>
            <strong>frontend-team</strong>
            <small>4 members</small>
          </div>
        </div>
        <div className="lp-msgs">
          <div className="lp-msg">
            <img src={avatar2} alt="" />
            <p>Login redirect is broken on Safari again 😅</p>
          </div>
          <div className="lp-msg lp-msg--me">
            <p>On it. Tracking it as DF-104.</p>
          </div>
          <div className="lp-msg lp-msg--typing js-typing">
            <img src={avatar3} alt="" />
            <p>
              <i />
              <i />
              <i />
            </p>
          </div>
          <div className="lp-msg js-new-msg">
            <img src={avatar3} alt="" />
            <p>
              Opened <b>PR #42</b> for <span className="lp-tag">DF-104</span>
            </p>
          </div>
        </div>
        <div className="lp-mock__input">
          Write a message…
          <span className="lp-mock__send">
            <i className="bx bxs-send" />
          </span>
        </div>
      </div>
      <div className="lp-mock__board js-board">
        {[
          { title: "In progress", n: 2 },
          { title: "Review", n: 1 },
          { title: "Done", n: 5 },
        ].map((col, i) => (
          <div className="lp-col" key={col.title}>
            <div className="lp-col__head">
              {col.title} <span>{col.n}</span>
            </div>
            {i === 0 && (
              <>
                <div className="lp-card js-move-card">
                  <span className="lp-tag">DF-104</span>
                  <p>Fix login redirect on Safari</p>
                  <div className="lp-card__foot">
                    <img src={avatar3} alt="" />
                    <span className="lp-card__pr js-pr-chip">
                      <i className="bx bx-git-pull-request" /> #42
                    </span>
                  </div>
                </div>
                <div className="lp-card lp-card--ghost">
                  <span className="lp-tag lp-tag--grey">DF-98</span>
                  <p>Voice note waveform</p>
                </div>
              </>
            )}
            {i === 1 && (
              <>
                <div className="lp-card lp-card--slot js-slot" />
                <div className="lp-card lp-card--ghost">
                  <span className="lp-tag lp-tag--grey">DF-101</span>
                  <p>Typing indicator in groups</p>
                </div>
              </>
            )}
            {i === 2 && (
              <>
                <div className="lp-card lp-card--ghost">
                  <span className="lp-tag lp-tag--grey">DF-97</span>
                  <p>Dark mode</p>
                </div>
                <div className="lp-card lp-card--ghost">
                  <span className="lp-tag lp-tag--grey">DF-95</span>
                  <p>Google sign-in</p>
                </div>
              </>
            )}
          </div>
        ))}
        <div className="lp-toast js-toast">
          <i className="bx bxl-github" /> PR #42 opened, DF-104 moved to Review
        </div>
      </div>
    </div>
  </div>
);

const TalkMock = () => (
  <div className="lp-panel js-talk" aria-hidden="true">
    <div className="lp-msg">
      <img src={avatar1} alt="" />
      <p>
        <span className="lp-mention js-mention">@Priya</span> can you check the new board colours?
      </p>
    </div>
    <div className="lp-msg lp-msg--me">
      <div className="lp-voice">
        <span className="lp-voice__play">
          <i className="bx bx-play" />
        </span>
        <span className="lp-voice__bars">
          {[8, 14, 20, 12, 24, 16, 10, 22, 18, 9, 15, 26, 12, 8, 19, 13, 21, 10, 7, 14].map((h, i) => (
            <i key={i} style={{ height: h }} />
          ))}
        </span>
        <span className="lp-voice__time">0:14</span>
      </div>
    </div>
    <div className="lp-msg">
      <img src={avatar2} alt="" />
      <p>Love it. Shipping today 🚀</p>
    </div>
    <div className="lp-panel__typing">
      <span className="lp-dots">
        <i />
        <i />
        <i />
      </span>
      Rohan is typing
    </div>
  </div>
);

const PlanMock = () => (
  <div className="lp-panel lp-panel--board js-plan" aria-hidden="true">
    <div className="lp-live">
      <span className="lp-live__dot" />
      Live
      <span className="lp-live__faces">
        <img src={avatar1} alt="" />
        <img src={avatar2} alt="" />
        <img src={avatar4} alt="" />
      </span>
    </div>
    <div className="lp-mini-board">
      <div className="lp-col">
        <div className="lp-col__head">To do</div>
        <div className="lp-card js-drag-card">
          <span className="lp-tag">DF-110</span>
          <p>Pinned messages</p>
        </div>
        <div className="lp-card lp-card--ghost">
          <p>Search people</p>
        </div>
      </div>
      <div className="lp-col">
        <div className="lp-col__head">In progress</div>
        <div className="lp-card lp-card--slot js-drag-slot" />
        <div className="lp-card lp-card--ghost">
          <p>Read receipts</p>
        </div>
      </div>
    </div>
    <svg className="lp-cursor js-cursor" width="22" height="22" viewBox="0 0 24 24">
      <path d="M4 2l16 9-7 2-3 7z" fill="#0b0d12" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
    <div className="lp-panel__note js-plan-note">Everyone's board updated</div>
  </div>
);

const ShipMock = () => (
  <div className="lp-panel lp-panel--ship js-ship" aria-hidden="true">
    <div className="lp-pr">
      <div className="lp-pr__head">
        <i className="bx bxl-github" />
        devflow / web
      </div>
      <p className="lp-pr__title">Fix login redirect on Safari</p>
      <span className="lp-pr__branch">fix/DF-104-safari-redirect</span>
      <span className="lp-pr__state">
        <span className="lp-pr__open js-pr-open">
          <i className="bx bx-git-pull-request" /> Open
        </span>
        <span className="lp-pr__merged js-pr-merged">
          <i className="bx bx-git-merge" /> Merged
        </span>
      </span>
    </div>
    <svg className="lp-ship__line" viewBox="0 0 120 80" preserveAspectRatio="none">
      <path className="js-ship-path" d="M2 40 C 50 40, 70 40, 118 40" fill="none" stroke="#2a85ff" strokeWidth="2" strokeDasharray="0" />
    </svg>
    <div className="lp-ship__card">
      <span className="lp-tag">DF-104</span>
      <p>Fix login redirect on Safari</p>
      <div className="lp-ship__status">
        <span className="js-status-review">Review</span>
        <span className="js-status-done">Done</span>
      </div>
    </div>
  </div>
);

const Landing = () => {
  const { userProfile } = useProfile();
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (userProfile || !root.current) return undefined;
    document.documentElement.classList.add("lp-page");
    const mm = gsap.matchMedia(root);

    mm.add(
      { motion: "(prefers-reduced-motion: no-preference)", desktop: "(min-width: 900px)" },
      context => {
        const { motion, desktop } = context.conditions as { motion: boolean; desktop: boolean };
        if (!motion) return;
        const q = gsap.utils.selector(root);

        // ── Hero entrance ───────────────────────────────────────────
        const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
        intro.from(q(".lp-nav"), { y: -16, autoAlpha: 0, duration: 0.6 });
        intro.from(q(".lp-hero__pill"), { y: 12, autoAlpha: 0, duration: 0.5 }, "-=0.3");

        SplitText.create(q(".lp-hero__title")[0], {
          type: "lines,words",
          mask: "lines",
          autoSplit: true,
          onSplit: self =>
            gsap.from(self.words, { yPercent: 110, duration: 0.9, stagger: 0.05, ease: "power4.out", delay: 0.25 }),
        });

        intro.from(q(".lp-hero .lp-hero__sub, .lp-hero .lp-hero__actions, .lp-hero .lp-hero__note"), { y: 16, autoAlpha: 0, duration: 0.7, stagger: 0.1 }, 0.6);
        intro.from(
          q(".lp-mock"),
          { y: 80, rotateX: 12, scale: 0.96, autoAlpha: 0, duration: 1.2, ease: "expo.out", transformPerspective: 1400 },
          0.75,
        );

        // The hero picture drifts up and flattens as you scroll past it.
        gsap.to(q(".lp-mock"), {
          yPercent: -6,
          ease: "none",
          scrollTrigger: { trigger: q(".lp-hero")[0], start: "top top", end: "bottom top", scrub: true },
        });

        // ── Hero loop: a message arrives, the PR moves the card ─────
        const card = q(".js-move-card")[0] as HTMLElement;
        const slot = q(".js-slot")[0] as HTMLElement;
        const loop = gsap.timeline({ repeat: -1, repeatDelay: 1.2, delay: 2 });
        gsap.set(q(".js-new-msg, .js-typing, .js-toast"), { autoAlpha: 0 });
        gsap.set(q(".js-typing i"), { y: 0 });
        loop
          .to(q(".js-typing"), { autoAlpha: 1, y: 0, duration: 0.3 })
          .to(q(".js-typing i"), { y: -3, duration: 0.25, stagger: { each: 0.12, repeat: 5, yoyo: true } }, "<")
          .to(q(".js-typing"), { autoAlpha: 0, duration: 0.2 })
          .fromTo(q(".js-new-msg"), { autoAlpha: 0, y: 10, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.45, ease: "back.out(1.6)" })
          .fromTo(q(".js-pr-chip"), { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "back.out(2)" }, "+=0.2");
        if (desktop) {
          loop
            .to(card, { scale: 1.04, boxShadow: "0 18px 40px rgba(11,13,18,.14)", duration: 0.25 }, "+=0.3")
            .to(card, {
              x: () => slot.offsetLeft - card.offsetLeft,
              y: () => slot.offsetTop - card.offsetTop,
              rotate: -2,
              duration: 0.9,
              ease: "power3.inOut",
            })
            .to(card, { scale: 1, rotate: 0, boxShadow: "0 1px 2px rgba(11,13,18,.06)", duration: 0.3 })
            .fromTo(q(".js-toast"), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.4 }, "<");
        }
        loop
          .to({}, { duration: 2.2 })
          .to(q(".js-new-msg, .js-toast, .js-pr-chip"), { autoAlpha: 0, duration: 0.4 })
          .to(card, { autoAlpha: 0, duration: 0.3 }, "<")
          .set(card, { x: 0, y: 0 })
          .to(card, { autoAlpha: 1, duration: 0.4 });

        // ── Marquee ─────────────────────────────────────────────────
        gsap.to(q(".lp-marquee__track"), { xPercent: -50, duration: 40, ease: "none", repeat: -1 });

        // ── Section headings and generic reveals ────────────────────
        q(".js-reveal").forEach(el => {
          gsap.from(el, {
            y: 40,
            autoAlpha: 0,
            duration: 0.9,
            ease: "power3.out",
            scrollTrigger: { trigger: el, start: "top 85%" },
          });
        });

        // ── Feature pictures ────────────────────────────────────────
        const talk = gsap.timeline({ scrollTrigger: { trigger: q(".js-talk")[0], start: "top 75%" } });
        talk
          .from(q(".js-talk .lp-msg"), { y: 24, autoAlpha: 0, stagger: 0.18, duration: 0.6, ease: "power3.out" })
          .from(q(".js-talk .lp-voice__bars i"), { scaleY: 0.1, transformOrigin: "50% 50%", stagger: 0.025, duration: 0.4, ease: "power2.out" }, "-=0.5")
          .fromTo(q(".js-mention"), { backgroundColor: "rgba(42,133,255,0)" }, { backgroundColor: "rgba(42,133,255,0.14)", duration: 0.5 }, "-=0.2")
          .from(q(".js-talk .lp-panel__typing"), { autoAlpha: 0, y: 8, duration: 0.4 });
        gsap.to(q(".js-talk .lp-dots i"), { y: -3, duration: 0.35, stagger: { each: 0.12, repeat: -1, yoyo: true }, ease: "sine.inOut" });

        const dragCard = q(".js-drag-card")[0] as HTMLElement;
        const dragSlot = q(".js-drag-slot")[0] as HTMLElement;
        const cursor = q(".js-cursor")[0] as HTMLElement;
        const plan = gsap.timeline({
          repeat: -1,
          repeatDelay: 1.4,
          scrollTrigger: { trigger: q(".js-plan")[0], start: "top 75%", toggleActions: "play pause resume pause" },
        });
        gsap.set(cursor, { x: () => dragCard.offsetLeft + dragCard.offsetWidth + 40, y: () => dragCard.offsetTop + 120, autoAlpha: 0 });
        plan
          .to(cursor, { autoAlpha: 1, duration: 0.3 })
          .to(cursor, { x: () => dragCard.offsetLeft + dragCard.offsetWidth * 0.6, y: () => dragCard.offsetTop + 22, duration: 0.7, ease: "power2.inOut" })
          .to(dragCard, { scale: 1.05, rotate: 2, boxShadow: "0 18px 40px rgba(11,13,18,.14)", duration: 0.2 })
          .to(dragCard, { x: () => dragSlot.offsetLeft - dragCard.offsetLeft, y: () => dragSlot.offsetTop - dragCard.offsetTop, duration: 0.9, ease: "power3.inOut" })
          .to(cursor, { x: () => dragSlot.offsetLeft + dragCard.offsetWidth * 0.6, y: () => dragSlot.offsetTop + 22, duration: 0.9, ease: "power3.inOut" }, "<")
          .to(dragCard, { scale: 1, rotate: 0, boxShadow: "0 1px 2px rgba(11,13,18,.06)", duration: 0.25 })
          .fromTo(q(".js-plan-note"), { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.35 }, "<")
          .to(cursor, { autoAlpha: 0, duration: 0.3 }, "+=0.6")
          .to({}, { duration: 1.4 })
          .to(q(".js-plan-note"), { autoAlpha: 0, duration: 0.3 })
          .to(dragCard, { autoAlpha: 0, duration: 0.3 }, "<")
          .set(dragCard, { x: 0, y: 0 })
          .to(dragCard, { autoAlpha: 1, duration: 0.35 });
        gsap.to(q(".lp-live__dot"), { scale: 1.6, autoAlpha: 0.3, duration: 0.9, repeat: -1, yoyo: true, ease: "sine.inOut" });

        const ship = gsap.timeline({
          repeat: -1,
          repeatDelay: 1.6,
          scrollTrigger: { trigger: q(".js-ship")[0], start: "top 75%", toggleActions: "play pause resume pause" },
        });
        gsap.set(q(".js-status-done, .js-pr-merged"), { autoAlpha: 0, yPercent: 100 });
        ship
          .fromTo(q(".js-ship-path"), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.9, ease: "power2.inOut" })
          .fromTo(q(".lp-ship__card"), { scale: 1 }, { scale: 1.04, duration: 0.2, yoyo: true, repeat: 1 })
          .to({}, { duration: 0.8 })
          .to(q(".js-pr-open"), { autoAlpha: 0, yPercent: -100, duration: 0.3 })
          .to(q(".js-pr-merged"), { autoAlpha: 1, yPercent: 0, duration: 0.3 }, "<")
          .fromTo(q(".js-ship-path"), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.8, ease: "power2.inOut" })
          .to(q(".js-status-review"), { autoAlpha: 0, yPercent: -100, duration: 0.35 })
          .to(q(".js-status-done"), { autoAlpha: 1, yPercent: 0, duration: 0.35 }, "<")
          .to({}, { duration: 1.8 })
          .set(q(".js-status-review, .js-pr-open"), { autoAlpha: 1, yPercent: 0 })
          .set(q(".js-status-done, .js-pr-merged"), { autoAlpha: 0, yPercent: 100 });

        // ── Bento cards and steps ───────────────────────────────────
        ScrollTrigger.batch(q(".lp-bento__item"), {
          start: "top 88%",
          onEnter: batch => gsap.fromTo(batch, { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.08, duration: 0.7, ease: "power3.out", overwrite: true }),
        });
        gsap.set(q(".lp-bento__item"), { autoAlpha: 0 });

        gsap.fromTo(
          q(".lp-steps__progress"),
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: { trigger: q(".lp-steps")[0], start: "top 75%", end: "bottom 60%", scrub: 0.6 },
          },
        );
        q(".lp-step").forEach((step, i) => {
          gsap.from(step, {
            y: 30,
            autoAlpha: 0,
            duration: 0.7,
            delay: i * 0.12,
            ease: "power3.out",
            scrollTrigger: { trigger: q(".lp-steps")[0], start: "top 75%" },
          });
        });

        // ── Closing call to action ──────────────────────────────────
        SplitText.create(q(".lp-cta__title")[0], {
          type: "words",
          autoSplit: true,
          onSplit: self =>
            gsap.from(self.words, {
              y: 30,
              autoAlpha: 0,
              stagger: 0.06,
              duration: 0.7,
              ease: "power3.out",
              scrollTrigger: { trigger: q(".lp-cta")[0], start: "top 75%" },
            }),
        });
      },
    );

    // Nav border once the page scrolls.
    const navEl = root.current.querySelector(".lp-nav");
    const nav = ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: self => navEl?.classList.toggle("is-scrolled", self.scroll() > 8),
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

  return (
    <div className="lp" ref={root}>
      <a className="lp-skip" href="#main">
        Skip to content
      </a>
      <header className="lp-nav">
        <div className="lp-wrap lp-nav__inner">
          <Link to="/" aria-label="DevFlow home">
            <Logo />
          </Link>
          <nav className="lp-nav__links" aria-label="Sections">
            <a href="#features">Features</a>
            <a href="#more">Why DevFlow</a>
            <a href="#how">How it works</a>
          </nav>
          <div className="lp-nav__actions">
            <Link to="/auth-login" className="lp-btn lp-btn--ghost">
              Sign in
            </Link>
            <Link to="/auth-register" className="lp-btn lp-btn--dark">
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero">
          <div className="lp-wrap lp-hero__inner">
            <span className="lp-hero__pill">
              <span className="lp-hero__pill-dot" />
              Chat, board and GitHub in one place
            </span>
            <h1 className="lp-hero__title">Where your team's work actually flows.</h1>
            <p className="lp-hero__sub">
              DevFlow puts your conversations, a live Kanban board and your pull requests side by side, so
              work moves forward without the copy and paste.
            </p>
            <div className="lp-hero__actions">
              <Link to="/auth-register" className="lp-btn lp-btn--primary lp-btn--lg">
                Get started <i className="bx bx-right-arrow-alt" />
              </Link>
              <Link to="/auth-login" className="lp-btn lp-btn--light lp-btn--lg">
                Sign in
              </Link>
            </div>
            <p className="lp-hero__note">Sign in with Google, GitHub or email.</p>
          </div>
          <div className="lp-wrap lp-hero__visual">
            <HeroMock />
          </div>
        </section>

        <div className="lp-marquee" aria-hidden="true">
          <div className="lp-marquee__track">
            {[...MARQUEE, ...MARQUEE].map((item, i) => (
              <span key={i}>
                {item}
                <i className="lp-marquee__sep" />
              </span>
            ))}
          </div>
        </div>

        <section className="lp-section" id="features">
          <div className="lp-wrap">
            <div className="lp-section__head js-reveal">
              <span className="lp-eyebrow">Features</span>
              <h2>Everything your team touches in a day.</h2>
              <p>Talk it through, plan it, ship it. The three tabs you keep switching between, in one app.</p>
            </div>

            <div className="lp-feature">
              <div className="lp-feature__text js-reveal">
                <span className="lp-feature__num">01 · Talk</span>
                <h3>Conversations that stay with the work.</h3>
                <p>
                  Direct messages and group chats with voice notes, replies and pinned messages. Mention a
                  teammate or a repository with @, and see who is typing as it happens.
                </p>
                <ul className="lp-list">
                  <li>Voice notes and file sharing</li>
                  <li>@mentions for people and repos</li>
                  <li>Read receipts and typing indicators</li>
                </ul>
              </div>
              <div className="lp-feature__visual js-reveal">
                <TalkMock />
              </div>
            </div>

            <div className="lp-feature lp-feature--flip">
              <div className="lp-feature__text js-reveal">
                <span className="lp-feature__num">02 · Plan</span>
                <h3>A board everyone sees move.</h3>
                <p>
                  Drag a card and every teammate's board updates at once, without a refresh. Add a checklist,
                  pick an assignee and keep the whole project on one screen.
                </p>
                <ul className="lp-list">
                  <li>Live updates for the whole team</li>
                  <li>Checklists and assignees</li>
                  <li>To do, In progress, Review, Done</li>
                </ul>
              </div>
              <div className="lp-feature__visual js-reveal">
                <PlanMock />
              </div>
            </div>

            <div className="lp-feature">
              <div className="lp-feature__text js-reveal">
                <span className="lp-feature__num">03 · Ship</span>
                <h3>Pull requests move the cards.</h3>
                <p>
                  Connect a repository and name the task in your branch, commit or pull request. A push moves
                  it to In progress, an opened pull request to Review, and a merge to Done.
                </p>
                <ul className="lp-list">
                  <li>Works from branch names and commits</li>
                  <li>Draft pull requests stay in progress</li>
                  <li>Your team gets a notification</li>
                </ul>
              </div>
              <div className="lp-feature__visual js-reveal">
                <ShipMock />
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section lp-section--tint" id="more">
          <div className="lp-wrap">
            <div className="lp-section__head js-reveal">
              <span className="lp-eyebrow">Why DevFlow</span>
              <h2>The small things, done well.</h2>
            </div>
            <div className="lp-bento">
              {BENTO.map(item => (
                <article className="lp-bento__item" key={item.title}>
                  <span className="lp-bento__icon">
                    <i className={item.icon} />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section" id="how">
          <div className="lp-wrap">
            <div className="lp-section__head js-reveal">
              <span className="lp-eyebrow">How it works</span>
              <h2>Set up in three steps.</h2>
            </div>
            <ol className="lp-steps">
              <span className="lp-steps__line" aria-hidden="true">
                <span className="lp-steps__progress" />
              </span>
              {STEPS.map((step, i) => (
                <li className="lp-step" key={step.title}>
                  <span className="lp-step__num">{i + 1}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-cta">
          <div className="lp-wrap lp-cta__inner">
            <h2 className="lp-cta__title">Bring your team into one flow.</h2>
            <p className="js-reveal">Create a project, invite your team and connect GitHub in a couple of minutes.</p>
            <div className="lp-hero__actions js-reveal">
              <Link to="/auth-register" className="lp-btn lp-btn--primary lp-btn--lg">
                Get started <i className="bx bx-right-arrow-alt" />
              </Link>
              <Link to="/auth-login" className="lp-btn lp-btn--onDark lp-btn--lg">
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer__inner">
          <Logo />
          <span>© {new Date().getFullYear()} DevFlow</span>
          <nav aria-label="Account">
            <Link to="/auth-login">Sign in</Link>
            <Link to="/auth-register">Create account</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
