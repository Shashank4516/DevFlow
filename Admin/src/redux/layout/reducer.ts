// constants
import { TABS, LAYOUT_MODES } from "../../constants/index";

import { LayoutActionTypes, LayoutState } from "./types";

export const INIT_STATE: LayoutState = {
  activeTab: TABS.CHAT,
  // The theme itself lives in helpers/theme.ts; this mirrors it for older components.
  layoutMode: LAYOUT_MODES.LIGHT,
  stackProjectId: null,
};

const Layout = (state = INIT_STATE, action: any) => {
  switch (action.type) {
    case LayoutActionTypes.CHANGE_TAB:
      return {
        ...state,
        // Settings now live inside the profile page.
        activeTab: action.payload === TABS.SETTINGS ? TABS.USERS : action.payload,
      };

    case LayoutActionTypes.CHANGE_LAYOUT_MODE:
      return {
        ...state,
        layoutMode: action.payload === LAYOUT_MODES.DARK ? LAYOUT_MODES.DARK : LAYOUT_MODES.LIGHT,
      };

    case LayoutActionTypes.SET_STACK_PROJECT:
      return {
        ...state,
        stackProjectId: action.payload,
      };

    default:
      return { ...state };
  }
};

export default Layout;
