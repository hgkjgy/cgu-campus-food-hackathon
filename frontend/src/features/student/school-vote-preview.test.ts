import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";

import {
  currentRound,
  previousRound,
  type Nomination,
  wishCategories,
} from "./student-demo";

function toPublicCandidate(
  candidate: Pick<Nomination, "id" | "name" | "specialty" | "votes">,
) {
  return {
    id: candidate.id,
    name: candidate.name,
    specialty: candidate.specialty,
    votes: candidate.votes,
  };
}

test("school admin page exposes the student's public vote snapshot", () => {
  const html = readFileSync(
    resolve(process.cwd(), "public/school-admin.html"),
    "utf8",
  );
  const match = html.match(
    /<script id="school-vote-snapshot" type="application\/json">([\s\S]*?)<\/script>/,
  );
  const raw = match?.[1];
  if (!raw) throw new Error("school-vote-snapshot JSON is missing");

  const snapshot = JSON.parse(raw);
  const expectedSnapshot = {
    categories: wishCategories.map(({ id, name, count }) => ({
      id,
      name,
      vote_count: count,
    })),
    current: {
      label: currentRound.label,
      deadline: currentRound.deadline,
      candidates: currentRound.candidates.map(toPublicCandidate),
    },
    previous: {
      label: previousRound.label,
      candidates: previousRound.candidates.map(toPublicCandidate),
    },
  };

  expect(snapshot).toStrictEqual(expectedSnapshot);
});
