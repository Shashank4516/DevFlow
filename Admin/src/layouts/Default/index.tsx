import React, { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { cssTransition, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

// actions
import { changelayoutMode, setSettingsFromAuthUser, changeTab, setGithubStatus, getDirectMessages, getChannels } from "../../redux/actions";
import { pingPresence } from "../../api/presence";

// components
import SideMenu from "./SideMenu";
import TopBar from "./TopBar";
import { FriendRequestsProvider } from "../../contexts/FriendRequestsContext";
import { NotificationsProvider } from "../../contexts/NotificationsContext";
import { useDispatch, useSelector } from "react-redux";
import { TABS } from "../../constants";
import { createSelector } from "reselect";
import { getLoggedinUser } from "../../api/apiCore";
import { useIsMobile } from "../../hooks";
import { useLiveEvents } from "../../hooks/useLiveEvents";
import { useKeyboardViewport } from "../../hooks/useKeyboardViewport";

const toastTransition = cssTransition({
  enter: "app-toast-in",
  exit: "app-toast-out",
});

const TOAST_ICONS: Record<string, string> = {
  success: "bx bx-check",
  error: "bx bx-x",
  warning: "bx bx-error",
  info: "bx bx-info-circle",
  default: "bx bx-bell",
};

interface IndexProps {
  children: any;
}
const Index = (props: IndexProps) => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();

  const layoutData = createSelector(
    (state: any) => state.Layout,
    (state: any) => ({
      layoutMode: state.layoutMode,
    })
  );
  const settingsData = createSelector(
    (state: any) => state.Settings,
    (state: any) => ({ settings: state.settings })
  );
  const { layoutMode } = useSelector(layoutData);
  const { activeTab } = useSelector(
    createSelector(
      (state: any) => state.Layout,
      (state: any) => ({ activeTab: state.activeTab })
    )
  );
  const isMobile = useIsMobile();

  // The Kanban board (Stack) and GitHub are desktop-only; fall back to Chats on small screens.
  useEffect(() => {
    if (isMobile && (activeTab === TABS.STACK || activeTab === TABS.GITHUB)) {
      dispatch(changeTab(TABS.CHAT));
    }
  }, [isMobile, activeTab, dispatch]);
  const { settings } = useSelector(settingsData);

  /* Hydrate profile from localStorage on dashboard load (so saved edits survive refresh) */
  useEffect(() => {
    try {
      const authUser = getLoggedinUser();
      const saved = localStorage.getItem("devflow_profile_basicDetails");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          if (authUser?.photoURL) {
            const isDefaultAvatar = !parsed.profile || /avatar-?1|avatar1\.(jpg|jpeg|png)/i.test(String(parsed.profile));
            if (isDefaultAvatar) parsed.profile = authUser.profileImage || authUser.photoURL;
          }
          dispatch(setSettingsFromAuthUser(parsed));
          return;
        }
      }
      const hasAuthProfile = authUser && (authUser.firstName != null || authUser.photoURL);
      const settingsHasProfile = settings?.basicDetails?.firstName != null || settings?.basicDetails?.profile;
      if (hasAuthProfile && !settingsHasProfile) {
        dispatch(
          setSettingsFromAuthUser({
            firstName: authUser.firstName,
            lastName: authUser.lastName,
            fullName: authUser.displayName || (authUser.firstName && authUser.lastName ? `${authUser.firstName} ${authUser.lastName}` : undefined),
            profile: authUser.profileImage || authUser.photoURL,
            email: authUser.email,
          })
        );
      }
    } catch (_) {}
  }, [dispatch]);

  /*
  call dark/light mode
  */

  useEffect(() => {
    dispatch(changelayoutMode(layoutMode));
  }, [dispatch, layoutMode]);

  // Live updates from the server (new channels, notifications) without a refresh.
  useLiveEvents();
  useKeyboardViewport();

  // Safety net for anything the live stream missed: refresh friends and channels every 15s
  // and whenever the tab comes back into view.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      dispatch(getDirectMessages());
      dispatch(getChannels());
    };
    const id = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [dispatch]);

  // Presence heartbeat for "online" green dot.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      pingPresence().catch(() => {});
    };
    tick();
    const id = window.setInterval(tick, 10000);
    // Coming back to the tab: tell friends straight away instead of at the next tick.
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  useEffect(() => {
    if (!location.search.includes("github=connected")) return;
    const backendUrl = import.meta.env.VITE_BACKEND_URL || "";
    if (!backendUrl) {
      dispatch(changeTab(TABS.GITHUB));
      navigate(location.pathname, { replace: true });
      return;
    }
    fetch(`${backendUrl}/auth/me.php`, { credentials: "include" })
      .then((res) => res.ok ? res.json() : null)
      .then((data) => {
        if (data && data.github_connected != null) {
          dispatch(setGithubStatus(!!data.github_connected, data.github_username ?? null));
        }
        dispatch(changeTab(TABS.GITHUB));
        navigate(location.pathname, { replace: true });
      })
      .catch(() => {
        dispatch(changeTab(TABS.GITHUB));
        navigate(location.pathname, { replace: true });
      });
  }, [location.search, location.pathname, dispatch, navigate]);

  const onChangeLayoutMode = (value: any) => {
    if (changelayoutMode) {
      dispatch(changelayoutMode(value));
    }
  };

  return (
    <FriendRequestsProvider>
      <NotificationsProvider>
      <div className="layout-wrapper om-shell">
        {/* Desktop: top bar. Phones: the side menu, shown as a bottom tab bar. */}
        <TopBar onChangeLayoutMode={onChangeLayoutMode} />
        <SideMenu onChangeLayoutMode={onChangeLayoutMode} />

        <main className="om-body">
          <div className="om-card">{props.children}</div>
        </main>
        <ToastContainer
          position="top-center"
          autoClose={3000}
          hideProgressBar
          closeButton={false}
          newestOnTop
          limit={3}
          transition={toastTransition}
          icon={({ type }) => (
            <span className={`app-toast-icon app-toast-icon--${type}`}>
              <i className={TOAST_ICONS[type] || TOAST_ICONS.default} />
            </span>
          )}
        />
      </div>
    </NotificationsProvider>
    </FriendRequestsProvider>
  );
};

export default Index;
