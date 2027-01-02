/** Dispatched when a project's tasks or team change, so that the board reads its team again. */
export const STACK_COUNTS_REFRESH = "devflow-stack-counts-refresh";

/** Dispatched once a change to a task is saved, so that its open history shows it. */
export const TASK_CHANGED = "devflow-task-changed";

/** Dispatched once a comment is sent or deleted here, for the other places that show it. */
export const COMMENTS_CHANGED = "devflow-comments-changed";

/* A task to open as soon as its board shows, or (null) the comments beside the board, for links from outside the Projects tab. */
let taskToOpen: { projectId: number; taskId: string | null; showComments: boolean } | null = null;

export const requestOpenTask = (projectId: number, taskId: string | null, showComments = false) => {
  taskToOpen = { projectId, taskId, showComments };
};

/** The requested task, once, if it belongs to this project. */
export const takeTaskToOpen = (projectId: number): { taskId: string | null; showComments: boolean } | null => {
  if (taskToOpen?.projectId !== projectId) return null;
  const { taskId, showComments } = taskToOpen;
  taskToOpen = null;
  return { taskId, showComments };
};
