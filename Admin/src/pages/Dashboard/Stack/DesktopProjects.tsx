import React from "react";

import KanbanBoard from "./KanbanBoard";
import { NoProjects } from "./NoProjects";
import { ProjectPicker } from "./ProjectPicker";
import { useProjects } from "./useProjects";

/** The Projects tab on desktop: the board at full width, with the projects in a menu at its top. */
const DesktopProjects = () => {
  const { projects, projectId, isLoading, error, select, create } = useProjects();
  const project = projects.find(p => p.id === projectId);

  if (!project && !isLoading) {
    return (
      <div className="tm-main">
        <NoProjects error={error} onCreate={create} />
      </div>
    );
  }
  return (
    <KanbanBoard
      picker={project && <ProjectPicker projects={projects} project={project} onSelect={select} onCreate={create} />}
    />
  );
};

export default DesktopProjects;
