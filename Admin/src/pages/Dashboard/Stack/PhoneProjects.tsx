import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

import ProfileButton from "../../../components/ProfileButton";
import { Bone } from "../../../components/Skeleton";
import KanbanBoard from "./KanbanBoard";
import { NewProjectModal } from "./NewProjectModal";
import { PillSelect } from "./PillSelect";
import { useProjects } from "./useProjects";

/** The Projects tab on a phone: pick a project at the top, its board below. */
const PhoneProjects = () => {
  const { projects, projectId, isLoading, error, select, create } = useProjects();
  const [isCreating, setIsCreating] = useState(false);
  const project = projects.find(p => p.id === projectId);

  return (
    <div className="tm-phone">
      <header className="om-panel-head">
        {project ? (
          <h2 className="tm-phone__project tm-pills is-quiet">
            <PillSelect
              label="Project"
              options={projects.map(p => ({ value: p.id, label: p.name }))}
              value={project.id}
              onChange={select}
              menuWidth={264}
              trigger={
                <>
                  <span className="tm-modal__select-text">{project.name}</span>
                  <ChevronDown size={16} aria-hidden />
                </>
              }
            />
          </h2>
        ) : (
          <h2 className="om-panel-head__title">{isLoading ? <Bone w={140} h={12} /> : "Projects"}</h2>
        )}
        <ProfileButton />
      </header>

      {project || isLoading ? (
        <KanbanBoard />
      ) : (
        <div className="tm-phone__none">
          <p>{error || "You have no projects yet."}</p>
          {!error && (
            <button type="button" className="tm-tool-btn" onClick={() => setIsCreating(true)}>
              <span>Create a project</span>
            </button>
          )}
        </div>
      )}

      <NewProjectModal isOpen={isCreating} onClose={() => setIsCreating(false)} onCreate={create} />
    </div>
  );
};

export default PhoneProjects;
