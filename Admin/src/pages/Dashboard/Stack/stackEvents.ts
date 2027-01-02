/** Dispatched when a project's tasks or team change, so that the board reads its team again. */
export const STACK_COUNTS_REFRESH = "devflow-stack-counts-refresh";

/* A task to open as soon as its board shows, for links from outside the Projects tab. */
let taskToOpen: { projectId: number; taskId: string } | null = null;

export const requestOpenTask = (projectId: number, taskId: string) => {
  taskToOpen = { projectId, taskId };
};

/** The requested task's id, once, if it belongs to this project. */
export const takeTaskToOpen = (projectId: number): string | null => {
  if (taskToOpen?.projectId !== projectId) return null;
  const { taskId } = taskToOpen;
  taskToOpen = null;
  return taskId;
};
