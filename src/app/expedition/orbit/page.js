import Orbit from "./Orbit";
export const metadata = {title:"Shared Galaxy | GO Expedition",robots:{index:false,follow:false}};
export default async function Page({ searchParams }) {
  const params = await searchParams;
  return <Orbit crewMission={params?.mission === "crew"}/>;
}
