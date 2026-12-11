import Orbit from "./Orbit";
import { resolveGalaxyMission } from "@/lib/expedition-courses.mjs";
export const metadata = {title:"Shared Galaxy | GO Expedition",robots:{index:false,follow:false}};
export default async function Page({ searchParams }) {
  const params = await searchParams;
  return <Orbit missionId={resolveGalaxyMission(params?.mission)}/>;
}
