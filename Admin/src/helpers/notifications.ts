import { createElement } from "react";
import { toast } from "react-toastify";

const showSuccessNotification = (message: string) => {
  toast.success(message);
};

const showErrorNotification = (error: string) => {
  toast.error(error);
};

/** Says what just happened, with a button that takes it back. */
const showUndoNotification = (message: string, onUndo: () => void) => {
  toast.success(
    createElement(
      "span",
      { className: "app-toast-undo" },
      message,
      createElement("button", { type: "button", onClick: onUndo }, "Undo"),
    ),
    { autoClose: 5000 },
  );
};

export { showSuccessNotification, showErrorNotification, showUndoNotification };
