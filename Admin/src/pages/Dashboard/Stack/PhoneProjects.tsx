import React from "react";

import ProfileButton from "../../../components/ProfileButton";
import { Bone } from "../../../components/Skeleton";
import KanbanBoard from "./KanbanBoard";
import { NoProjects } from "./NoProjects";
import { ProjectPicker } from "./ProjectPicker";
import { useProjects } from "./useProjects";

/** The Projects tab on a phone: pick a project at the top, its board below. */
const PhoneProjects = () => {
  const { projects, projectId, isLoading, error, select, create } = useProjects();
  const project = projects.find(p => p.id === projectId);

  return (
    <div className="tm-phone">
      <header className="om-panel-head">
        {project ? (
          <ProjectPicker projects={projects} project={project} onSelect={select} onCreate={create} />
        ) : (
          <h1 className="om-panel-head__title">{isLoading ? <Bone w={140} h={12} /> : "Projects"}</h1>
        )}
        <ProfileButton />
      </header>
      {project || isLoading ? <KanbanBoard /> : <NoProjects error={error} onCreate={create} />}
    </div>
  );
};

export default PhoneProjects;
