import React, { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";

import type { StackProject } from "../../../api";
import { NewProjectModal } from "./NewProjectModal";
import { PillSelect } from "./PillSelect";

/** Not a project's id: the last row of the list. */
const NEW_PROJECT = 0;

interface ProjectPickerProps {
  projects: StackProject[];
  project: StackProject;
  onSelect: (id: number) => void;
  onCreate: (name: string) => Promise<void>;
}

/** The open project's name at the top of the board. Opens the list of projects, with New project at the end. */
export const ProjectPicker = ({ projects, project, onSelect, onCreate }: ProjectPickerProps) => {
  const [isCreating, setIsCreating] = useState(false);
  return (
    <>
      <h1 className="tm-picker tm-pills is-quiet">
        <PillSelect
          label="Project"
          options={[
            ...projects.map(p => ({ value: p.id, label: p.name })),
            { value: NEW_PROJECT, label: "New project", media: <Plus size={16} aria-hidden /> },
          ]}
          value={project.id}
          onChange={id => (id === NEW_PROJECT ? setIsCreating(true) : onSelect(id))}
          menuWidth={264}
          trigger={
            <>
              <span className="tm-modal__select-text">{project.name}</span>
              <ChevronDown size={16} aria-hidden />
            </>
          }
        />
      </h1>
      <NewProjectModal isOpen={isCreating} onClose={() => setIsCreating(false)} onCreate={onCreate} />
    </>
  );
};
