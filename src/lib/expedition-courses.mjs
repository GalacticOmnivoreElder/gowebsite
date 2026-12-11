import { GO_INTENTS } from "./go-intents.js";
import { expeditionNoticeHref } from "./expedition-notice.mjs";

const go = (id) => GO_INTENTS[id].href;

export const expeditionCourses = Object.freeze({
  learning: {
    group: "Learn", reply: "I want to learn how to make games.", station: "Learning Lab",
    mission: "Your first observation",
    brief: "Play a short stretch of a game and note one rule that changes how you play. The Notice mission turns that observation into design practice.",
    steps: ["Choose a game you already know.", "Write down one rule that changed a decision you made."],
    action: "Start the Notice mission", href: expeditionNoticeHref,
  },
  mentorship: {
    group: "Learn", reply: "I want guidance from a mentor.", station: "Mentor Observatory",
    mission: "Find a guide for your next milestone",
    brief: "Start with one problem you want feedback on. The mentor directory shows official GO mentors; requests have their own eligibility and review.",
    steps: ["Describe one thing you want to finish and where you're stuck.", "Look for a mentor in that discipline with an available slot."],
    action: "Browse GO mentors", href: "/mentorship?intent=mentorship",
    secondary: { label: "Ask a learning question instead", href: go("mentorship") },
  },
  "become-mentor": {
    group: "Learn", reply: "I want to mentor other game developers.", station: "Mentor Dock",
    mission: "Prepare your mentor application",
    brief: "Think of one milestone you can help a developer reach. GO reviews mentor applications separately from paid memberships.",
    steps: ["Pick a discipline and an example of your own work.", "Check the current application status and review process."],
    action: "Review the mentor application route", href: go("become-mentor"),
  },
  onboarding: {
    group: "Build and share", reply: "I want to find people to build with.", station: "Crew Deck",
    mission: "Find your crew",
    brief: "Search for a skill your project needs, then open a public profile to see what that person has made.",
    steps: ["Search the Galaxy for one role or skill.", "Use GO matchmaking when you're ready to look for opt-in collaborators."],
    action: "Open team matchmaking", href: "/matchmaking",
    secondary: { label: "Browse open project roles", href: GO_INTENTS["find-team"].continueTo },
  },
  "publish-solo": {
    group: "Build and share", reply: "I want to build and publish my own game.", station: "Launch Bay",
    mission: "Plan your solo launch",
    brief: "Define the smallest version of your game that someone else can play. The creator workspace is where you manage your own GO project.",
    steps: ["Write a one-sentence pitch and choose the next playable milestone.", "Review creator access before starting a project."],
    action: "Review the solo creator route", href: go("publish-solo"),
    secondary: { label: "Open the creator workspace", href: GO_INTENTS["publish-solo"].continueTo },
  },
  passport: {
    group: "Build and share", reply: "I've made something I want to share.", station: "Passport Archive",
    mission: "Bring one project aboard",
    brief: "Pick one project that shows what you contributed. Add it to your Game Development Passport and decide what to make public.",
    steps: ["Pick one piece of work and note your role.", "Review visibility before you publish it."],
    action: "Open your GO Passport", href: "/profile/cv",
  },
  "find-work": {
    group: "Work and hire", reply: "I want to find paid game development work.", station: "Contract Belt",
    mission: "Find a brief that fits your skills",
    brief: "The Projects board has a paid-work view. Each brief keeps its own application requirements.",
    steps: ["Look for a paid brief you can realistically deliver.", "Prepare one portfolio example that matches the work."],
    action: "Browse paid project briefs", href: go("find-work"),
    secondary: { label: "Update your GO Passport", href: "/profile/cv" },
  },
  "hire-talent": {
    group: "Work and hire", reply: "I want to hire talent for my project or studio.", station: "Studio Exchange",
    mission: "Prepare a talent brief",
    brief: "Use GO Business to define the role and deliverables. Existing membership checks and GO review still apply.",
    steps: ["Write down the work, budget range and deadline.", "Browse public work in the Galaxy, then open the hiring brief."],
    action: "Open the hiring brief", href: go("hire-talent"),
    secondary: { label: "Review GO services", href: "/services" },
  },
  explore: {
    group: "Explore GO", reply: "I'm here to explore.", station: "Observation Deck",
    mission: "Explore the community",
    brief: "Meet game makers through public profiles or find the next community event. You don't need to choose a career path to explore.",
    steps: ["Open a public profile or follow a crew beacon.", "Find an event or a game you want to try."],
    action: "See upcoming GO events", href: "/events",
    secondary: { label: "Explore the GO community", href: "/community" },
  },
});

export function getExpeditionCourse(value) {
  return typeof value === "string" && Object.hasOwn(expeditionCourses, value) ? expeditionCourses[value] : null;
}

export function expeditionGalaxyHref(course) {
  return getExpeditionCourse(course) ? "/expedition/orbit?mission=" + encodeURIComponent(course === "onboarding" ? "crew" : course) : "/expedition/orbit";
}

export function resolveGalaxyMission(value) {
  return value === "crew" ? "onboarding" : getExpeditionCourse(value) ? value : null;
}
