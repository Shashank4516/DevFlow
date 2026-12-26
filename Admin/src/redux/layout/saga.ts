// @flow
import { all, call, fork, takeEvery } from "redux-saga/effects";

import { LayoutActionTypes } from "./types";
import { LAYOUT_MODES } from "../../constants/index";

/**
 * Changes the body attribute
 */
function changeBodyAttribute(attribute: any, value: any) {
  if (document.body) document.body.setAttribute(attribute, value);
  return true;
}

/**
 * Changes the layout mode
 * @param {*} param0
 */
function* changelayoutMode({ payload }: any) {
  // helpers/theme.ts owns the page theme (saved choice or the device's). Only an explicit
  // dark/light request changes it here, and it goes through the same attribute.
  if (payload !== LAYOUT_MODES.DARK && payload !== LAYOUT_MODES.LIGHT) return;
  try {
    yield call(changeBodyAttribute, "data-bs-theme", payload);
  } catch (error) { }
}

/**
 * Watchers
 */
export function* watchChangelayoutMode() {
  yield takeEvery(LayoutActionTypes.CHANGE_LAYOUT_MODE, changelayoutMode);
}

function* LayoutSaga() {
  yield all([
    fork(watchChangelayoutMode),
  ]);
}

export default LayoutSaga;
