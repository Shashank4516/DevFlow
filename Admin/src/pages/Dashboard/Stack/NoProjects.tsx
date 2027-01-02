import React, { useState } from "react";
import { Plus } from "lucide-react";

import { NewProjectModal } from "./NewProjectModal";

interface NoProjectsProps {
  error: string | null;
  onCreate: (name: string) => Promise<void>;
}

/** In place of the board until there is a project. */
export const NoProjects = ({ error, onCreate }: NoProjectsProps) => {
  const [isCreating, setIsCreating] = useState(false);
  return (
    <div className="tm-none">
      <p>{error || "Create a project to get a board for your team's tasks."}</p>
      {!error && (
        <button type="button" className="tm-tool-btn" onClick={() => setIsCreating(true)}>
          <Plus size={14} aria-hidden />
          <span>New project</span>
        </button>
      )}
      <NewProjectModal isOpen={isCreating} onClose={() => setIsCreating(false)} onCreate={onCreate} />
    </div>
  );
};
