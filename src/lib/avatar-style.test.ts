import { expect, test } from "vitest";
import { avatarStyle } from "./avatar-style";

test("initials stay legible on dark, light and mid-tone profile colours", () => {
  expect(avatarStyle("#101321").color).toBe("#fff");
  expect(avatarStyle("#FFEFEA").color).toBe("#000");
  expect(avatarStyle("#757575").color).toBe("#fff");
  expect(avatarStyle("#767676").color).toBe("#000");
});

test("unknown avatar colours receive a readable background", () => {
  expect(avatarStyle(null)).toEqual(avatarStyle("#73b7ff"));
  expect(avatarStyle("invalid")).toEqual(avatarStyle("#73b7ff"));
});
