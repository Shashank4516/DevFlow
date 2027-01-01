// constants
import { TABS } from "../../constants/index";

export enum LayoutActionTypes {
  CHANGE_TAB = "@@layout/CHANGE_TAB",
  SET_STACK_PROJECT = "@@layout/SET_STACK_PROJECT",
}
export interface LayoutState {
  activeTab:
    | TABS.CALLS
    | TABS.CHAT
    | TABS.CONTACTS
    | TABS.GITHUB
    | TABS.STACK
    | TABS.NOTIFICATIONS
    | TABS.SETTINGS
    | TABS.USERS;
  /** Selected project for Stack / Kanban (numeric DB id). */
  stackProjectId: number | null;
}
