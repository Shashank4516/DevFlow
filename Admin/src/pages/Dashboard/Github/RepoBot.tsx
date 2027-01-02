import React from "react";

import GroupBot, { type RepoKind } from "../../../components/GroupBot";
import type { Repo } from "./api";

/** The first kind with a matching word wins, so the more telling words come first. */
const WORDS: [RepoKind, string][] = [
  ["mobile", "mobile android ios iphone flutter expo swift kotlin phone"],
  ["docs", "docs doc documentation wiki guide guides handbook notes blog book readme tutorial"],
  ["data", "db database sql postgres postgresql mysql mongo mongodb redis data dataset analytics etl migrations"],
  ["tools", "infra infrastructure devops deploy deployment docker kubernetes k8s terraform ci cd actions cli tool tools script scripts config dotfiles automation bot plugin"],
  ["api", "api apis backend server service services microservice graphql rest express django flask fastapi laravel webhook webhooks auth"],
  ["web", "web website site frontend client dashboard admin landing portfolio react vue angular svelte next nextjs ui app shop store ecommerce html css"],
];

const kindIn = (text: string) => {
  // "MyReactApp" and "my-react-app" are the same words.
  const words = text.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/);
  return WORDS.find(([, list]) => list.split(" ").some(word => words.includes(word)))?.[0];
};

/** What a repository is for. Its name says it best; the description is the next best guess. */
export const repoKind = (repo: Pick<Repo, "name" | "description">): RepoKind => kindIn(repo.name) ?? kindIn(repo.description) ?? "other";

/** A repository as one of the board's bots, with lights that say what it is: code, signal bars, a terminal … */
export const RepoBot = ({ repo }: { repo: Pick<Repo, "name" | "description"> }) => (
  <span className="gh-bot">
    <GroupBot repo={repoKind(repo)} />
  </span>
);
