import { lessonById, starterRoutes } from "../content/evergreen-curriculum.mjs";

export const noticeMission = lessonById.notice;
export const expeditionNoticeHref = starterRoutes.notice.href.replace("#", "?from=expedition#");
export const guestNoticeKey = "go.expedition.guestNotice";

export function hasCompletedNotice(completedLessons) {
  return Array.isArray(completedLessons) && completedLessons.includes(noticeMission.id);
}

export function readGuestNotice() {
  try { return sessionStorage.getItem(guestNoticeKey) === "complete"; }
  catch { return false; }
}

export function saveGuestNotice(completedLessons) {
  if (!hasCompletedNotice(completedLessons)) return false;
  try { sessionStorage.setItem(guestNoticeKey, "complete"); return true; }
  catch { return false; }
}
